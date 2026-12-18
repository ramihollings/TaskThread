import React from 'react';
import {pick} from '@react-native-documents/picker';
import {act, fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {applyContentPolicy} from '../../../services/privacy/contentPolicy';
import {firebaseCloudClient} from '../../../services/firebase';
import NativeEvidencePlayer from '../../../specs/NativeEvidencePlayer';
import {serverStore} from '../../../store/ServerStore';
import {
  personalConnection,
  personalReview,
} from '../../../services/personalEvidence';
import {RecapAnalysis} from '../EvidenceReview';

jest.mock('../../../store/ServerStore', () => ({
  serverStore: {servers: [], getApiKey: jest.fn()},
}));
jest.mock('../../../specs/NativeEvidencePlayer', () => ({
  analyzePersonal: jest.fn(),
  cancelPersonal: jest.fn().mockResolvedValue(null),
}));
jest.mock('../../../specs/NativeBoundedFile', () => ({
  copyFile: jest.fn().mockResolvedValue(50),
  cancelCopy: jest.fn().mockResolvedValue(null),
}));
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(),
  errorCodes: {OPERATION_CANCELED: 'cancel'},
  isErrorWithCode: () => false,
}));
const server = {id: 'personal', url: 'https://api.openai.com', name: 'OpenAI'};
const bridge = NativeEvidencePlayer!;
const send = bridge.analyzePersonal as jest.Mock;
const lookup = serverStore.getApiKey as jest.Mock;
const row = {
  term: 'Show the moon',
  clear: true,
  intent: 'Requested',
  status: 'Draft',
  startMs: 3000,
  endMs: 4500,
  location: '',
  source: 'Use the moon',
  observation: '',
  next: '',
};
const answer = (frame = 3.7) =>
  JSON.stringify({
    file: 'file-mock',
    durationMs: 9800,
    response: {
      status: 'completed',
      output: [
        {
          type: 'video_read_call',
          execution: 'server',
          file_id: 'file-mock',
          call_id: 'call',
          status: 'completed',
        },
        {
          type: 'video_read_call_output',
          execution: 'server',
          call_id: 'call',
          status: 'completed',
          output: {
            audio: {start_seconds: 0},
            frames: [{timestamp_seconds: frame}],
          },
        },
        {
          type: 'message',
          status: 'completed',
          content: [
            {type: 'output_text', text: JSON.stringify({suggestions: [row]})},
          ],
        },
      ],
    },
  });
const pageFor = (terms: string[] = [], onDraft = jest.fn()) =>
  render(
    <RecapAnalysis
      uid="anonymous"
      cloud={false}
      terms={terms}
      disabled={false}
      onDraft={onDraft}
    />,
    {withSafeArea: true},
  );
beforeEach(() => {
  applyContentPolicy({hydrated: true, localOnly: false});
  serverStore.servers = [server];
  lookup.mockResolvedValue('personal-test-only');
  (pick as jest.Mock).mockResolvedValue([
    {uri: 'content://test/clip', size: 50},
  ]);
});
afterEach(() => {
  applyContentPolicy({hydrated: true, localOnly: true});
  serverStore.servers = [];
  jest.restoreAllMocks();
  jest.clearAllMocks();
});
it('lets guests review a clip only after a billing confirmation and without consulting Firebase', async () => {
  const pilot = jest.spyOn(firebaseCloudClient, 'evidence');
  send.mockResolvedValueOnce(answer());
  const use = jest.fn();
  const page = pageFor([], use);
  fireEvent.press(page.getByText('Review a recording with my OpenAI key'));
  fireEvent.press(page.getByText('Choose recording'));
  const confirm = await page.findByText(
    'I have permission · Bill my OpenAI account',
  );
  expect(lookup).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
  fireEvent.press(confirm);
  fireEvent.press(await page.findByText('Use clear terms in draft'));
  expect(use).toHaveBeenCalledWith('Show the moon');
  expect(pilot).not.toHaveBeenCalled();
  expect(send).toHaveBeenCalledTimes(1);
  const [, key, clip, image, request] = send.mock.calls[0];
  expect(key).toBe('personal-test-only');
  expect(image).toBe('');
  expect(clip).toBeTruthy();
  expect(request).not.toContain('personal-test-only');
  expect(JSON.parse(request)).toMatchObject({
    model: 'gpt-6.3-astra',
    store: false,
    max_tool_calls: 4,
    max_output_tokens: 4096,
  });
});
it('does not retry a billing rejection or send terms to a fallback service', async () => {
  const pilot = jest.spyOn(firebaseCloudClient, 'evidence');
  send.mockRejectedValueOnce({code: 'E_OPENAI_429'});
  const page = pageFor(['Show the moon']);
  fireEvent.press(page.getByText('Check with my OpenAI key'));
  fireEvent.press(page.getByText('Choose image'));
  fireEvent.press(
    await page.findByText('I have permission · Bill my OpenAI account'),
  );
  await page.findByText(/spend limit/);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][4]).toContain('Show the moon');
  expect(pilot).not.toHaveBeenCalled();
});
it('rejects other hosts, local-only mode and responses without supporting frames', async () => {
  const review = () =>
    personalReview(
      server.id,
      [],
      'clip',
      undefined,
      new AbortController().signal,
    );
  serverStore.servers = [
    {...server, url: 'https://api.openai.com.example.org'},
  ];
  expect(personalConnection()).toBeUndefined();
  await expect(review()).rejects.toThrow();
  serverStore.servers = [server];
  applyContentPolicy({hydrated: true, localOnly: true});
  await expect(review()).rejects.toThrow();
  expect(lookup).not.toHaveBeenCalled();
  applyContentPolicy({hydrated: true, localOnly: false});
  send.mockResolvedValueOnce(answer(8));
  await expect(review()).rejects.toThrow();
});
it('cancels the native request immediately when content connections are paused', async () => {
  let finish!: (s: string) => void;
  send.mockReturnValueOnce(
    new Promise(resolve => {
      finish = resolve;
    }),
  );
  const result = personalReview(
    server.id,
    [],
    'clip',
    undefined,
    new AbortController().signal,
  );
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  act(() => applyContentPolicy({hydrated: true, localOnly: true}));
  expect(bridge.cancelPersonal).toHaveBeenCalledWith(send.mock.calls[0][0]);
  finish(answer());
  await expect(result).rejects.toThrow();
});

it('keeps a tentative idea out until confirmed and lets the reviewer undo it without paying twice', async () => {
  const use = jest.fn();
  const idea = answer().replace('Requested', 'Suggested');
  send.mockResolvedValueOnce(idea);
  const page = pageFor([], use);
  fireEvent.press(page.getByText('Review a recording with my OpenAI key'));
  fireEvent.press(page.getByText('Choose recording'));
  fireEvent.press(
    await page.findByText('I have permission · Bill my OpenAI account'),
  );
  await page.findByText('Suggested');
  expect(page.queryByText('Use clear terms in draft')).toBeNull();
  fireEvent.press(page.getByText('Client confirmed this'));
  expect(page.getByText('Requested')).toBeTruthy();
  fireEvent.press(page.getByText('Treat as a suggestion'));
  expect(page.queryByText('Use clear terms in draft')).toBeNull();
  fireEvent.press(page.getByText('Client confirmed this'));
  fireEvent.press(page.getByText('Use clear terms in draft'));
  expect(use).toHaveBeenCalledWith('Show the moon');
  expect(send).toHaveBeenCalledTimes(1);
});
