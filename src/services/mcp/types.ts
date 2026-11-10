/**
 * MCP (Model Context Protocol) — shared types.
 *
 * Remote MCP servers only (Streamable HTTP). No stdio servers: Task Thread
 * cannot spawn local processes on a phone, and a remote URL is the whole
 * point of the add-on — the 1,000+ server ecosystem behind one URL each.
 *
 * Auth kinds:
 * - `none` — no credential (e.g. Cloudflare Docs).
 * - `bearer` — `Authorization: Bearer <token>` (GitHub PAT, Cloudflare
 *   API token, …). The token lives only in the device Keychain.
 * - `api-key` — the token in a named header (default `X-Api-Key`).
 * - `oauth` — MCP Auth (RFC 9728 protected-resource discovery +
 *   OAuth 2.0 authorization-code + PKCE via react-native-app-auth).
 *   Tokens live only in the device Keychain.
 */

export type McpAuthKind = 'none' | 'bearer' | 'api-key' | 'oauth';

/** Non-secret auth configuration for one server (persisted). */
export interface McpServerAuthConfig {
  kind: McpAuthKind;
  /** Header name for `api-key` auth. Defaults to `X-Api-Key`. */
  headerName?: string;
}

/** One user-added MCP server. Persisted (non-secret fields only). */
export interface McpServerConfig {
  /** Stable id (`mcp_<random>`), never the URL — URLs are editable. */
  id: string;
  /** Human label shown in Settings and in tool descriptions. */
  name: string;
  /** Remote Streamable HTTP endpoint. HTTPS only. */
  url: string;
  auth: McpServerAuthConfig;
  /** True when the server came from the curated official list. */
  curated: boolean;
  /**
   * True only after the user explicitly tapped Connect for this server.
   * Adding a server NEVER connects to it — see McpStore.addServer.
   */
  connected: boolean;
  status: 'idle' | 'connecting' | 'ready' | 'error' | 'needs-auth';
  lastError: string | null;
  /**
   * OAuth discovery result for this server (non-secret: endpoints +
   * client id). Saved after the first successful sign-in so later
   * token refreshes don't need to re-discover.
   */
  oauthMeta?: {
    authorizationEndpoint: string;
    tokenEndpoint: string;
    registrationEndpoint?: string;
    clientId?: string;
  };
}

/** A single tool listed by a remote MCP server. */
export interface McpToolInfo {
  serverId: string;
  serverName: string;
  name: string;
  description: string;
  /** JSON Schema for the tool's arguments (OpenAI-style). */
  inputSchema: Record<string, any>;
}

/** Secrets for one server. Keychain only — never persisted in AsyncStorage. */
export interface McpServerSecrets {
  /** Bearer token / API key (kinds `bearer` / `api-key`). */
  credential?: string;
  /** OAuth tokens (kind `oauth`). */
  oauth?: {
    accessToken: string;
    refreshToken?: string;
    /** Unix ms when the access token expires. */
    expiresAt: number;
    clientId?: string;
  };
}
