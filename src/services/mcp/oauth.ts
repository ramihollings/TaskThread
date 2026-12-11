/**
 * MCP Auth (OAuth 2.0) execution — sign-in against a remote MCP server.
 *
 * Flow (MCP spec § Authorization): discover the authorization server
 * (see auth.ts) → dynamic client registration (RFC 7591) when the
 * server publishes a `registration_endpoint` → authorization-code +
 * PKCE in the system browser via `react-native-app-auth` (the same
 * library the provider sign-in flows use) → tokens back to the store,
 * which keeps them in the Keychain.
 *
 * `react-native-app-auth` is lazy-required exactly like
 * src/api/providerConnect/oauth.ts: the package ships ESM, which
 * Jest's transformIgnorePatterns does not cover, so a module-scope
 * import would break every test that reaches this file transitively.
 * Tests inject a fake `appAuth` instead.
 *
 * Redirect: the app's existing custom-scheme callback
 * (`taskthread://oauth/callback`, also used by provider sign-in). The
 * MCP server's authorization server must accept it — dynamic
 * registration sends it as the registered `redirect_uris` value.
 * On-device return from the system browser is NOT verified here
 * (see README.md).
 */

import {assertSafeOAuthUrl, type McpOAuthMetadata} from './auth';

export const MCP_OAUTH_REDIRECT_URL = 'taskthread://oauth/callback';
export const MCP_OAUTH_CLIENT_NAME = 'Task Thread';

export interface McpOAuthTokens {
  accessToken: string;
  refreshToken?: string;
  /** Unix ms when the access token expires. */
  expiresAt: number;
}

interface AppAuthLike {
  authorize: (config: Record<string, any>) => Promise<{
    accessToken: string;
    refreshToken?: string;
    accessTokenExpirationDate?: string;
  }>;
  refresh: (
    config: Record<string, any>,
    params: {refreshToken: string},
  ) => Promise<{
    accessToken: string;
    refreshToken?: string;
    accessTokenExpirationDate?: string;
  }>;
}

function loadAppAuth(): AppAuthLike {
  return require('react-native-app-auth');
}

type JsonFetch = (
  url: string,
  init?: {method: string; headers: Record<string, string>; body?: string},
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<any>;
  text: () => Promise<string>;
}>;

/**
 * RFC 7591 dynamic client registration. Returns the issued client id.
 * Throws a user-readable Error when the server refuses registration
 * (some servers, e.g. GitHub's remote MCP server, do not support it —
 * their docs say the client must be pre-registered; in that case the
 * Settings UI surfaces this message and the user can still use a
 * personal access token with `bearer` auth instead).
 */
export async function registerOAuthClient(
  fetchJson: JsonFetch,
  registrationEndpoint: string,
): Promise<string> {
  assertSafeOAuthUrl(registrationEndpoint);
  const response = await fetchJson(registrationEndpoint, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      client_name: MCP_OAUTH_CLIENT_NAME,
      redirect_uris: [MCP_OAUTH_REDIRECT_URL],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }),
  });
  if (!response.ok) {
    throw new Error(
      'This MCP server does not let Task Thread register itself for sign-in. ' +
        'If it offers a personal access token, add the server again with Bearer auth instead.',
    );
  }
  const payload = await response.json().catch(() => ({}));
  if (typeof payload.client_id !== 'string' || !payload.client_id) {
    throw new Error(
      'The sign-in server registered Task Thread but sent back no client id.',
    );
  }
  return payload.client_id;
}

export interface AuthorizeMcpOptions {
  metadata: McpOAuthMetadata;
  /** Issued client id, or undefined when the server has no
   * registration endpoint (caller must supply a pre-registered id —
   * v1 does not support that; the error says so plainly). */
  clientId?: string;
  scopes?: string[];
  fetchJson: JsonFetch;
  appAuth?: AppAuthLike;
}

/**
 * Run the full interactive sign-in: register (when possible), then
 * open the system browser for the user to approve. Returns the tokens
 * plus the client id that was used (freshly registered, when the
 * server supports registration); the caller (McpStore) persists both
 * in the Keychain/config so later refreshes reuse the same client.
 */
export async function authorizeMcpServer(
  options: AuthorizeMcpOptions,
): Promise<{tokens: McpOAuthTokens; clientId: string}> {
  const {metadata, scopes, fetchJson} = options;
  assertSafeOAuthUrl(metadata.authorizationEndpoint);
  assertSafeOAuthUrl(metadata.tokenEndpoint);
  if (metadata.registrationEndpoint !== undefined) {
    assertSafeOAuthUrl(metadata.registrationEndpoint);
  }
  let {clientId} = options;
  if (!clientId) {
    if (!metadata.registrationEndpoint) {
      throw new Error(
        'This MCP server needs sign-in but does not let Task Thread register itself, ' +
          'and no pre-registered client id is configured. ' +
          'If it offers a personal access token, add the server again with Bearer auth instead.',
      );
    }
    clientId = await registerOAuthClient(
      fetchJson,
      metadata.registrationEndpoint,
    );
  }
  const auth = options.appAuth ?? loadAppAuth();
  const config = {
    serviceConfiguration: {
      authorizationEndpoint: metadata.authorizationEndpoint,
      tokenEndpoint: metadata.tokenEndpoint,
    },
    clientId,
    redirectUrl: MCP_OAUTH_REDIRECT_URL,
    scopes: scopes ?? [],
    usePKCE: true,
  };
  const result = await auth.authorize(config);
  return {tokens: toTokens(result), clientId};
}

/** Refresh an expired access token with a stored refresh token. */
export async function refreshMcpTokens(
  metadata: McpOAuthMetadata,
  clientId: string,
  refreshToken: string,
  appAuth?: AppAuthLike,
): Promise<McpOAuthTokens> {
  assertSafeOAuthUrl(metadata.authorizationEndpoint);
  assertSafeOAuthUrl(metadata.tokenEndpoint);
  if (metadata.registrationEndpoint !== undefined) {
    assertSafeOAuthUrl(metadata.registrationEndpoint);
  }
  const auth = appAuth ?? loadAppAuth();
  const result = await auth.refresh(
    {
      serviceConfiguration: {
        authorizationEndpoint: metadata.authorizationEndpoint,
        tokenEndpoint: metadata.tokenEndpoint,
      },
      clientId,
      redirectUrl: MCP_OAUTH_REDIRECT_URL,
      usePKCE: true,
    },
    {refreshToken},
  );
  return toTokens(result);
}

function toTokens(result: {
  accessToken: string;
  refreshToken?: string;
  accessTokenExpirationDate?: string;
}): McpOAuthTokens {
  if (!result.accessToken) {
    throw new Error('Sign-in finished but no access token came back.');
  }
  const expiresAt = result.accessTokenExpirationDate
    ? Date.parse(result.accessTokenExpirationDate)
    : Date.now() + 3600 * 1000;
  return {
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
    expiresAt: Number.isFinite(expiresAt)
      ? expiresAt
      : Date.now() + 3600 * 1000,
  };
}
