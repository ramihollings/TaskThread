import {createReportAdapter} from '../../../api/feedback';
import {applyContentPolicy} from '../contentPolicy';
import {streamChatCompletion} from '../../../api/openai';
import {streamResponsesCompletion} from '../../../api/responsesEngine';
import {transcribeCloudAudio, startCloudRecording} from '../../stt/cloudStt';
import {fetchJson} from '../../search/providers/http';
import {ComposioClient} from '../../composio/client';
import {McpClient} from '../../mcp/client';
import {WebViewBrowserRunner} from '../../browser/WebViewBrowserRunner';
import {SystemEngine} from '../../tts/engines/system';

const block = () => applyContentPolicy({hydrated: true, localOnly: true});
const body = {
  model: 'test',
  input: [],
  store: false as const,
  stream: true as const,
};

class Xhr {
  static instances: Xhr[] = [];
  responseText = '';
  readyState = 1;
  status = 200;
  open = jest.fn();
  setRequestHeader = jest.fn();
  send = jest.fn();
  abort = jest.fn(() => this.onabort?.());
  onabort?: () => void;
  onload?: () => void;
  onprogress?: () => void;
  constructor() {
    Xhr.instances.push(this);
  }
}

describe('actual content transport gates', () => {
  const originalXHR = global.XMLHttpRequest;
  beforeEach(() => {
    Xhr.instances = [];
    global.XMLHttpRequest = Xhr as unknown as typeof XMLHttpRequest;
  });
  afterEach(() => {
    global.XMLHttpRequest = originalXHR;
  });

  it('refuses both chat protocols before constructing a network request', async () => {
    block();
    await expect(
      streamChatCompletion(
        {model: 'x', messages: [{role: 'user', content: 'private'}]},
        'https://example.test',
      ),
    ).rejects.toThrow('Stay on this device');
    await expect(
      streamResponsesCompletion(body, 'https://example.test', 'key'),
    ).rejects.toThrow('Stay on this device');
    expect(Xhr.instances).toHaveLength(0);
  });

  it.each(['chat', 'responses'])(
    'aborts an active %s stream and discards further tokens',
    async protocol => {
      const tokens = jest.fn();
      const result =
        protocol === 'chat'
          ? streamChatCompletion(
              {model: 'x', messages: []},
              'https://example.test',
              undefined,
              undefined,
              tokens,
            )
          : streamResponsesCompletion(
              body,
              'https://example.test',
              'key',
              undefined,
              tokens,
            );
      const xhr = Xhr.instances[0];
      expect(xhr.send).toHaveBeenCalled();
      block();
      await expect(result).rejects.toThrow('Stay on this device');
      expect(xhr.abort).toHaveBeenCalledTimes(1);
      xhr.responseText =
        'data: {"choices":[{"delta":{"content":"stale"}}]}\n\n';
      xhr.onprogress?.();
      expect(tokens).not.toHaveBeenCalled();
    },
  );

  it('refuses cloud recording and audio upload before calling the native recorder/fetch', async () => {
    block();
    const recorder = {startRecorder: jest.fn(), stopRecorder: jest.fn()};
    const fetchFn = jest.fn();
    await expect(startCloudRecording({recorder})).rejects.toThrow(
      'Stay on this device',
    );
    await expect(
      transcribeCloudAudio(
        'file:///audio.m4a',
        {serverUrl: 'https://example.test', apiKey: 'key'},
        {fetchFn},
      ),
    ).rejects.toThrow('Stay on this device');
    expect(recorder.startRecorder).not.toHaveBeenCalled();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('refuses web search, connected tools and MCP calls at their HTTP dispatches', async () => {
    block();
    const original = global.fetch;
    const fetchFn = jest.fn();
    global.fetch = fetchFn;
    try {
      await expect(
        fetchJson('https://example.test?q=private', {}),
      ).rejects.toThrow('Stay on this device');
      await expect(
        new ComposioClient('key', fetchFn).executeTool('send', 'user', {
          text: 'private',
        }),
      ).rejects.toThrow('Stay on this device');
      await expect(
        new McpClient('https://example.test', {
          getAuthHeaders: async () => ({}),
          fetchFn,
        }).callTool('send', {text: 'private'}),
      ).rejects.toThrow('Stay on this device');
      expect(fetchFn).not.toHaveBeenCalled();
    } finally {
      global.fetch = original;
    }
  });

  it('rechecks MCP after asynchronous auth lookup', async () => {
    const fetchFn = jest.fn();
    const client = new McpClient('https://example.test', {
      getAuthHeaders: async () => {
        block();
        return {};
      },
      fetchFn,
    });
    await expect(client.callTool('send', {text: 'private'})).rejects.toThrow(
      'Stay on this device',
    );
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('refuses queued browser actions and system voices with unknown offline eligibility', async () => {
    const runner = new WebViewBrowserRunner();
    const host = {loadUrl: jest.fn(), injectJavaScript: jest.fn()};
    const detach = runner.registerHost(host);
    const navigate = runner.navigate('https://example.test?q=private');
    block();
    await expect(navigate).rejects.toThrow('Stay on this device');
    expect(host.loadUrl).not.toHaveBeenCalled();
    detach();
    await expect(
      new SystemEngine().play('private words', {
        id: 'os',
        name: 'OS',
        engine: 'system',
      }),
    ).rejects.toThrow('Stay on this device');
  });
});

it('also protects a future configured feedback receiver from content uploads', async () => {
  block();
  const fetchFn = jest.fn();
  const report = createReportAdapter(
    {
      endpoint: 'https://example.test/reports',
      allowedOrigins: ['https://example.test'],
    },
    fetchFn,
  );
  await expect(
    report('feedback', {generalFeedback: 'Private content'}),
  ).rejects.toThrow('Stay on this device');
  expect(fetchFn).not.toHaveBeenCalled();
});
