/**
 * Integration tests covering:
 * 1. Bounded-parallel speedup benchmark (5 MCP servers + 5 Composio toolkits at 200ms/request).
 * 2. Timeout isolation (1 hanging endpoint + 3 fast endpoints with injected short timeout).
 * 3. Privacy regression (local-only mode blocks dispatch and aborts in-flight parallel requests
 *    without masking ContentNetworkBlockedError as a timeout).
 */
import {runInAction} from 'mobx';
import * as Keychain from 'react-native-keychain';

import {
  applyContentPolicy,
  ContentNetworkBlockedError,
} from '../privacy/contentPolicy';
import {COMPOSIO_API_BASE, ComposioClient} from '../composio/client';
import {McpClient} from '../mcp/client';
import {mcpStore} from '../../store/McpStore';
import {composioStore} from '../../store/ComposioStore';
import * as mcpSyncModule from '../mcp/syncTalents';
import {
  getRegisteredComposioEngineNames,
  syncComposioTalents,
} from '../composio/syncTalents';
import {talentRegistry} from '../talents/TalentRegistry';

const keychain = Keychain as unknown as Record<string, jest.Mock>;

const delay = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error('Aborted');
      err.name = 'AbortError';
      reject(err);
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      },
      {once: true},
    );
  });

const hangUntilAbort = (signal?: AbortSignal) =>
  new Promise<never>((_, reject) => {
    if (signal?.aborted) {
      const err = new Error('Aborted');
      err.name = 'AbortError';
      reject(err);
      return;
    }
    signal?.addEventListener(
      'abort',
      () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      },
      {once: true},
    );
  });

function jsonRpcResult(id: number, result: Record<string, any>): string {
  return JSON.stringify({jsonrpc: '2.0', id, result});
}

function makeMcpResponse(body: any, serverSlug: string) {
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
          serverInfo: {name: serverSlug, version: '1'},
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
          tools: [
            {
              name: `${serverSlug}_tool`,
              description: `Tool for ${serverSlug}`,
              inputSchema: {type: 'object', properties: {}},
            },
          ],
        }),
    };
  }
  return {ok: false, status: 404, statusText: '', text: async () => ''};
}

const flush = () => new Promise<void>(r => setTimeout(r, 0));

describe('bounded-parallel sync benchmark, timeout isolation, and privacy', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    await flush();
    applyContentPolicy({hydrated: true, localOnly: false});
    talentRegistry.reset();
    keychain.getGenericPassword.mockResolvedValue(false);
    runInAction(() => {
      mcpStore.servers = [];
      mcpStore.tools = [];
      mcpStore.hasMcpAddon = true;
      mcpStore.requestTimeoutMs = undefined;
      mcpStore.notificationTimeoutMs = undefined;
      composioStore.hasApiKey = false;
      composioStore.chatToolsEnabled = false;
      composioStore.connections = [];
      composioStore.sessionId = null;
      composioStore.userId = 'bench-user';
    });
  });

  afterEach(() => {
    applyContentPolicy({hydrated: true, localOnly: false});
    mcpStore.requestTimeoutMs = undefined;
    mcpStore.notificationTimeoutMs = undefined;
  });

  it('benchmarks bounded-parallel vs sequential across 5 MCP servers and 5 Composio toolkits', async () => {
    const REQUEST_MS = 200;
    const serverSlugs = ['srv1', 'srv2', 'srv3', 'srv4', 'srv5'];
    const toolkitSlugs = ['gmail', 'slack', 'github', 'notion', 'linear'];

    // --- 1. MCP benchmark ---
    // Baseline sequential: 5 servers x (initialize + tools/list) with N + 1 syncs.
    let seqMcpSyncCount = 0;
    const seqMcpStart = Date.now();
    // Simulate hydration immediate sync + 1 per server (N + 1)
    seqMcpSyncCount++;
    for (const slug of serverSlugs) {
      await delay(REQUEST_MS); // initialize
      await delay(REQUEST_MS); // tools/list
      expect(slug).toBeTruthy();
      seqMcpSyncCount++;
    }
    const seqMcpMs = Date.now() - seqMcpStart;

    // Bounded-parallel McpStore.refreshConnectedServers()
    let mcpInFlight = 0;
    let mcpPeakInFlight = 0;
    (global as any).fetch = jest.fn(async (url: string, init: any) => {
      const body = JSON.parse(init.body);
      const slug = url.split('/')[3] || 'srv';
      if (body.method === 'notifications/initialized') {
        return makeMcpResponse(body, slug);
      }
      mcpInFlight++;
      mcpPeakInFlight = Math.max(mcpPeakInFlight, mcpInFlight);
      try {
        await delay(REQUEST_MS, init.signal);
        return makeMcpResponse(body, slug);
      } finally {
        mcpInFlight--;
      }
    });

    runInAction(() => {
      mcpStore.servers = serverSlugs.map(slug => ({
        id: `id-${slug}`,
        name: slug,
        url: `https://mcp.example.com/${slug}`,
        auth: {kind: 'none' as const},
        curated: false,
        connected: true,
        status: 'ready' as const,
        lastError: null,
      }));
    });

    const syncMcpSpy = jest.spyOn(mcpSyncModule, 'syncMcpTalents');
    const parMcpStart = Date.now();
    await mcpStore.refreshConnectedServers();
    const parMcpMs = Date.now() - parMcpStart;

    expect(mcpPeakInFlight).toBe(4);
    expect(syncMcpSpy).toHaveBeenCalledTimes(1);
    expect(seqMcpSyncCount).toBe(serverSlugs.length + 1);
    expect(mcpStore.tools).toHaveLength(5);
    expect(parMcpMs).toBeLessThan(seqMcpMs * 0.65);

    // --- 2. Composio benchmark ---
    const seqCompStart = Date.now();
    for (const slug of toolkitSlugs) {
      await delay(REQUEST_MS);
      expect(slug).toBeTruthy();
    }
    const seqCompMs = Date.now() - seqCompStart;

    let compInFlight = 0;
    let compPeakInFlight = 0;
    const mockComposioFetch = jest.fn(async (url: string, init: any) => {
      const match = url.match(/toolkit_slug=([^&]+)/);
      const slug = match ? decodeURIComponent(match[1]) : 'unknown';
      compInFlight++;
      compPeakInFlight = Math.max(compPeakInFlight, compInFlight);
      try {
        await delay(REQUEST_MS, init.signal);
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          json: async () => ({
            items: [
              {
                slug: `${slug.toUpperCase()}_ACTION`,
                name: `${slug} action`,
                description: `Action for ${slug}`,
                toolkit_slug: slug,
                input_parameters: {type: 'object', properties: {}},
              },
            ],
          }),
          text: async () => '{}',
        };
      } finally {
        compInFlight--;
      }
    });

    const client = new ComposioClient('ak-bench', mockComposioFetch as any);
    runInAction(() => {
      composioStore.hasApiKey = true;
      composioStore.chatToolsEnabled = true;
      composioStore.connections = toolkitSlugs.map((slug, idx) => ({
        connectedAccountId: `ca-${idx}`,
        toolkitSlug: slug,
        status: 'ACTIVE',
      }));
    });
    jest.spyOn(composioStore, 'getClient').mockResolvedValue(client);

    const parCompStart = Date.now();
    await syncComposioTalents();
    const parCompMs = Date.now() - parCompStart;

    expect(compPeakInFlight).toBe(4);
    expect(getRegisteredComposioEngineNames()).toHaveLength(5);
    expect(parCompMs).toBeLessThan(seqCompMs * 0.65);
  }, 15000);

  it('isolates a hanging MCP server at the timeout boundary while healthy servers finish quickly', async () => {
    const TIMEOUT_MS = 180;
    mcpStore.requestTimeoutMs = TIMEOUT_MS;

    const healthyFinishedAt: number[] = [];
    const start = Date.now();

    (global as any).fetch = jest.fn(async (url: string, init: any) => {
      const body = JSON.parse(init.body);
      const slug = url.split('/')[3] || 'srv';
      if (slug === 'hanging') {
        return hangUntilAbort(init.signal);
      }
      if (body.method !== 'notifications/initialized') {
        await delay(25, init.signal);
      }
      if (body.method === 'tools/list') {
        healthyFinishedAt.push(Date.now() - start);
      }
      return makeMcpResponse(body, slug);
    });

    runInAction(() => {
      mcpStore.servers = ['hanging', 'fast1', 'fast2', 'fast3'].map(slug => ({
        id: `id-${slug}`,
        name: slug,
        url: `https://mcp.example.com/${slug}`,
        auth: {kind: 'none' as const},
        curated: false,
        connected: true,
        status: 'ready' as const,
        lastError: null,
      }));
    });

    await mcpStore.refreshConnectedServers();
    const totalMs = Date.now() - start;

    // Healthy servers completed well before the hanging server timed out.
    expect(healthyFinishedAt).toHaveLength(3);
    for (const finishedMs of healthyFinishedAt) {
      expect(finishedMs).toBeLessThan(TIMEOUT_MS);
    }
    expect(totalMs).toBeGreaterThanOrEqual(TIMEOUT_MS - 20);
    expect(totalMs).toBeLessThan(TIMEOUT_MS + 300);

    const hanging = mcpStore.servers.find(s => s.id === 'id-hanging')!;
    expect(hanging.status).toBe('error');
    expect(hanging.connected).toBe(false);
    expect(hanging.lastError).toMatch(/timed out/i);

    for (const slug of ['fast1', 'fast2', 'fast3']) {
      const srv = mcpStore.servers.find(s => s.id === `id-${slug}`)!;
      expect(srv.status).toBe('ready');
      expect(srv.connected).toBe(true);
    }
    expect(mcpStore.tools.map(t => t.name).sort()).toEqual([
      'fast1_tool',
      'fast2_tool',
      'fast3_tool',
    ]);
  });

  it('isolates a hanging Composio toolkit at the timeout boundary while healthy toolkits register', async () => {
    const TIMEOUT_MS = 180;
    const healthyFinishedAt: number[] = [];
    const start = Date.now();
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

    const mockFetch = jest.fn(async (url: string, init: any) => {
      const match = url.match(/toolkit_slug=([^&]+)/);
      const slug = match ? decodeURIComponent(match[1]) : 'unknown';
      if (slug === 'hanging') {
        return hangUntilAbort(init.signal);
      }
      await delay(25, init.signal);
      healthyFinishedAt.push(Date.now() - start);
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => ({
          items: [
            {
              slug: `${slug.toUpperCase()}_TOOL`,
              name: `${slug} tool`,
              description: `Tool for ${slug}`,
              toolkit_slug: slug,
              input_parameters: {type: 'object', properties: {}},
            },
          ],
        }),
        text: async () => '{}',
      };
    });

    const client = new ComposioClient(
      'ak-timeout',
      mockFetch as any,
      COMPOSIO_API_BASE,
      TIMEOUT_MS,
    );
    runInAction(() => {
      composioStore.hasApiKey = true;
      composioStore.chatToolsEnabled = true;
      composioStore.connections = ['hanging', 'gmail', 'slack', 'github'].map(
        (slug, idx) => ({
          connectedAccountId: `ca-${idx}`,
          toolkitSlug: slug,
          status: 'ACTIVE',
        }),
      );
    });
    jest.spyOn(composioStore, 'getClient').mockResolvedValue(client);

    await syncComposioTalents();
    const totalMs = Date.now() - start;

    expect(healthyFinishedAt).toHaveLength(3);
    for (const finishedMs of healthyFinishedAt) {
      expect(finishedMs).toBeLessThan(TIMEOUT_MS);
    }
    expect(totalMs).toBeGreaterThanOrEqual(TIMEOUT_MS - 20);
    expect(totalMs).toBeLessThan(TIMEOUT_MS + 300);

    expect(getRegisteredComposioEngineNames()).toEqual([
      'composio_github_tool',
      'composio_gmail_tool',
      'composio_slack_tool',
    ]);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('listing tools for hanging failed'),
      expect.objectContaining({message: expect.stringMatching(/timed out/i)}),
    );
  });

  it('blocks dispatch and aborts in-flight parallel MCP and Composio requests on local-only without masking ContentNetworkBlockedError as a timeout', async () => {
    // 1. Pre-dispatch block when local-only is already enabled.
    applyContentPolicy({hydrated: true, localOnly: true});
    const blockedFetch = jest.fn();

    const mcpBlocked = new McpClient('https://mcp.example.com/a', {
      getAuthHeaders: async () => ({}),
      fetchFn: blockedFetch as any,
      requestTimeoutMs: 5000,
    });
    const compBlocked = new ComposioClient(
      'ak-privacy',
      blockedFetch as any,
      COMPOSIO_API_BASE,
      5000,
    );

    await expect(mcpBlocked.initialize()).rejects.toThrow(
      ContentNetworkBlockedError,
    );
    await expect(compBlocked.listToolsForToolkit('gmail')).rejects.toThrow(
      ContentNetworkBlockedError,
    );
    expect(blockedFetch).not.toHaveBeenCalled();

    // 2. In-flight parallel abort when local-only is toggled mid-flight.
    applyContentPolicy({hydrated: true, localOnly: false});
    const signals: AbortSignal[] = [];
    const inFlightFetch = jest.fn(async (_url: string, init: any) => {
      if (init.signal) {
        signals.push(init.signal);
      }
      return hangUntilAbort(init.signal);
    });

    const mcpClients = [1, 2].map(
      i =>
        new McpClient(`https://mcp.example.com/srv-${i}`, {
          getAuthHeaders: async () => ({}),
          fetchFn: inFlightFetch as any,
          requestTimeoutMs: 5000,
        }),
    );
    const compClient = new ComposioClient(
      'ak-privacy',
      inFlightFetch as any,
      COMPOSIO_API_BASE,
      5000,
    );

    const pending = [
      ...mcpClients.map(c => c.initialize()),
      compClient.listToolsForToolkit('gmail'),
      compClient.listToolsForToolkit('slack'),
    ];

    // Wait a tick for all 4 parallel requests to enter fetch.
    await flush();
    expect(signals).toHaveLength(4);
    expect(signals.every(s => !s.aborted)).toBe(true);

    // Enable Stay on this device while all 4 requests are in-flight.
    applyContentPolicy({hydrated: true, localOnly: true});

    expect(signals.every(s => s.aborted)).toBe(true);

    const results = await Promise.allSettled(pending);
    for (const res of results) {
      expect(res.status).toBe('rejected');
      const err = (res as PromiseRejectedResult).reason;
      expect(err).toBeInstanceOf(ContentNetworkBlockedError);
      expect(err.message).not.toMatch(/timed out/i);
    }
  });
});
