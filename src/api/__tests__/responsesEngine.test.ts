import {
  buildResponsesRequestBody,
  messagesToResponsesInput,
  toolsToResponsesTools,
  ResponsesCompletionEngine,
} from '../responsesEngine';

class MockXHR {
  static instances: MockXHR[] = [];
  static HEADERS_RECEIVED = 2;
  static DONE = 4;

  method = '';
  url = '';
  requestHeaders: Record<string, string> = {};
  requestBody = '';
  responseText = '';
  readyState = 0;
  status = 0;
  statusText = '';

  onreadystatechange: (() => void) | null = null;
  onprogress: (() => void) | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor() {
    MockXHR.instances.push(this);
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(key: string, value: string) {
    this.requestHeaders[key] = value;
  }
  send(body?: string) {
    this.requestBody = body || '';
  }
  abort() {
    this.onabort?.();
  }
  simulateErrorResponse(status: number, body: object) {
    this.status = status;
    this.responseText = JSON.stringify(body);
    this.readyState = 4;
    this.onreadystatechange?.();
  }
  simulateProgress(text: string) {
    this.responseText += text;
    this.onprogress?.();
  }
  simulateLoad() {
    this.readyState = 4;
    this.onload?.();
  }
}

const sse = (obj: object) => `data: ${JSON.stringify(obj)}\n\n`;
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

describe('Responses request mapping', () => {
  it('lifts system text to instructions and maps roles', () => {
    const {instructions, input} = messagesToResponsesInput([
      {role: 'system', content: 'Be brief.'},
      {role: 'user', content: 'Hi'},
      {role: 'assistant', content: 'Hello'},
    ]);
    expect(instructions).toBe('Be brief.');
    expect(input).toEqual([
      {role: 'user', content: 'Hi'},
      {role: 'assistant', content: 'Hello'},
    ]);
  });

  it('maps assistant tool calls and tool results to function_call items', () => {
    const {input} = messagesToResponsesInput([
      {
        role: 'assistant',
        content: '',
        tool_calls: [
          {
            id: 'call_1',
            type: 'function',
            function: {name: 'get_time', arguments: '{"tz":"UTC"}'},
          },
        ],
      },
      {role: 'tool', tool_call_id: 'call_1', content: '12:00'},
    ]);
    expect(input).toEqual([
      {
        type: 'function_call',
        call_id: 'call_1',
        name: 'get_time',
        arguments: '{"tz":"UTC"}',
      },
      {type: 'function_call_output', call_id: 'call_1', output: '12:00'},
    ]);
  });

  it('maps chat tool definitions to Responses tools and pins tool_choice', () => {
    const tools = toolsToResponsesTools([
      {
        type: 'function',
        function: {
          name: 'get_time',
          description: 'Get the time',
          parameters: {type: 'object', properties: {tz: {type: 'string'}}},
        },
      },
    ]);
    expect(tools).toEqual([
      {
        type: 'function',
        name: 'get_time',
        description: 'Get the time',
        parameters: {type: 'object', properties: {tz: {type: 'string'}}},
      },
    ]);
    const body = buildResponsesRequestBody({
      messages: [{role: 'user', content: 'time?'}],
      model: 'gpt-test',
      tools: [
        {
          type: 'function',
          function: {name: 'get_time', parameters: {type: 'object'}},
        },
      ],
      tool_choice: {type: 'function', function: {name: 'get_time'}},
    });
    expect(body.tool_choice).toEqual({type: 'function', name: 'get_time'});
    expect(body.store).toBe(false);
    expect(body.stream).toBe(true);
  });
});

describe('ResponsesCompletionEngine streaming', () => {
  let originalXHR: any;

  beforeEach(() => {
    MockXHR.instances = [];
    originalXHR = (global as any).XMLHttpRequest;
    (global as any).XMLHttpRequest = MockXHR;
  });

  afterEach(() => {
    (global as any).XMLHttpRequest = originalXHR;
  });

  it('streams text deltas and usage from Responses events', async () => {
    const engine = new ResponsesCompletionEngine(
      'https://api.openai.com/v1',
      'gpt-test',
      {getToken: async () => 'token-1', onUnauthorized: async () => undefined},
      'ChatGPT plan',
    );
    const seen: string[] = [];
    const promise = engine.completion(
      {messages: [{role: 'user', content: 'Say hi'}]} as any,
      data => {
        if (data.content) {
          seen.push(data.content);
        }
      },
    );
    await tick();
    const xhr = MockXHR.instances[0];
    expect(xhr.url).toBe('https://api.openai.com/v1/responses');
    expect(xhr.requestHeaders.Authorization).toBe('Bearer token-1');
    const sentBody = JSON.parse(xhr.requestBody);
    expect(sentBody.model).toBe('gpt-test');
    expect(sentBody.store).toBe(false);

    xhr.simulateProgress(
      sse({type: 'response.output_text.delta', delta: 'Hello'}) +
        sse({type: 'response.output_text.delta', delta: ' world'}),
    );
    xhr.simulateProgress(
      sse({
        type: 'response.completed',
        response: {usage: {input_tokens: 9, output_tokens: 2}},
      }),
    );
    xhr.simulateLoad();

    const result = await promise;
    expect(result.text).toBe('Hello world');
    expect(result.tokens_evaluated).toBe(9);
    expect(result.tokens_predicted).toBe(2);
    expect(seen[seen.length - 1]).toBe('Hello world');
  });

  it('assembles streamed function calls into tool_calls', async () => {
    const engine = new ResponsesCompletionEngine(
      'https://api.x.ai/v1',
      'grok-4.6',
      {getToken: async () => 'token-1', onUnauthorized: async () => undefined},
      'Grok plan',
    );
    const promise = engine.completion({
      messages: [{role: 'user', content: 'time in UTC?'}],
    } as any);
    await tick();
    const xhr = MockXHR.instances[0];
    xhr.simulateProgress(
      sse({
        type: 'response.output_item.added',
        output_index: 0,
        item: {
          type: 'function_call',
          call_id: 'call_9',
          name: 'get_time',
          arguments: '',
        },
      }) +
        sse({
          type: 'response.function_call_arguments.delta',
          output_index: 0,
          delta: '{"tz":',
        }) +
        sse({
          type: 'response.function_call_arguments.delta',
          output_index: 0,
          delta: '"UTC"}',
        }) +
        sse({
          type: 'response.output_item.done',
          output_index: 0,
          item: {
            type: 'function_call',
            call_id: 'call_9',
            name: 'get_time',
            arguments: '{"tz":"UTC"}',
          },
        }) +
        sse({type: 'response.completed', response: {usage: {}}}),
    );
    xhr.simulateLoad();

    const result = await promise;
    expect(result.tool_calls).toEqual([
      {
        id: 'call_9',
        type: 'function',
        function: {name: 'get_time', arguments: '{"tz":"UTC"}'},
      },
    ]);
  });

  it('refreshes once on a 401 and retries with the new token', async () => {
    const onUnauthorized = jest.fn(async () => 'token-2');
    const engine = new ResponsesCompletionEngine(
      'https://api.openai.com/v1',
      'gpt-test',
      {getToken: async () => 'token-1', onUnauthorized},
      'ChatGPT plan',
    );
    const promise = engine.completion({
      messages: [{role: 'user', content: 'hi'}],
    } as any);
    await tick();
    MockXHR.instances[0].simulateErrorResponse(401, {
      error: {message: 'expired'},
    });
    await tick();
    await tick();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    const retry = MockXHR.instances[1];
    expect(retry).toBeTruthy();
    expect(retry.requestHeaders.Authorization).toBe('Bearer token-2');
    retry.simulateProgress(
      sse({type: 'response.output_text.delta', delta: 'recovered'}),
    );
    retry.simulateLoad();
    await expect(promise).resolves.toMatchObject({text: 'recovered'});
  });

  it('surfaces a clear re-connect error when refresh fails after a 401', async () => {
    const engine = new ResponsesCompletionEngine(
      'https://api.openai.com/v1',
      'gpt-test',
      {
        getToken: async () => 'token-1',
        onUnauthorized: async () => undefined,
      },
      'ChatGPT plan',
    );
    const promise = engine.completion({
      messages: [{role: 'user', content: 'hi'}],
    } as any);
    await tick();
    MockXHR.instances[0].simulateErrorResponse(401, {
      error: {message: 'expired'},
    });
    await expect(promise).rejects.toThrow(/could not be renewed/);
  });

  it('fails clearly when no token is available', async () => {
    const engine = new ResponsesCompletionEngine(
      'https://api.openai.com/v1',
      'gpt-test',
      {getToken: async () => undefined, onUnauthorized: async () => undefined},
      'ChatGPT plan',
    );
    await expect(
      engine.completion({messages: [{role: 'user', content: 'hi'}]} as any),
    ).rejects.toThrow(/Connect ChatGPT plan in Settings/);
  });
});
