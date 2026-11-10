/**
 * MCP wildcard dispatch: declaring `mcp` in a Pal admits the
 * dynamically registered `mcp_*` tools — the same shape as the
 * existing Composio wildcard — and a Pal without `mcp` never sees
 * them. The phone-agent exclusion is covered separately in
 * src/phoneAgent/__tests__/mcpExclusion.test.ts (that folder owns
 * the lane-B import boundary).
 */
import {McpToolEngine} from '../McpEngines';
import {
  deriveToolSchemas,
  expandTalentNamesForDispatch,
  registerDefaultTalents,
  resetRegisteredFlag,
  talentRegistry,
} from '../index';

const mcpTool = {
  serverId: 'srv-github',
  serverName: 'GitHub',
  name: 'search_repos',
  description: 'Search repositories',
  inputSchema: {type: 'object', properties: {}},
};

beforeEach(() => {
  talentRegistry.reset();
  resetRegisteredFlag();
});

afterEach(() => {
  talentRegistry.reset();
  resetRegisteredFlag();
});

describe('mcp wildcard', () => {
  it('deriveToolSchemas([mcp]) includes the catalog engine and every mcp_* tool', () => {
    registerDefaultTalents();
    talentRegistry.register(
      new McpToolEngine(mcpTool, {
        callTool: async () => ({text: 'ok', isError: false}),
      }),
    );
    const names = deriveToolSchemas(['mcp']).map(d => d.function.name);
    expect(names).toContain('mcp');
    expect(names).toContain('mcp_github_search_repos');
  });

  it('deriveToolSchemas without mcp excludes mcp_* tools', () => {
    registerDefaultTalents();
    talentRegistry.register(
      new McpToolEngine(mcpTool, {
        callTool: async () => ({text: 'ok', isError: false}),
      }),
    );
    const names = deriveToolSchemas(['web_search']).map(d => d.function.name);
    expect(names).not.toContain('mcp');
    expect(names).not.toContain('mcp_github_search_repos');
  });

  it('expandTalentNamesForDispatch admits mcp_* tools for an mcp Pal', () => {
    registerDefaultTalents();
    talentRegistry.register(
      new McpToolEngine(mcpTool, {
        callTool: async () => ({text: 'ok', isError: false}),
      }),
    );
    const expanded = expandTalentNamesForDispatch(['mcp']);
    expect(expanded).toContain('mcp_github_search_repos');
    expect(expandTalentNamesForDispatch(['web_search'])).toEqual([
      'web_search',
    ]);
  });
});
