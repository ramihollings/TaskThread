/**
 * syncTalents: catalog fetch → dynamic engine generation, the 25-tool
 * cap, and unregister-on-key-removal. The store module is mocked with
 * a mutable fake so each test controls key state + connections; the
 * Composio client is a fake returning synthetic tool lists.
 */

jest.mock('../../../store/ComposioStore', () => ({
  composioStore: {
    hasApiKey: true,
    userId: 'install-user-1',
    connections: [] as Array<{
      connectedAccountId: string;
      toolkitSlug: string;
      status: string;
    }>,
    getClient: jest.fn(),
  },
}));

function makeTools(toolkitSlug: string, count: number, offset = 0) {
  return Array.from({length: count}, (_, i) => ({
    slug: `${toolkitSlug.toUpperCase()}_TOOL_${offset + i}`,
    name: `${toolkitSlug} tool ${offset + i}`,
    description: `Tool ${offset + i} of ${toolkitSlug}`,
    toolkitSlug,
    parameters: {type: 'object', properties: {}},
  }));
}

describe('syncComposioTalents', () => {
  let syncComposioTalents: typeof import('../syncTalents').syncComposioTalents;
  let getRegisteredComposioEngineNames: typeof import('../syncTalents').getRegisteredComposioEngineNames;
  let talentRegistry: typeof import('../../talents/TalentRegistry').talentRegistry;
  let getSnapshot: typeof import('../catalogSnapshot').getComposioCatalogSnapshot;
  let store: any;
  let client: any;

  beforeEach(() => {
    jest.resetModules();
    const syncModule = require('../syncTalents');
    syncComposioTalents = syncModule.syncComposioTalents;
    getRegisteredComposioEngineNames =
      syncModule.getRegisteredComposioEngineNames;
    talentRegistry = require('../../talents/TalentRegistry').talentRegistry;
    getSnapshot = require('../catalogSnapshot').getComposioCatalogSnapshot;
    store = require('../../../store/ComposioStore').composioStore;
    client = {
      listToolsForToolkit: jest.fn(async (slug: string) => makeTools(slug, 3)),
      executeTool: jest.fn(async () => ({successful: true, data: {ok: true}})),
    };
    store.hasApiKey = true;
    store.chatToolsEnabled = true;
    store.userId = 'install-user-1';
    store.connections = [
      {connectedAccountId: 'ca-1', toolkitSlug: 'gmail', status: 'ACTIVE'},
    ];
    store.getClient = jest.fn(async () => client);
  });

  it('registers one engine per tool of a connected toolkit', async () => {
    await syncComposioTalents();
    expect(getRegisteredComposioEngineNames()).toEqual([
      'composio_gmail_tool_0',
      'composio_gmail_tool_1',
      'composio_gmail_tool_2',
    ]);
    expect(talentRegistry.get('composio_gmail_tool_0')).toBeDefined();
    expect(getSnapshot().connectedToolkits).toEqual(['gmail']);
    expect(getSnapshot().tools).toHaveLength(3);
  });

  it('skips toolkits whose connection is not ACTIVE', async () => {
    store.connections = [
      {connectedAccountId: 'ca-1', toolkitSlug: 'gmail', status: 'INITIATED'},
    ];
    await syncComposioTalents();
    expect(getRegisteredComposioEngineNames()).toEqual([]);
    expect(client.listToolsForToolkit).not.toHaveBeenCalled();
  });

  it('caps the exposed tools at 25 across toolkits', async () => {
    client.listToolsForToolkit = jest.fn(async (slug: string) =>
      makeTools(slug, 20),
    );
    store.connections = [
      {connectedAccountId: 'ca-1', toolkitSlug: 'gmail', status: 'ACTIVE'},
      {connectedAccountId: 'ca-2', toolkitSlug: 'slack', status: 'ACTIVE'},
    ];
    await syncComposioTalents();
    expect(getRegisteredComposioEngineNames()).toHaveLength(25);
    expect(getSnapshot().tools).toHaveLength(25);
  });

  it('unregisters everything when the key is removed', async () => {
    await syncComposioTalents();
    expect(getRegisteredComposioEngineNames().length).toBeGreaterThan(0);

    store.hasApiKey = false;
    await syncComposioTalents();
    expect(getRegisteredComposioEngineNames()).toEqual([]);
    expect(talentRegistry.get('composio_gmail_tool_0')).toBeUndefined();
    expect(getSnapshot()).toEqual({
      hasKey: false,
      connectedToolkits: [],
      tools: [],
    });
  });

  it('a registered engine executes through the client with the install user id', async () => {
    await syncComposioTalents();
    const engine = talentRegistry.get('composio_gmail_tool_0')!;
    const result = await engine.execute({to: 'a@b.c'});
    expect(client.executeTool).toHaveBeenCalledWith(
      'GMAIL_TOOL_0',
      'install-user-1',
      {to: 'a@b.c'},
      'ca-1',
    );
    expect(result.type).toBe('text');
  });

  it('refuses a previously registered chat tool after consent is removed', async () => {
    await syncComposioTalents();
    const engine = talentRegistry.get('composio_gmail_tool_0')!;
    store.chatToolsEnabled = false;
    await engine.execute({});
    expect(client.executeTool).not.toHaveBeenCalled();
  });

  it('produces the exact same 25-tool subset in account order when parallel responses arrive out of order', async () => {
    const delays: Record<string, number> = {
      gmail: 60,
      slack: 20,
      github: 5,
    };
    client.listToolsForToolkit = jest.fn(async (slug: string) => {
      await new Promise(r => setTimeout(r, delays[slug] ?? 0));
      return makeTools(slug, 15);
    });
    store.connections = [
      {connectedAccountId: 'ca-1', toolkitSlug: 'gmail', status: 'ACTIVE'},
      {connectedAccountId: 'ca-2', toolkitSlug: 'slack', status: 'ACTIVE'},
      {connectedAccountId: 'ca-3', toolkitSlug: 'github', status: 'ACTIVE'},
    ];

    await syncComposioTalents();

    // Expected sequential subset: all 15 gmail tools + first 10 slack tools, 0 github tools.
    const expected = [
      ...Array.from({length: 15}, (_, i) => `composio_gmail_tool_${i}`),
      ...Array.from({length: 10}, (_, i) => `composio_slack_tool_${i}`),
    ].sort();
    expect(getRegisteredComposioEngineNames()).toEqual(expected);
    expect(getSnapshot().tools).toHaveLength(25);
    expect(getSnapshot().tools[0].toolkitSlug).toBe('gmail');
    expect(getSnapshot().tools[15].toolkitSlug).toBe('slack');
  });

  it('keeps existing Composio engines registered while refresh fetches are pending and swaps atomically', async () => {
    await syncComposioTalents();
    expect(talentRegistry.get('composio_gmail_tool_0')).toBeDefined();

    let resolveFetch!: (tools: any[]) => void;
    client.listToolsForToolkit = jest.fn(
      () =>
        new Promise(resolve => {
          resolveFetch = resolve;
        }),
    );
    store.connections = [
      {connectedAccountId: 'ca-2', toolkitSlug: 'slack', status: 'ACTIVE'},
    ];

    const pendingSync = syncComposioTalents();
    await new Promise(r => setTimeout(r, 0));

    // Existing gmail tools must still be registered while slack fetch is in flight.
    expect(talentRegistry.get('composio_gmail_tool_0')).toBeDefined();
    expect(getRegisteredComposioEngineNames()).toEqual([
      'composio_gmail_tool_0',
      'composio_gmail_tool_1',
      'composio_gmail_tool_2',
    ]);

    resolveFetch(makeTools('slack', 2));
    await pendingSync;

    expect(talentRegistry.get('composio_gmail_tool_0')).toBeUndefined();
    expect(getRegisteredComposioEngineNames()).toEqual([
      'composio_slack_tool_0',
      'composio_slack_tool_1',
    ]);
  });

  it('keeps the catalog closed when only reading knowledge', async () => {
    store.chatToolsEnabled = false;
    await syncComposioTalents();
    expect(store.getClient).not.toHaveBeenCalled();
    expect(getRegisteredComposioEngineNames()).toEqual([]);
  });

  it('coalesces triggers arriving during an active sync into one trailing pass', async () => {
    let resolveFirst!: (tools: any[]) => void;
    let calls = 0;
    client.listToolsForToolkit = jest.fn((slug: string) => {
      calls++;
      if (calls === 1) {
        return new Promise(resolve => {
          resolveFirst = resolve;
        });
      }
      return Promise.resolve(makeTools(slug, 2));
    });

    const first = syncComposioTalents();
    await new Promise(r => setTimeout(r, 0));

    // Mutate connections and fire multiple overlapping triggers while pass 1 is active.
    store.connections = [
      {connectedAccountId: 'ca-2', toolkitSlug: 'github', status: 'ACTIVE'},
    ];
    const second = syncComposioTalents();
    const third = syncComposioTalents();
    expect(second).toBe(first);
    expect(third).toBe(first);

    resolveFirst(makeTools('gmail', 1));
    await first;

    // Pass 1 fetched gmail, single trailing pass fetched github.
    expect(calls).toBe(2);
    expect(getRegisteredComposioEngineNames()).toEqual([
      'composio_github_tool_0',
      'composio_github_tool_1',
    ]);
  });
});
