import {COMPOSIO_API_BASE, ComposioApiError, ComposioClient} from '../client';
import {
  applyContentPolicy,
  ContentNetworkBlockedError,
} from '../../privacy/contentPolicy';

function jsonResponse(payload: any, ok = true, status = 200) {
  return {
    ok,
    status,
    statusText: ok ? 'OK' : 'Error',
    json: async () => payload,
    text: async () => JSON.stringify(payload),
  };
}

function makeFetch(responses: any[]) {
  const calls: Array<{url: string; init: any}> = [];
  const fetchFn = jest.fn(async (url: string, init: any) => {
    calls.push({url, init});
    const next = responses.shift();
    if (next instanceof Error) {
      throw next;
    }
    return next;
  });
  return {fetchFn, calls};
}

describe('ComposioClient', () => {
  it('sends the x-api-key header and validates a good key', async () => {
    const {fetchFn, calls} = makeFetch([jsonResponse({items: []})]);
    const client = new ComposioClient('ak-test', fetchFn as any);
    await client.validateKey('user-1');
    expect(calls[0].url).toContain('/api/v3.1/connected_accounts');
    expect(calls[0].url).toContain('user_ids=user-1');
    expect(calls[0].init.headers['x-api-key']).toBe('ak-test');
  });

  it('surfaces the API error message on a bad key', async () => {
    const {fetchFn} = makeFetch([
      jsonResponse({error: {message: 'Invalid API key'}}, false, 401),
    ]);
    const client = new ComposioClient('ak-bad', fetchFn as any);
    await expect(client.validateKey('user-1')).rejects.toMatchObject({
      status: 401,
      message: 'Invalid API key',
    });
  });

  it('creates a Tool Router session and parses the id', async () => {
    const {fetchFn, calls} = makeFetch([jsonResponse({session_id: 'sess-9'})]);
    const client = new ComposioClient('ak', fetchFn as any);
    const {sessionId} = await client.createToolRouterSession('user-1');
    expect(sessionId).toBe('sess-9');
    expect(calls[0].init.method).toBe('POST');
    expect(JSON.parse(calls[0].init.body)).toEqual({user_id: 'user-1'});
  });

  it('parses connected accounts from the items wrapper', async () => {
    const {fetchFn} = makeFetch([
      jsonResponse({
        items: [
          {
            id: 'ca-1',
            user_id: 'user-1',
            toolkit: {slug: 'Gmail'},
            status: 'ACTIVE',
          },
          {
            id: 'ca-2',
            user_id: 'user-1',
            toolkit_slug: 'github',
            status: 'ACTIVE',
          },
          {
            id: 'ca-3',
            user_id: 'other',
            toolkit_slug: 'github',
            status: 'ACTIVE',
          },
          {
            id: 'ca-4',
            user_id: 'user-1',
            experimental: {account_type: 'SHARED'},
            toolkit_slug: 'github',
            status: 'ACTIVE',
          },
          {id: 'ca-5', toolkit_slug: 'github', status: 'ACTIVE'},
          {id: '', toolkit: {slug: 'broken'}, status: 'ACTIVE'},
        ],
      }),
    ]);
    const client = new ComposioClient('ak', fetchFn as any);
    const accounts = await client.listConnectedAccounts('user-1');
    expect(accounts).toEqual([
      {connectedAccountId: 'ca-1', toolkitSlug: 'gmail', status: 'ACTIVE'},
      {connectedAccountId: 'ca-2', toolkitSlug: 'github', status: 'ACTIVE'},
    ]);
  });

  it('parses tools for a toolkit', async () => {
    const {fetchFn} = makeFetch([
      jsonResponse({
        items: [
          {
            slug: 'GMAIL_SEND_EMAIL',
            name: 'Send email',
            description: 'Send an email',
            input_parameters: {
              type: 'object',
              properties: {to: {type: 'string'}},
            },
          },
        ],
      }),
    ]);
    const client = new ComposioClient('ak', fetchFn as any);
    const tools = await client.listToolsForToolkit('gmail');
    expect(tools).toHaveLength(1);
    expect(tools[0]).toMatchObject({
      slug: 'GMAIL_SEND_EMAIL',
      toolkitSlug: 'gmail',
    });
    expect(tools[0].parameters.type).toBe('object');
  });

  it('executes a tool and returns its data', async () => {
    const {fetchFn, calls} = makeFetch([
      jsonResponse({successful: true, data: {id: 'msg-1'}, error: null}),
    ]);
    const client = new ComposioClient('ak', fetchFn as any);
    const result = await client.executeTool('GMAIL_SEND_EMAIL', 'user-1', {
      to: 'a@b.c',
    });
    expect(result).toEqual({
      successful: true,
      data: {id: 'msg-1'},
      error: undefined,
    });
    expect(calls[0].url).toContain('/tools/execute/GMAIL_SEND_EMAIL');
    expect(JSON.parse(calls[0].init.body)).toEqual({
      arguments: {to: 'a@b.c'},
      user_id: 'user-1',
    });
  });

  it('reports an unsuccessful execution with its error', async () => {
    const {fetchFn} = makeFetch([
      jsonResponse({successful: false, data: null, error: 'quota exceeded'}),
    ]);
    const client = new ComposioClient('ak', fetchFn as any);
    const result = await client.executeTool('X', 'user-1', {});
    expect(result.successful).toBe(false);
    expect(result.error).toBe('quota exceeded');
  });

  it('returns the hosted-auth redirect URL from the link flow', async () => {
    const {fetchFn} = makeFetch([
      jsonResponse({items: [{id: 'ac-1', toolkit: {slug: 'gmail'}}]}),
      jsonResponse({redirect_url: 'https://auth.composio.dev/start'}),
    ]);
    const client = new ComposioClient('ak', fetchFn as any);
    const url = await client.createConnectLink('user-1', 'gmail', 'Gmail');
    expect(url).toBe('https://auth.composio.dev/start');
  });

  it('rejects mismatched auth configs and off-site login URLs', async () => {
    const {fetchFn} = makeFetch([
      jsonResponse({items: [{id: 'wrong', toolkit: {slug: 'gmail'}}]}),
      jsonResponse({items: [{id: 'right', toolkit: {slug: 'github'}}]}),
      jsonResponse({
        redirect_url: 'https://connect.composio.dev.evil.example/login',
      }),
    ]);
    const client = new ComposioClient('ak', fetchFn as any);
    await expect(client.findAuthConfigId('github')).resolves.toBeNull();
    await expect(
      client.createConnectLink('user-1', 'github', 'GitHub'),
    ).rejects.toThrow(/sign-in link/);
  });

  it('uses a single-toolkit managed Connect Link for a new personal project', async () => {
    const {fetchFn, calls} = makeFetch([
      jsonResponse({items: []}),
      jsonResponse({session_id: 'tr_123'}),
      jsonResponse({redirect_url: 'https://connect.composio.dev/link/ln_01'}),
    ]);
    const client = new ComposioClient('ak', fetchFn);
    await expect(
      client.createConnectLink('private', 'github', 'GitHub'),
    ).resolves.toBe('https://connect.composio.dev/link/ln_01');
    expect(JSON.parse(calls[1].init.body)).toEqual({
      user_id: 'private',
      toolkits: {enable: ['github']},
    });
    expect(calls[2].url).toBe(
      COMPOSIO_API_BASE + '/tool_router/session/tr_123/link',
    );
    expect(JSON.parse(calls[2].init.body)).toEqual({
      toolkit: 'github',
      experimental: {account_type: 'PRIVATE'},
    });
  });

  it('recognizes an active private account with omitted owner only for the correct local link', async () => {
    const linked = {
      id: 'ca_linked',
      status: 'ACTIVE',
      toolkit: {slug: 'github'},
    };
    const response = {
      items: [
        linked,
        {...linked, user_id: 'someone-else'},
        {...linked, toolkit: {slug: 'notion'}},
        {...linked, id: 'ca_other'},
        {...linked, experimental: {account_type: 'SHARED'}},
        {...linked, is_disabled: true},
        {...linked, auth_config: {is_disabled: true}},
      ],
    };
    const {fetchFn} = makeFetch([
      jsonResponse({items: []}),
      jsonResponse({session_id: 'tr_one'}),
      jsonResponse({
        redirect_url: 'https://connect.composio.dev/link/test',
        connected_account_id: linked.id,
      }),
      jsonResponse(response),
      jsonResponse(response),
    ]);
    await new ComposioClient('personal', fetchFn).createConnectLink(
      'phone',
      'github',
      'GitHub',
    );
    const afterBrowser = new ComposioClient('personal', fetchFn);
    await expect(afterBrowser.listConnectedAccounts('phone')).resolves.toEqual([
      {
        connectedAccountId: 'ca_linked',
        toolkitSlug: 'github',
        status: 'ACTIVE',
      },
    ]);
    await expect(afterBrowser.listConnectedAccounts('other')).resolves.toEqual(
      [],
    );
  });

  it('explains the dashboard step when the managed session is unavailable', async () => {
    const {fetchFn} = makeFetch([jsonResponse({items: []}), jsonResponse({})]);
    const client = new ComposioClient('ak', fetchFn as any);
    const err = await client
      .createConnectLink('user-1', 'gmail', 'Gmail')
      .catch(e => e);
    expect(err).toBeInstanceOf(ComposioApiError);
    expect(err.message).toMatch(/Composio dashboard/);
    expect(err.message).toMatch(/Auth Configs/);
  });

  it('aborts and throws a timeout ComposioApiError when timeoutMs expires', async () => {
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
    const client = new ComposioClient(
      'ak',
      fetchFn as any,
      COMPOSIO_API_BASE,
      50,
    );
    await expect(client.listToolsForToolkit('gmail')).rejects.toThrow(
      /timed out/i,
    );
  });

  it('surfaces ContentNetworkBlockedError without masking it as a timeout', async () => {
    applyContentPolicy({hydrated: true, localOnly: true});
    try {
      const fetchFn = jest.fn();
      const client = new ComposioClient(
        'ak',
        fetchFn as any,
        COMPOSIO_API_BASE,
        50,
      );
      await expect(client.listToolsForToolkit('gmail')).rejects.toThrow(
        ContentNetworkBlockedError,
      );
      expect(fetchFn).not.toHaveBeenCalled();
    } finally {
      applyContentPolicy({hydrated: true, localOnly: false});
    }
  });
});
