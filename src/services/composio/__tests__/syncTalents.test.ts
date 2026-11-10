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
      listToolsForToolkit: jest.fn(async (slug: string) =>
        makeTools(slug, 3),
      ),
      executeTool: jest.fn(async () => ({successful: true, data: {ok: true}})),
    };
    store.hasApiKey = true;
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
    );
    expect(result.type).toBe('text');
  });
});
