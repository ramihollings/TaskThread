import {createReportAdapter} from '../feedback';

const data = {
  useCase: 'private form',
  featureRequests: '',
  generalFeedback: '',
  usageFrequency: '',
};
const endpoint = 'https://reports.example.test/submit';
const config = {
  endpoint,
  allowedOrigins: ['https://reports.example.test'],
  timeoutMs: 20,
};
const receipt = {accepted: true, receiptId: 'receipt-123'};
const response = (body: unknown, ok = true) => ({
  ok,
  status: ok ? 202 : 500,
  text: async () => JSON.stringify(body),
});

describe('report delivery', () => {
  it('rejects unconfigured and non-allowlisted receivers without logging forms', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation();
    const warn = jest.spyOn(console, 'warn').mockImplementation();
    const error = jest.spyOn(console, 'error').mockImplementation();
    const fetcher = jest.fn();
    await expect(
      createReportAdapter({allowedOrigins: []}, fetcher)('feedback', data),
    ).rejects.toThrow('not configured');
    await expect(
      createReportAdapter(
        {...config, endpoint: 'http://reports.example.test/submit'},
        fetcher,
      )('feedback', data),
    ).rejects.toThrow('configuration');
    expect(fetcher).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    log.mockRestore();
    warn.mockRestore();
    error.mockRestore();
  });
  it('requires an explicit accepted receipt, not just HTTP success', async () => {
    for (const body of [
      {},
      {message: 'ok'},
      {accepted: true},
      {accepted: false, receiptId: 'x'},
    ]) {
      await expect(
        createReportAdapter(
          config,
          jest.fn().mockResolvedValue(response(body)),
        )('feedback', data),
      ).rejects.toThrow('not confirmed');
    }
    await expect(
      createReportAdapter(
        config,
        jest.fn().mockResolvedValue(response(receipt)),
      )('feedback', data),
    ).resolves.toEqual({message: 'accepted', receiptId: 'receipt-123'});
  });
  it('fails safely on HTTP/network failures and timeout', async () => {
    await expect(
      createReportAdapter(
        config,
        jest.fn().mockResolvedValue(response(receipt, false)),
      )('feedback', data),
    ).rejects.toThrow('not confirmed');
    await expect(
      createReportAdapter(
        config,
        jest.fn().mockRejectedValue(new Error('private server data')),
      )('feedback', data),
    ).rejects.toThrow('not confirmed');
    await expect(
      createReportAdapter(
        config,
        jest.fn(() => new Promise(() => {})),
      )('feedback', data),
    ).rejects.toThrow('timed out');
  });
  it('bounds fields and strips unknown and declined optional data', async () => {
    const fetcher = jest.fn().mockResolvedValue(response(receipt));
    const send = createReportAdapter(config, fetcher);
    await expect(
      send('feedback', {...data, useCase: 'x'.repeat(4001)}),
    ).rejects.toThrow('invalid');
    await send('content', {
      category: 'other',
      description: 'test',
      isContentReport: true,
      includeModelInfo: false,
      modelId: 'secret',
      chat: 'secret',
    });
    const sent = JSON.parse(fetcher.mock.calls[0][1].body);
    expect(sent.data.modelId).toBeUndefined();
    expect(sent.data.chat).toBeUndefined();
    expect(fetcher.mock.calls[0][1].redirect).toBe('error');
  });
});
