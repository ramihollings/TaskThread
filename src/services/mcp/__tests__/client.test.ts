/**
 * McpClient: hand-rolled Streamable HTTP JSON-RPC over plain fetch.
 *
 * The fake fetch answers JSON-RPC over both reply shapes the spec
 * allows — a single `application/json` body and a `text/event-stream`
 * body — plus 401s. Nothing here touches the network.
 */
import {
  McpClient,
  McpAuthRequiredError,
  McpError,
  parseSseMessages,
} from '../client';
import {
  applyContentPolicy,
  ContentNetworkBlockedError,
} from '../../privacy/contentPolicy';

type FakeResponse = {
  ok: boolean;
  status: number;
  statusText: string;
  headers?: {get: (name: string) => string | null};
  text: () => Promise<string>;
};

function jsonRpcResult(id: number, result: Record<string, any>): string {
  return JSON.stringify({jsonrpc: '2.0', id, result});
}

function jsonResponse(
  body: string,
  opts: {status?: number; contentType?: string; sessionId?: string} = {},
): FakeResponse {
  const status = opts.status ?? 200;
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    headers: {
      get: (name: string) => {
        if (name.toLowerCase() === 'content-type') {
          return opts.contentType ?? 'application/json';
        }
        if (name.toLowerCase() === 'mcp-session-id') {
          return opts.sessionId ?? null;
        }
        if (name.toLowerCase() === 'www-authenticate') {
          return null;
        }
        return null;
      },
    },
    text: async () => body,
  };
}

/** A fake fetch that answers initialize + one method from a table. */
function makeFetch(
  handlers: Record<string, (id: number) => string>,
  opts: {sse?: boolean; sessionId?: string} = {},
) {
  const calls: Array<{url: string; init: any}> = [];
  const fetchFn = jest.fn(async (url: string, init: any) => {
    calls.push({url, init});
    const body = JSON.parse(init.body);
    if (body.method === 'notifications/initialized') {
      return jsonResponse('', {status: 202});
    }
    const handler = handlers[body.method];
    if (!handler) {
      return jsonResponse('', {status: 404});
    }
    const payload = handler(body.id);
    if (opts.sse) {
      return jsonResponse(`event: message\ndata: ${payload}\n\n`, {
        contentType: 'text/event-stream',
        sessionId: opts.sessionId,
      });
    }
    return jsonResponse(payload, {sessionId: opts.sessionId});
  });
  return {fetchFn, calls};
}

const initializeResult = (id: number) =>
  jsonRpcResult(id, {
    protocolVersion: '2025-06-18',
    capabilities: {},
    serverInfo: {name: 'fake', version: '1'},
  });

describe('parseSseMessages', () => {
  it('parses data lines into JSON messages, ignoring comments and events', () => {
    const text =
      ': keep-alive\n' +
      'event: message\n' +
      'data: {"jsonrpc":"2.0","id":1,"result":{"ok":true}}\n\n' +
      'data: {"jsonrpc":"2.0","method":"notifications/message","params":{}}\n\n';
    const messages = parseSseMessages(text);
    expect(messages).toHaveLength(2);
    expect((messages[0] as any).result).toEqual({ok: true});
  });

  it('joins multi-line data blocks and skips non-JSON lines', () => {
    const text = 'data: {"jsonrpc":\ndata: "2.0"}\n\n' + 'data: not-json\n\n';
    const messages = parseSseMessages(text);
    expect(messages).toHaveLength(1);
    expect((messages[0] as any).jsonrpc).toBe('2.0');
  });

  it('returns nothing for an empty body', () => {
    expect(parseSseMessages('')).toEqual([]);
  });
});

describe('McpClient', () => {
  it('initializes over plain JSON and records the session id', async () => {
    const {fetchFn, calls} = makeFetch(
      {initialize: initializeResult},
      {sessionId: 'sess-1'},
    );
    const client = new McpClient('https://example.com/mcp', {
      getAuthHeaders: async () => ({}),
      fetchFn: fetchFn as any,
    });
    await client.initialize();
    expect(client.getSessionId()).toBe('sess-1');
    const initCall = calls.find(
      c => JSON.parse(c.init.body).method === 'initialize',
    );
    expect(initCall).toBeDefined();
    const sent = JSON.parse(initCall!.init.body);
    expect(sent.params.protocolVersion).toBe('2025-06-18');
    expect(sent.params.clientInfo.name).toBe('Task Thread');
    // The session id is sent on subsequent requests.
    const notified = calls.find(
      c => JSON.parse(c.init.body).method === 'notifications/initialized',
    );
    expect(notified).toBeDefined();
  });

  it('lists tools over an SSE reply', async () => {
    const {fetchFn} = makeFetch(
      {
        initialize: initializeResult,
        'tools/list': id =>
          jsonRpcResult(id, {
            tools: [
              {
                name: 'search_docs',
                description: 'Search docs',
                inputSchema: {
                  type: 'object',
                  properties: {query: {type: 'string'}},
                },
              },
            ],
          }),
      },
      {sse: true},
    );
    const client = new McpClient('https://example.com/mcp', {
      getAuthHeaders: async () => ({}),
      fetchFn: fetchFn as any,
    });
    const tools = await client.listTools();
    expect(tools).toHaveLength(1);
    expect(tools[0].name).toBe('search_docs');
    expect(tools[0].inputSchema.properties.query).toBeDefined();
  });

  it('calls a tool and renders text content blocks', async () => {
    const {fetchFn} = makeFetch({
      initialize: initializeResult,
      'tools/call': id =>
        jsonRpcResult(id, {
          content: [
            {type: 'text', text: 'hello'},
            {type: 'text', text: 'world'},
          ],
          isError: false,
        }),
    });
    const client = new McpClient('https://example.com/mcp', {
      getAuthHeaders: async () => ({}),
      fetchFn: fetchFn as any,
    });
    const result = await client.callTool('search_docs', {query: 'x'});
    expect(result.text).toBe('hello\nworld');
    expect(result.isError).toBe(false);
  });

  it('throws on a tool result with isError', async () => {
    const {fetchFn} = makeFetch({
      initialize: initializeResult,
      'tools/call': id =>
        jsonRpcResult(id, {
          content: [{type: 'text', text: 'boom'}],
          isError: true,
        }),
    });
    const client = new McpClient('https://example.com/mcp', {
      getAuthHeaders: async () => ({}),
      fetchFn: fetchFn as any,
    });
    await expect(client.callTool('search_docs', {})).rejects.toThrow(McpError);
  });

  it('throws McpAuthRequiredError on 401 and reports it via onAuthRequired', async () => {
    const onAuthRequired = jest.fn();
    const fetchFn = jest.fn(async () => ({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      headers: {
        get: (name: string) =>
          name.toLowerCase() === 'www-authenticate'
            ? 'Bearer resource_metadata="https://example.com/.well-known/oauth-protected-resource/mcp"'
            : null,
      },
      text: async () => '',
    }));
    const client = new McpClient('https://example.com/mcp', {
      getAuthHeaders: async () => ({}),
      fetchFn: fetchFn as any,
      onAuthRequired,
    });
    await expect(client.initialize()).rejects.toThrow(McpAuthRequiredError);
    expect(onAuthRequired).toHaveBeenCalledWith(
      expect.stringContaining('resource_metadata'),
    );
  });

  it('throws a readable McpError when the server is unreachable', async () => {
    const client = new McpClient('https://example.com/mcp', {
      getAuthHeaders: async () => ({}),
      fetchFn: (async () => {
        throw new Error('Network request failed');
      }) as any,
    });
    await expect(client.initialize()).rejects.toThrow(
      /Could not reach the MCP server/,
    );
  });

  it('throws on a JSON-RPC error envelope', async () => {
    const {fetchFn} = makeFetch({
      initialize: id =>
        JSON.stringify({
          jsonrpc: '2.0',
          id,
          error: {code: -32601, message: 'Method not found'},
        }),
    });
    const client = new McpClient('https://example.com/mcp', {
      getAuthHeaders: async () => ({}),
      fetchFn: fetchFn as any,
    });
    await expect(client.initialize()).rejects.toThrow(/Method not found/);
  });

  it('sends fresh auth headers on every request', async () => {
    let token = 'first';
    const {fetchFn, calls} = makeFetch({
      initialize: initializeResult,
      'tools/list': id => jsonRpcResult(id, {tools: []}),
    });
    const client = new McpClient('https://example.com/mcp', {
      getAuthHeaders: async () => ({Authorization: `Bearer ${token}`}),
      fetchFn: fetchFn as any,
    });
    await client.initialize();
    token = 'second';
    await client.listTools();
    const authHeaders = calls.map(c => c.init.headers.Authorization as string);
    expect(authHeaders[0]).toBe('Bearer first');
    expect(authHeaders).toContain('Bearer second');
  });

  it('aborts and throws a timeout McpError when requestTimeoutMs expires', async () => {
    const fetchFn = jest.fn(
      (_url: string, init: any) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener(
            'abort',
            () => {
              const err = new Error('Aborted');
              err.name = 'AbortError';
              reject(err);
            },
            {once: true},
          );
        }),
    );
    const client = new McpClient('https://example.com/mcp', {
      getAuthHeaders: async () => ({}),
      fetchFn: fetchFn as any,
      requestTimeoutMs: 50,
    });
    await expect(client.initialize()).rejects.toThrow(/timed out/i);
  });

  it('aborts notifications/initialized after notificationTimeoutMs without failing initialize', async () => {
    const fetchFn = jest.fn((_url: string, init: any) => {
      const body = JSON.parse(init.body);
      if (body.method === 'initialize') {
        return Promise.resolve(jsonResponse(initializeResult(body.id)));
      }
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener(
          'abort',
          () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          },
          {once: true},
        );
      });
    });
    const client = new McpClient('https://example.com/mcp', {
      getAuthHeaders: async () => ({}),
      fetchFn: fetchFn as any,
      requestTimeoutMs: 5000,
      notificationTimeoutMs: 40,
    });
    const start = Date.now();
    await expect(client.initialize()).resolves.toBeUndefined();
    expect(Date.now() - start).toBeLessThan(500);
  });

  it('surfaces ContentNetworkBlockedError without masking it as a timeout', async () => {
    applyContentPolicy({hydrated: true, localOnly: true});
    try {
      const fetchFn = jest.fn();
      const client = new McpClient('https://example.com/mcp', {
        getAuthHeaders: async () => ({}),
        fetchFn: fetchFn as any,
        requestTimeoutMs: 50,
      });
      await expect(client.initialize()).rejects.toThrow(
        ContentNetworkBlockedError,
      );
      expect(fetchFn).not.toHaveBeenCalled();
    } finally {
      applyContentPolicy({hydrated: true, localOnly: false});
    }
  });
});
