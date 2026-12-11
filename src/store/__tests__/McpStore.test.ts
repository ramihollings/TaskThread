/**
 * McpStore: add/remove never touches the network, the add-on gates
 * add/connect, connect lists tools, and secrets stay in the Keychain.
 */
import {runInAction} from 'mobx';

import {mcpStore} from '../McpStore';
import {
  applyContentPolicy,
  ContentNetworkBlockedError,
} from '../../services/privacy/contentPolicy';
import * as Keychain from 'react-native-keychain';

const keychain = Keychain as unknown as Record<string, jest.Mock>;

function jsonRpcResult(id: number, result: Record<string, any>): string {
  return JSON.stringify({jsonrpc: '2.0', id, result});
}

/** Fake fetch answering initialize + tools/list for any MCP server. */
function stubMcpFetch(tools: Array<{name: string; description: string}>) {
  const calls: Array<{url: string; init: any}> = [];
  (global as any).fetch = jest.fn(async (url: string, init: any) => {
    calls.push({url, init});
    const body = JSON.parse(init.body);
    if (body.method === 'notifications/initialized') {
      return {ok: true, status: 202, statusText: '', text: async () => ''};
    }
    if (body.method === 'initialize') {
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: {get: () => 'application/json'},
        text: async () =>
          jsonRpcResult(body.id, {
            protocolVersion: '2025-06-18',
            capabilities: {},
            serverInfo: {name: 'fake', version: '1'},
          }),
      };
    }
    if (body.method === 'tools/list') {
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: {get: () => 'application/json'},
        text: async () =>
          jsonRpcResult(body.id, {
            tools: tools.map(t => ({
              ...t,
              inputSchema: {type: 'object', properties: {}},
            })),
          }),
      };
    }
    return {ok: false, status: 404, statusText: '', text: async () => ''};
  });
  return calls;
}

const flush = () => new Promise<void>(r => setTimeout(r, 0));

beforeEach(async () => {
  jest.clearAllMocks();
  await flush();
  runInAction(() => {
    mcpStore.servers = [];
    mcpStore.tools = [];
    mcpStore.hasMcpAddon = false;
  });
  (mcpStore as any).secretsCache.clear();
  keychain.getGenericPassword.mockResolvedValue(false);
});

describe('addServer', () => {
  it('refuses to add a server before the add-on is purchased', async () => {
    await expect(
      mcpStore.addServer({
        name: 'GitHub',
        url: 'https://api.githubcopilot.com/mcp/',
        authKind: 'oauth',
      }),
    ).rejects.toThrow(/Buy the MCP add-on/);
    expect(mcpStore.servers).toHaveLength(0);
  });

  it('adds a server WITHOUT contacting it (never auto-connects)', async () => {
    const fetchCalls = stubMcpFetch([]);
    mcpStore.setHasMcpAddon(true);
    const server = await mcpStore.addServer({
      name: 'GitHub',
      url: 'https://api.githubcopilot.com/mcp/',
      authKind: 'oauth',
    });
    expect(server.connected).toBe(false);
    expect(server.status).toBe('idle');
    expect(server.curated).toBe(true);
    expect(fetchCalls).toHaveLength(0);
    expect((global as any).fetch).not.toHaveBeenCalled();
  });

  it('rejects plain-http URLs', async () => {
    mcpStore.setHasMcpAddon(true);
    await expect(
      mcpStore.addServer({
        name: 'Local',
        url: 'http://192.168.1.2:8080/mcp',
        authKind: 'none',
      }),
    ).rejects.toThrow(/https:/);
  });

  it('rejects invalid and duplicate URLs', async () => {
    mcpStore.setHasMcpAddon(true);
    await expect(
      mcpStore.addServer({
        name: 'Bad',
        url: 'not a url',
        authKind: 'none',
      }),
    ).rejects.toThrow(/not a valid server URL/);
    await mcpStore.addServer({
      name: 'Docs',
      url: 'https://docs.mcp.cloudflare.com/mcp',
      authKind: 'none',
    });
    await expect(
      mcpStore.addServer({
        name: 'Docs again',
        url: 'https://docs.mcp.cloudflare.com/mcp',
        authKind: 'none',
      }),
    ).rejects.toThrow(/already added/);
  });

  it('marks a hand-typed URL as not curated', async () => {
    mcpStore.setHasMcpAddon(true);
    const server = await mcpStore.addServer({
      name: 'Community',
      url: 'https://mcp.example.com/mcp',
      authKind: 'none',
    });
    expect(server.curated).toBe(false);
  });

  it('stores a pasted credential in the Keychain, not in the config', async () => {
    mcpStore.setHasMcpAddon(true);
    const server = await mcpStore.addServer({
      name: 'GitHub',
      url: 'https://api.githubcopilot.com/mcp/',
      authKind: 'bearer',
      credential: 'ghp_secret',
    });
    expect(keychain.setGenericPassword).toHaveBeenCalledWith(
      'mcp',
      expect.stringContaining('ghp_secret'),
      expect.objectContaining({
        service: `taskthread-mcp-secret-${server.id}`,
      }),
    );
    expect(JSON.stringify(server)).not.toContain('ghp_secret');
  });
});

describe('connectServer', () => {
  it('connects explicitly and lists the server tools', async () => {
    stubMcpFetch([
      {name: 'search_docs', description: 'Search docs'},
      {name: 'get_doc', description: 'Get a doc'},
    ]);
    mcpStore.setHasMcpAddon(true);
    const server = await mcpStore.addServer({
      name: 'Cloudflare Docs',
      url: 'https://docs.mcp.cloudflare.com/mcp',
      authKind: 'none',
    });
    await mcpStore.connectServer(server.id);
    expect(server.connected).toBe(true);
    expect(server.status).toBe('ready');
    expect(mcpStore.tools).toHaveLength(2);
    expect(mcpStore.tools[0].serverId).toBe(server.id);
    expect(mcpStore.tools[0].serverName).toBe('Cloudflare Docs');
  });

  it('refuses to connect before the add-on is purchased', async () => {
    mcpStore.setHasMcpAddon(true);
    const server = await mcpStore.addServer({
      name: 'Docs',
      url: 'https://docs.mcp.cloudflare.com/mcp',
      authKind: 'none',
    });
    mcpStore.setHasMcpAddon(false);
    await expect(mcpStore.connectServer(server.id)).rejects.toThrow(
      /Buy the MCP add-on/,
    );
  });

  it('marks the server needs-auth on a 401 instead of crashing', async () => {
    (global as any).fetch = jest.fn(async () => ({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      headers: {
        get: (name: string) =>
          name.toLowerCase() === 'www-authenticate'
            ? 'Bearer realm="mcp"'
            : null,
      },
      text: async () => '',
    }));
    mcpStore.setHasMcpAddon(true);
    const server = await mcpStore.addServer({
      name: 'Notion',
      url: 'https://mcp.notion.com/mcp',
      authKind: 'oauth',
    });
    await expect(mcpStore.connectServer(server.id)).rejects.toThrow();
    expect(server.status).toBe('needs-auth');
    expect(server.connected).toBe(false);
  });
});

describe('removeServer / disconnectServer', () => {
  it('removes the config, its tools and its Keychain secret', async () => {
    stubMcpFetch([{name: 'search_docs', description: 'Search docs'}]);
    mcpStore.setHasMcpAddon(true);
    const server = await mcpStore.addServer({
      name: 'Docs',
      url: 'https://docs.mcp.cloudflare.com/mcp',
      authKind: 'none',
    });
    await mcpStore.connectServer(server.id);
    expect(mcpStore.tools).toHaveLength(1);
    await mcpStore.removeServer(server.id);
    expect(mcpStore.servers).toHaveLength(0);
    expect(mcpStore.tools).toHaveLength(0);
    expect(keychain.resetGenericPassword).toHaveBeenCalledWith({
      service: `taskthread-mcp-secret-${server.id}`,
    });
  });

  it('disconnect keeps the config but drops the tools', async () => {
    stubMcpFetch([{name: 'search_docs', description: 'Search docs'}]);
    mcpStore.setHasMcpAddon(true);
    const server = await mcpStore.addServer({
      name: 'Docs',
      url: 'https://docs.mcp.cloudflare.com/mcp',
      authKind: 'none',
    });
    await mcpStore.connectServer(server.id);
    await mcpStore.disconnectServer(server.id);
    expect(server.connected).toBe(false);
    expect(mcpStore.tools).toHaveLength(0);
    expect(mcpStore.servers).toHaveLength(1);
  });
});

describe('callTool', () => {
  it('refuses to call a tool on a server that is not connected', async () => {
    mcpStore.setHasMcpAddon(true);
    const server = await mcpStore.addServer({
      name: 'Docs',
      url: 'https://docs.mcp.cloudflare.com/mcp',
      authKind: 'none',
    });
    await expect(
      mcpStore.callTool(server.id, 'search_docs', {}),
    ).rejects.toThrow(/not connected/);
  });
});

describe('signInServer', () => {
  it('blocks OAuth discovery fetches when Stay on this device is enabled', async () => {
    const fetchSpy = jest.fn();
    (global as any).fetch = fetchSpy;
    mcpStore.setHasMcpAddon(true);
    const server = await mcpStore.addServer({
      name: 'Notion',
      url: 'https://mcp.notion.com/mcp',
      authKind: 'oauth',
    });
    applyContentPolicy({hydrated: true, localOnly: true});
    await expect(mcpStore.signInServer(server.id)).rejects.toThrow(
      ContentNetworkBlockedError,
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('passes an AbortSignal via withContentRequest during discovery', async () => {
    const fetchSpy = jest.fn(async () => ({
      ok: false,
      status: 404,
      json: async () => ({}),
    }));
    (global as any).fetch = fetchSpy;
    mcpStore.setHasMcpAddon(true);
    const server = await mcpStore.addServer({
      name: 'Notion',
      url: 'https://mcp.notion.com/mcp',
      authKind: 'oauth',
    });
    await expect(mcpStore.signInServer(server.id)).rejects.toThrow(
      /protected-resource metadata/,
    );
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://mcp.notion.com/.well-known/oauth-protected-resource/mcp',
      expect.objectContaining({signal: expect.any(AbortSignal)}),
    );
  });
});

describe('sideload flavor auto-unlock (__PHONE_AGENT__)', () => {
  afterEach(() => {
    (global as any).__PHONE_AGENT__ = false;
  });

  it('auto-unlocks MCP in the sideload build and resists BillingStore false refreshes', () => {
    (global as any).__PHONE_AGENT__ = true;
    mcpStore.setHasMcpAddon(false);
    expect(mcpStore.hasMcpAddon).toBe(true);
  });
});

describe('refreshConnectedServers', () => {
  it('reconnects connected servers in bounded parallel, skips idle servers, isolates failures, and syncs talents once', async () => {
    const syncModule = require('../../services/mcp/syncTalents');
    const syncSpy = jest
      .spyOn(syncModule, 'syncMcpTalents')
      .mockResolvedValue(undefined);

    let inFlight = 0;
    let peakInFlight = 0;
    const contactedUrls: string[] = [];

    (global as any).fetch = jest.fn(async (url: string, init: any) => {
      contactedUrls.push(url);
      const body = JSON.parse(init.body);
      if (body.method === 'notifications/initialized') {
        return {ok: true, status: 202, statusText: '', text: async () => ''};
      }
      inFlight++;
      peakInFlight = Math.max(peakInFlight, inFlight);
      try {
        await new Promise(r => setTimeout(r, 25));
        if (url.includes('/broken')) {
          return {
            ok: false,
            status: 500,
            statusText: 'Internal Server Error',
            text: async () => '',
          };
        }
        if (body.method === 'initialize') {
          return {
            ok: true,
            status: 200,
            statusText: 'OK',
            headers: {get: () => 'application/json'},
            text: async () =>
              jsonRpcResult(body.id, {
                protocolVersion: '2025-06-18',
                capabilities: {},
                serverInfo: {name: 'fake', version: '1'},
              }),
          };
        }
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: {get: () => 'application/json'},
          text: async () =>
            jsonRpcResult(body.id, {
              tools: [
                {
                  name: 'ping',
                  description: 'Ping',
                  inputSchema: {type: 'object', properties: {}},
                },
              ],
            }),
        };
      } finally {
        inFlight--;
      }
    });

    runInAction(() => {
      mcpStore.hasMcpAddon = true;
      mcpStore.servers = [
        ...['s1', 's2', 's3', 's4', 'broken'].map(name => ({
          id: `id-${name}`,
          name,
          url: `https://mcp.example.com/${name}`,
          auth: {kind: 'none' as const},
          curated: false,
          connected: true,
          status: 'ready' as const,
          lastError: null,
        })),
        {
          id: 'id-idle',
          name: 'Idle',
          url: 'https://mcp.example.com/idle',
          auth: {kind: 'none' as const},
          curated: false,
          connected: false,
          status: 'idle' as const,
          lastError: null,
        },
      ];
    });

    await mcpStore.refreshConnectedServers();

    expect(peakInFlight).toBe(4);
    expect(syncSpy).toHaveBeenCalledTimes(1);
    expect(contactedUrls.some(u => u.includes('/idle'))).toBe(false);
    expect(mcpStore.servers.find(s => s.id === 'id-broken')?.status).toBe(
      'error',
    );
    expect(mcpStore.servers.find(s => s.id === 'id-broken')?.connected).toBe(
      false,
    );
    expect(mcpStore.servers.find(s => s.id === 'id-s1')?.status).toBe('ready');
    expect(mcpStore.tools).toHaveLength(4);
    syncSpy.mockRestore();
  });
});
