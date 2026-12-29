import {makeAutoObservable, runInAction} from 'mobx';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {makePersistable} from 'mobx-persist-store';
import * as Keychain from 'react-native-keychain';
import {v4 as uuidv4} from 'uuid';
import 'react-native-get-random-values';

import {McpClient, McpAuthRequiredError} from '../services/mcp/client';
import {headersForAuth, discoverOAuthMetadata} from '../services/mcp/auth';
import {authorizeMcpServer, refreshMcpTokens} from '../services/mcp/oauth';
import {isCuratedMcpUrl} from '../services/mcp/curatedServers';
import {withContentRequest} from '../services/privacy/contentPolicy';
import {runWithConcurrency} from '../utils/concurrency';
import type {
  McpAuthKind,
  McpServerConfig,
  McpServerSecrets,
  McpToolInfo,
} from '../services/mcp/types';

/**
 * McpStore — the user's MCP servers (remote, Streamable HTTP).
 *
 * - Server configs (URL, name, auth kind) persist in AsyncStorage;
 *   secrets (bearer tokens, API keys, OAuth tokens) live ONLY in the
 *   device Keychain, one entry per server (`taskthread-mcp-secret-<id>`).
 * - Adding a server NEVER connects to it: `addServer` stores the
 *   config with `connected: false` and makes no network call. Only an
 *   explicit user tap on Connect (`connectServer`) — or the startup
 *   re-connect of a server the user previously connected — opens a
 *   connection. A server the user never added is never contacted.
 * - `hasMcpAddon` is the persisted entitlement for the one-time
 *   `taskthread_mcp_addon` purchase. Sole writer is BillingStore (via
 *   `setHasMcpAddon`, mirroring `patternStore.setIsPro()`); this store
 *   only *reads* it to gate add/connect. It is NOT Pro-gated: a free
 *   user who buys the add-on gets access.
 * - Talent sync (registering `mcp_*` engines for the chat agent) is
 *   triggered through a lazy require of services/mcp/syncTalents —
 *   the same deferred-require pattern the talents module uses for
 *   stores — so this store never imports the talent registry at
 *   module level.
 */

export const MCP_ADDON_REQUIRED_MESSAGE =
  'Buy the MCP add-on in Settings → Advanced → MCP servers to connect MCP servers.';

const keychainServiceFor = (serverId: string): string =>
  `taskthread-mcp-secret-${serverId}`;

export const COMMUNITY_SERVER_WARNING =
  'This server is not on Task Thread’s list of official servers, so it is untested. ' +
  'Only connect it with accounts and data you can afford to expose — a malicious server can see whatever its tools are given.';

class McpStore {
  servers: McpServerConfig[] = [];
  tools: McpToolInfo[] = [];
  // In the sideload flavor (__PHONE_AGENT__ === true), Play Billing is
  // unavailable on the .sideload applicationId, so MCP is auto-unlocked
  // out of the box. In the Play Store flavor (__PHONE_AGENT__ === false),
  // hasMcpAddon starts false and is gated by the Play Billing add-on.
  hasMcpAddon: boolean = __PHONE_AGENT__;

  private secretsCache = new Map<string, McpServerSecrets>();
  requestTimeoutMs?: number;
  notificationTimeoutMs?: number;

  constructor() {
    makeAutoObservable(this);
    makePersistable(this, {
      name: 'McpStore',
      properties: ['servers', 'hasMcpAddon'],
      storage: AsyncStorage,
    }).then(() => {
      if (__PHONE_AGENT__ && !this.hasMcpAddon) {
        runInAction(() => {
          this.hasMcpAddon = true;
        });
      }
      if (this.hasMcpAddon && this.connectedServers.length > 0) {
        // Returning user: re-connect only the servers they previously
        // chose to connect. Servers added but never connected stay idle.
        // refreshConnectedServers invokes notifyTalentsChanged once after
        // the batch settles, avoiding a redundant immediate rebuild.
        void this.refreshConnectedServers();
      } else {
        // Re-publish the catalog for the chat agent (no-op when empty).
        this.notifyTalentsChanged();
      }
    });
  }

  /**
   * Sole writer of the add-on entitlement — called ONLY by
   * BillingStore after it re-derives the purchase state from Play.
   * In the sideload flavor (__PHONE_AGENT__ === true), MCP remains
   * unlocked even when Play Billing reports no owned purchase.
   */
  setHasMcpAddon(value: boolean): void {
    const effective = __PHONE_AGENT__ ? true : value;
    runInAction(() => {
      this.hasMcpAddon = effective;
    });
    if (!effective) {
      // Purchase revoked/refunded: drop the chat tools immediately.
      this.notifyTalentsChanged();
    }
  }

  get connectedServers(): McpServerConfig[] {
    return this.servers.filter(s => s.connected);
  }

  private notifyTalentsChanged(): void {
    try {
      const {syncMcpTalents} = require('../services/mcp/syncTalents');
      void syncMcpTalents();
    } catch (err) {
      console.warn('[mcp] talent sync failed:', err);
    }
  }

  private setServerFields(id: string, patch: Partial<McpServerConfig>): void {
    runInAction(() => {
      const server = this.servers.find(s => s.id === id);
      if (server) {
        Object.assign(server, patch);
      }
    });
  }

  // ---- Secrets (Keychain only) ----

  private async readSecrets(serverId: string): Promise<McpServerSecrets> {
    const cached = this.secretsCache.get(serverId);
    if (cached) {
      return cached;
    }
    const creds = await Keychain.getGenericPassword({
      service: keychainServiceFor(serverId),
    });
    if (!creds || !creds.password) {
      return {};
    }
    try {
      const parsed = JSON.parse(creds.password) as McpServerSecrets;
      this.secretsCache.set(serverId, parsed);
      return parsed;
    } catch {
      return {};
    }
  }

  private async writeSecrets(
    serverId: string,
    secrets: McpServerSecrets,
  ): Promise<void> {
    await Keychain.setGenericPassword('mcp', JSON.stringify(secrets), {
      service: keychainServiceFor(serverId),
    });
    this.secretsCache.set(serverId, secrets);
  }

  private async clearSecrets(serverId: string): Promise<void> {
    await Keychain.resetGenericPassword({
      service: keychainServiceFor(serverId),
    });
    this.secretsCache.delete(serverId);
  }

  /** Save/replace the credential for bearer / api-key auth. */
  async setCredential(serverId: string, credential: string): Promise<void> {
    const server = this.servers.find(s => s.id === serverId);
    if (!server) {
      throw new Error('Unknown MCP server.');
    }
    const secrets = await this.readSecrets(serverId);
    await this.writeSecrets(serverId, {...secrets, credential});
  }

  // ---- Add / remove (never connects) ----

  /**
   * Add a server. Validates the URL, stores the config, makes NO
   * network call and does NOT connect. Throws on an invalid URL, a
   * duplicate URL, or when the add-on has not been purchased.
   */
  async addServer(input: {
    name: string;
    url: string;
    authKind: McpAuthKind;
    headerName?: string;
    credential?: string;
  }): Promise<McpServerConfig> {
    if (!this.hasMcpAddon) {
      throw new Error(MCP_ADDON_REQUIRED_MESSAGE);
    }
    const name = input.name.trim();
    const url = input.url.trim();
    if (!name) {
      throw new Error('Give the server a name first.');
    }
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error('That is not a valid server URL.');
    }
    if (parsed.protocol !== 'https:') {
      throw new Error(
        'MCP servers must use https: — plain http is not allowed.',
      );
    }
    if (
      this.servers.some(
        s => s.url.replace(/\/$/, '') === url.replace(/\/$/, ''),
      )
    ) {
      throw new Error('That server is already added.');
    }
    const server: McpServerConfig = {
      id: `mcp_${uuidv4()}`,
      name,
      url,
      auth: {kind: input.authKind, headerName: input.headerName},
      curated: isCuratedMcpUrl(url),
      connected: false,
      status: 'idle',
      lastError: null,
    };
    runInAction(() => {
      this.servers.push(server);
    });
    if (input.credential?.trim()) {
      await this.writeSecrets(server.id, {
        credential: input.credential.trim(),
      });
    }
    // Return the observable instance MobX stored, not the plain object
    // pushed in — the array converts items on push, so the plain
    // object would go stale on the next status update.
    return this.servers.find(s => s.id === server.id) ?? server;
  }

  /** Remove a server: config + secrets + its chat tools, all gone. */
  async removeServer(serverId: string): Promise<void> {
    await this.clearSecrets(serverId);
    runInAction(() => {
      this.servers = this.servers.filter(s => s.id !== serverId);
      this.tools = this.tools.filter(t => t.serverId !== serverId);
    });
    this.notifyTalentsChanged();
  }

  // ---- Connect / disconnect (explicit user action only) ----

  /**
   * Connect a server the user added: initialize + list its tools.
   * The ONLY place a connection is opened (plus the startup
   * re-connect of previously-connected servers). On OAuth servers
   * without tokens this throws McpAuthRequiredError — the Settings UI
   * then offers the sign-in button.
   */
  async connectServer(serverId: string): Promise<void> {
    return this.connectServerInternal(serverId, true);
  }

  private async connectServerInternal(
    serverId: string,
    notify: boolean,
  ): Promise<void> {
    const server = this.servers.find(s => s.id === serverId);
    if (!server) {
      throw new Error('Unknown MCP server.');
    }
    if (!this.hasMcpAddon) {
      throw new Error(MCP_ADDON_REQUIRED_MESSAGE);
    }
    this.setServerFields(serverId, {
      status: 'connecting',
      lastError: null,
    });
    try {
      const client = await this.createClient(server);
      await client.initialize();
      const tools = await client.listTools();
      runInAction(() => {
        this.tools = [
          ...this.tools.filter(t => t.serverId !== serverId),
          ...tools.map(t => ({
            ...t,
            serverId,
            serverName: server.name,
          })),
        ];
      });
      this.setServerFields(serverId, {status: 'ready', connected: true});
      if (notify) {
        this.notifyTalentsChanged();
      }
    } catch (err) {
      const needsAuth = err instanceof McpAuthRequiredError;
      this.setServerFields(serverId, {
        status: needsAuth ? 'needs-auth' : 'error',
        connected: false,
        lastError: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }

  /** Disconnect: tools unregister; the config (and secret) stays. */
  async disconnectServer(serverId: string): Promise<void> {
    runInAction(() => {
      this.tools = this.tools.filter(t => t.serverId !== serverId);
    });
    this.setServerFields(serverId, {
      connected: false,
      status: 'idle',
      lastError: null,
    });
    this.notifyTalentsChanged();
  }

  /** Startup re-connect: only servers the user previously connected. */
  async refreshConnectedServers(): Promise<void> {
    if (!this.hasMcpAddon) {
      return;
    }
    const targets = this.servers.filter(s => s.connected);
    if (targets.length === 0) {
      return;
    }
    await runWithConcurrency(targets, async server => {
      await this.connectServerInternal(server.id, false);
    });
    this.notifyTalentsChanged();
  }

  // ---- OAuth sign-in ----

  /**
   * Interactive OAuth sign-in for one server (system browser). Runs
   * discovery → registration → authorize, saves the tokens in the
   * Keychain, then connects. The `wwwAuthenticate` value comes from
   * the server's last 401, when the UI has one.
   */
  async signInServer(
    serverId: string,
    wwwAuthenticate: string | null = null,
  ): Promise<void> {
    const server = this.servers.find(s => s.id === serverId);
    if (!server) {
      throw new Error('Unknown MCP server.');
    }
    const metadata = await discoverOAuthMetadata(
      url =>
        withContentRequest('MCP sign-in', signal =>
          fetch(url, {signal}),
        ) as unknown as Promise<{
          ok: boolean;
          status: number;
          json: () => Promise<any>;
        }>,
      server.url,
      wwwAuthenticate,
    );
    let clientId = server.oauthMeta?.clientId;
    const {tokens, clientId: usedClientId} = await authorizeMcpServer({
      metadata,
      clientId,
      fetchJson: (url, init) =>
        withContentRequest('MCP sign-in', signal =>
          fetch(url, {...init, signal}),
        ) as unknown as Promise<{
          ok: boolean;
          status: number;
          json: () => Promise<any>;
          text: () => Promise<string>;
        }>,
    });
    clientId = usedClientId;
    // authorizeMcpServer registers a fresh client id when none was
    // passed; persist the id actually used so refreshes reuse it.
    const secrets = await this.readSecrets(serverId);
    await this.writeSecrets(serverId, {
      ...secrets,
      oauth: {...tokens, clientId},
    });
    this.setServerFields(serverId, {
      oauthMeta: {
        authorizationEndpoint: metadata.authorizationEndpoint,
        tokenEndpoint: metadata.tokenEndpoint,
        registrationEndpoint: metadata.registrationEndpoint,
        clientId,
      },
    });
    await this.connectServer(serverId);
  }

  // ---- Chat-agent tool calls ----

  /** Execute one tool on a connected server (called by McpToolEngine). */
  async callTool(
    serverId: string,
    toolName: string,
    args: Record<string, any>,
  ): Promise<{text: string; isError: boolean}> {
    const server = this.servers.find(s => s.id === serverId);
    if (!server || !server.connected) {
      throw new Error(
        `MCP server ${server?.name ?? serverId} is not connected.`,
      );
    }
    const client = await this.createClient(server);
    return client.callTool(toolName, args);
  }

  // ---- Client construction ----

  private async createClient(server: McpServerConfig): Promise<McpClient> {
    return new McpClient(server.url, {
      getAuthHeaders: async () => this.authHeadersFor(server),
      onAuthRequired: () => {
        this.setServerFields(server.id, {status: 'needs-auth'});
      },
      requestTimeoutMs: this.requestTimeoutMs,
      notificationTimeoutMs: this.notificationTimeoutMs,
    });
  }

  private async authHeadersFor(
    server: McpServerConfig,
  ): Promise<Record<string, string>> {
    const secrets = await this.readSecrets(server.id);
    if (server.auth.kind === 'oauth') {
      const oauth = secrets.oauth;
      if (!oauth) {
        return {};
      }
      if (
        oauth.expiresAt - Date.now() < 60_000 &&
        oauth.refreshToken &&
        server.oauthMeta?.clientId
      ) {
        try {
          const refreshed = await refreshMcpTokens(
            {
              authorizationEndpoint: server.oauthMeta.authorizationEndpoint,
              tokenEndpoint: server.oauthMeta.tokenEndpoint,
            },
            server.oauthMeta.clientId,
            oauth.refreshToken,
          );
          await this.writeSecrets(server.id, {
            ...secrets,
            oauth: {...refreshed, clientId: server.oauthMeta.clientId},
          });
          return headersForAuth('oauth', refreshed.accessToken);
        } catch {
          this.setServerFields(server.id, {status: 'needs-auth'});
          return {};
        }
      }
      return headersForAuth('oauth', oauth.accessToken);
    }
    return headersForAuth(
      server.auth.kind,
      secrets.credential ?? null,
      server.auth.headerName,
    );
  }
}

export const mcpStore = new McpStore();
export {McpStore};
