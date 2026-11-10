/**
 * MCP auth: credential headers + MCP Auth (OAuth) discovery.
 *
 * Pure functions (no network, no Keychain) so they are unit-testable.
 * The store owns the secrets; this module only decides *what* to send
 * and *where* to discover the OAuth endpoints (RFC 9728 protected-
 * resource metadata + RFC 8414 authorization-server metadata).
 */

import type {McpAuthKind} from './types';

export const DEFAULT_API_KEY_HEADER = 'X-Api-Key';

/**
 * Headers for one request, given the server's auth kind and the secret
 * the store resolved (bearer token / API key / fresh OAuth access
 * token). `none` sends nothing. OAuth tokens travel as Bearer too —
 * the store resolves them before calling this.
 */
export function headersForAuth(
  kind: McpAuthKind,
  secret: string | null,
  headerName?: string,
): Record<string, string> {
  if (!secret) {
    return {};
  }
  if (kind === 'bearer' || kind === 'oauth') {
    return {Authorization: `Bearer ${secret}`};
  }
  if (kind === 'api-key') {
    return {[headerName?.trim() || DEFAULT_API_KEY_HEADER]: secret};
  }
  return {};
}

/** Parse an RFC 9728 `resource_metadata` value out of a WWW-Authenticate header. */
export function parseWwwAuthenticate(header: string | null): {
  resourceMetadataUrl: string | null;
  realm: string | null;
} {
  if (!header) {
    return {resourceMetadataUrl: null, realm: null};
  }
  const metadata = header.match(/resource_metadata\s*=\s*"([^"]+)"/i);
  const realm = header.match(/realm\s*=\s*"([^"]+)"/i);
  return {
    resourceMetadataUrl: metadata?.[1] ?? null,
    realm: realm?.[1] ?? null,
  };
}

/**
 * Well-known protected-resource metadata URL for a server URL.
 * `https://mcp.notion.com/mcp` →
 * `https://mcp.notion.com/.well-known/oauth-protected-resource/mcp`
 * (the path is inserted after the origin, per RFC 9728).
 */
export function protectedResourceMetadataUrl(serverUrl: string): string {
  const parsed = new URL(serverUrl);
  const path = parsed.pathname.replace(/\/$/, '');
  return `${parsed.origin}/.well-known/oauth-protected-resource${path}`;
}

/** RFC 8414 authorization-server metadata URL for an issuer origin. */
export function authorizationServerMetadataUrl(issuer: string): string {
  const parsed = new URL(issuer);
  const base = `${parsed.origin}${parsed.pathname.replace(/\/$/, '')}`;
  return `${base}/.well-known/oauth-authorization-server`;
}

export interface McpOAuthMetadata {
  authorizationEndpoint: string;
  tokenEndpoint: string;
  registrationEndpoint?: string;
  issuer?: string;
}

type JsonFetch = (
  url: string,
) => Promise<{ok: boolean; status: number; json: () => Promise<any>}>;

/**
 * Two-step MCP Auth discovery: protected-resource metadata on the MCP
 * server → authorization-server metadata on the issuer. Throws a
 * plain Error with a user-readable message when discovery fails, so
 * the Settings UI can show it instead of a stack trace.
 */
export async function discoverOAuthMetadata(
  fetchJson: JsonFetch,
  serverUrl: string,
  wwwAuthenticate: string | null,
): Promise<McpOAuthMetadata> {
  const {resourceMetadataUrl} = parseWwwAuthenticate(wwwAuthenticate);
  const prmUrl = resourceMetadataUrl ?? protectedResourceMetadataUrl(serverUrl);
  const prm = await fetchJsonOrThrow(
    fetchJson,
    prmUrl,
    'Could not read the server’s OAuth setup (protected-resource metadata).',
  );
  const issuers: string[] = Array.isArray(prm.authorization_servers)
    ? prm.authorization_servers
    : [];
  if (issuers.length === 0) {
    throw new Error(
      'This MCP server needs sign-in, but it did not say which sign-in server to use.',
    );
  }
  const issuer = issuers[0];
  const asMeta = await fetchJsonOrThrow(
    fetchJson,
    authorizationServerMetadataUrl(issuer),
    'Could not read the sign-in server’s setup (authorization-server metadata).',
  );
  if (
    typeof asMeta.authorization_endpoint !== 'string' ||
    typeof asMeta.token_endpoint !== 'string'
  ) {
    throw new Error(
      'The sign-in server did not publish the endpoints Task Thread needs.',
    );
  }
  return {
    authorizationEndpoint: asMeta.authorization_endpoint,
    tokenEndpoint: asMeta.token_endpoint,
    registrationEndpoint:
      typeof asMeta.registration_endpoint === 'string'
        ? asMeta.registration_endpoint
        : undefined,
    issuer,
  };
}

async function fetchJsonOrThrow(
  fetchJson: JsonFetch,
  url: string,
  message: string,
): Promise<any> {
  let response: Awaited<ReturnType<JsonFetch>>;
  try {
    response = await fetchJson(url);
  } catch {
    throw new Error(message);
  }
  if (!response.ok) {
    throw new Error(message);
  }
  try {
    return await response.json();
  } catch {
    throw new Error(message);
  }
}
