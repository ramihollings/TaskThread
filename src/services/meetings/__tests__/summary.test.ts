import {summarizeMeeting, type MeetingSummaryRuntime} from '../summary';

function fixture(remote = false) {
  const engine = {
    completion: jest.fn(async () => ({
      text: 'Summary and action items.',
      content: 'Summary and action items.',
    })),
    stopCompletion: jest.fn(async () => {}),
  };
  const runtime: MeetingSummaryRuntime = {
    resolve: () => ({
      engine,
      key: 'selected-model',
      label: 'My model',
      isRemote: remote,
      inputBytes: 1200,
    }),
    acquire: jest.fn(() => jest.fn()),
  };
  return {engine, runtime};
}

it('requires consent to the exact selected cloud model before sending transcript text', async () => {
  const f = fixture(true);
  await expect(
    summarizeMeeting('Private transcript', {runtime: f.runtime}),
  ).rejects.toThrow('cloud');
  await expect(
    summarizeMeeting('Private transcript', {
      runtime: f.runtime,
      cloudConsentKey: 'different-model',
    }),
  ).rejects.toThrow('cloud');
  expect(f.engine.completion).not.toHaveBeenCalled();
});

it('summarizes every bounded section without giving the model tools', async () => {
  const f = fixture();
  const text = 'A meeting discussion. '.repeat(180);
  await expect(summarizeMeeting(text, {runtime: f.runtime})).resolves.toContain(
    'Summary',
  );
  expect(f.engine.completion.mock.calls.length).toBeGreaterThan(1);
  for (const [params] of f.engine.completion.mock.calls as any[]) {
    expect(params.tools).toBeUndefined();
    expect(params.messages[1].content.length).toBeLessThan(1500);
  }
});

it('cancels only its owned inference and releases ownership after it settles', async () => {
  const f = fixture();
  const controller = new AbortController();
  let resolve!: (result: any) => void;
  f.engine.completion.mockImplementationOnce(
    () =>
      new Promise(r => {
        resolve = r;
      }),
  );
  const release = jest.fn();
  f.runtime.acquire = jest.fn(() => release);
  const result = summarizeMeeting('Meeting text', {
    runtime: f.runtime,
    signal: controller.signal,
  });
  controller.abort();
  expect(f.engine.stopCompletion).toHaveBeenCalledTimes(1);
  expect(release).not.toHaveBeenCalled();
  resolve({text: 'Partial', content: 'Partial'});
  await expect(result).rejects.toThrow('cancelled');
  expect(release).toHaveBeenCalledTimes(1);
});

it('rejects incomplete model output rather than presenting a complete summary', async () => {
  const f = fixture();
  f.engine.completion.mockResolvedValueOnce({
    text: 'Partial',
    content: 'Partial',
    truncated: true,
  } as any);
  await expect(
    summarizeMeeting('Meeting text', {runtime: f.runtime}),
  ).rejects.toThrow('context');
});

it('does not call a stale engine after the selected context changes between sections', async () => {
  const f = fixture();
  let current = true;
  f.runtime.isCurrent = () => current;
  f.engine.completion.mockImplementationOnce(async () => {
    current = false;
    return {text: 'Section notes', content: 'Section notes'};
  });
  await expect(
    summarizeMeeting('Meeting detail. '.repeat(250), {runtime: f.runtime}),
  ).rejects.toThrow('model changed');
  expect(f.engine.completion).toHaveBeenCalledTimes(1);
});
