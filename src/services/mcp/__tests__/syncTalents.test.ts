/**
 * syncMcpTalents: purchase gate, the separate 25-tool cap, and
 * unregister-on-disconnect. The store module is mocked with a mutable
 * fake so each test controls the add-on state + servers + tools.
 */
import {MAX_COMPOSIO_TOOLS} from '../../composio/syncTalents';

jest.mock('../../../store/McpStore', () => ({
  mcpStore: {
    hasMcpAddon: false,
    servers: [] as any[],
    tools: [] as any[],
    callTool: jest.fn(),
  },
}));

function makeTools(serverId: string, serverName: string, count: number) {
  return Array.from({length: count}, (_, i) => ({
    serverId,
    serverName,
    name: `tool_${i}`,
    description: `Tool ${i} of ${serverName}`,
    inputSchema: {type: 'object', properties: {}},
  }));
}

describe('syncMcpTalents', () => {
  let syncMcpTalents: typeof import('../syncTalents').syncMcpTalents;
  let getRegisteredMcpEngineNames: typeof import('../syncTalents').getRegisteredMcpEngineNames;
  let talentRegistry: typeof import('../../talents/TalentRegistry').talentRegistry;
  let getSnapshot: typeof import('../catalogSnapshot').getMcpCatalogSnapshot;
  let store: any;

  beforeEach(() => {
    jest.resetModules();
    const syncModule = require('../syncTalents');
    syncMcpTalents = syncModule.syncMcpTalents;
    getRegisteredMcpEngineNames = syncModule.getRegisteredMcpEngineNames;
    talentRegistry = require('../../talents/TalentRegistry').talentRegistry;
    getSnapshot = require('../catalogSnapshot').getMcpCatalogSnapshot;
    store = require('../../../store/McpStore').mcpStore;
    talentRegistry.reset();
    store.hasMcpAddon = true;
    store.servers = [
      {
        id: 'srv-github',
        name: 'GitHub',
        url: 'https://api.githubcopilot.com/mcp/',
        auth: {kind: 'oauth'},
        curated: true,
        connected: true,
        status: 'ready',
        lastError: null,
      },
    ];
    store.tools = makeTools('srv-github', 'GitHub', 3);
    store.callTool = jest.fn(async () => ({text: 'ok', isError: false}));
  });

  it('registers one engine per tool of a connected server', async () => {
    await syncMcpTalents();
    expect(getRegisteredMcpEngineNames()).toEqual([
      'mcp_github_tool_0',
      'mcp_github_tool_1',
      'mcp_github_tool_2',
    ]);
    expect(talentRegistry.get('mcp_github_tool_0')).toBeDefined();
    expect(getSnapshot().connectedServers).toEqual(['GitHub']);
    expect(getSnapshot().tools).toHaveLength(3);
    expect(getSnapshot().hasAddon).toBe(true);
  });

  it('registers nothing when the add-on has not been purchased', async () => {
    store.hasMcpAddon = false;
    await syncMcpTalents();
    expect(getRegisteredMcpEngineNames()).toEqual([]);
    expect(getSnapshot().hasAddon).toBe(false);
    expect(getSnapshot().tools).toEqual([]);
  });

  it('ignores servers the user added but never connected', async () => {
    store.servers = [
      {
        id: 'srv-idle',
        name: 'Idle',
        url: 'https://idle.example.com/mcp',
        auth: {kind: 'none'},
        curated: false,
        connected: false,
        status: 'idle',
        lastError: null,
      },
    ];
    store.tools = makeTools('srv-idle', 'Idle', 2);
    await syncMcpTalents();
    expect(getRegisteredMcpEngineNames()).toEqual([]);
    expect(getSnapshot().connectedServers).toEqual([]);
  });

  it('caps the exposed tools at 25 across servers', async () => {
    store.servers = [
      {...store.servers[0]},
      {
        id: 'srv-notion',
        name: 'Notion',
        url: 'https://mcp.notion.com/mcp',
        auth: {kind: 'oauth'},
        curated: true,
        connected: true,
        status: 'ready',
        lastError: null,
      },
    ];
    store.tools = [
      ...makeTools('srv-github', 'GitHub', 20),
      ...makeTools('srv-notion', 'Notion', 20),
    ];
    await syncMcpTalents();
    expect(getRegisteredMcpEngineNames()).toHaveLength(25);
    expect(getSnapshot().tools).toHaveLength(25);
    // First server's tools win; the second server is cut off.
    expect(getRegisteredMcpEngineNames()).toContain('mcp_github_tool_19');
    expect(getRegisteredMcpEngineNames()).toContain('mcp_notion_tool_4');
    expect(getRegisteredMcpEngineNames()).not.toContain('mcp_notion_tool_5');
  });

  it('unregisters everything when the server disconnects', async () => {
    await syncMcpTalents();
    expect(getRegisteredMcpEngineNames()).toHaveLength(3);
    store.servers = [{...store.servers[0], connected: false, status: 'idle'}];
    await syncMcpTalents();
    expect(getRegisteredMcpEngineNames()).toEqual([]);
    expect(talentRegistry.get('mcp_github_tool_0')).toBeUndefined();
  });

  it('keeps Composio’s 25-tool cap separate and unchanged', () => {
    // The two caps are independent constants — raising one must never
    // move the other. (Composio's own cap is covered by its sync test;
    // this pins the MCP cap next to it.)
    const {MAX_MCP_TOOLS} = require('../syncTalents');
    expect(MAX_MCP_TOOLS).toBe(25);
    expect(MAX_COMPOSIO_TOOLS).toBe(25);
    expect(MAX_MCP_TOOLS).not.toBe(MAX_COMPOSIO_TOOLS + 1);
  });

  it('coalesces overlapping sync triggers into one trailing pass instead of dropping updates', async () => {
    // Trigger a second sync during the active sync by hooking talentRegistry.register.
    const origRegister = talentRegistry.register.bind(talentRegistry);
    let triggeredMidSync = false;
    const registerSpy = jest
      .spyOn(talentRegistry, 'register')
      .mockImplementation(engine => {
        origRegister(engine);
        if (!triggeredMidSync) {
          triggeredMidSync = true;
          store.tools = makeTools('srv-github', 'GitHub', 5);
          // Multiple overlapping triggers should coalesce into one trailing pass.
          void syncMcpTalents();
          void syncMcpTalents();
        }
      });

    await syncMcpTalents();

    expect(getRegisteredMcpEngineNames()).toHaveLength(5);
    expect(getSnapshot().tools).toHaveLength(5);
    // Pass 1 registered 3 tools; single trailing pass registered 5 tools = 8 total.
    expect(registerSpy).toHaveBeenCalledTimes(8);
  });
});
