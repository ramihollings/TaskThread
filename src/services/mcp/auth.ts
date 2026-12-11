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

const IPV4_REGEX = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function parseIpv4Octets(
  host: string,
): [number, number, number, number] | null {
  const match = IPV4_REGEX.exec(host);
  if (!match) {
    return null;
  }
  const octets = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    Number(match[4]),
  ] as [number, number, number, number];
  if (octets.some(n => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null;
  }
  return octets;
}

function isPrivateOrReservedIpv4(
  octets: [number, number, number, number],
): boolean {
  const [a, b] = octets;
  if (a === 0) {
    return true; // 0.0.0.0/8 unspecified
  }
  if (a === 10) {
    return true; // 10.0.0.0/8 RFC 1918
  }
  if (a === 100 && b >= 64 && b <= 127) {
    return true; // 100.64.0.0/10 shared/CGNAT
  }
  if (a === 127) {
    return true; // 127.0.0.0/8 loopback
  }
  if (a === 169 && b === 254) {
    return true; // 169.254.0.0/16 link-local
  }
  if (a === 172 && b >= 16 && b <= 31) {
    return true; // 172.16.0.0/12 RFC 1918
  }
  if (a === 192 && b === 168) {
    return true; // 192.168.0.0/16 RFC 1918
  }
  if (a >= 224) {
    return true; // multicast / reserved / broadcast
  }
  return false;
}

function parseIpv6Hextets(raw: string): number[] | null {
  if (raw.includes('%')) {
    return null; // Reject zone IDs
  }
  let input = raw;
  let ipv4Tail: [number, number, number, number] | null = null;
  const lastColon = input.lastIndexOf(':');
  if (lastColon !== -1 && input.slice(lastColon + 1).includes('.')) {
    ipv4Tail = parseIpv4Octets(input.slice(lastColon + 1));
    if (!ipv4Tail) {
      return null;
    }
    const hi = (ipv4Tail[0] * 256 + ipv4Tail[1]).toString(16);
    const lo = (ipv4Tail[2] * 256 + ipv4Tail[3]).toString(16);
    input = `${input.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const halves = input.split('::');
  if (halves.length > 2) {
    return null;
  }
  const parsePart = (part: string): number[] | null => {
    if (!part) {
      return [];
    }
    const groups = part.split(':');
    const values: number[] = [];
    for (const g of groups) {
      if (!/^[0-9a-f]{1,4}$/i.test(g)) {
        return null;
      }
      values.push(parseInt(g, 16));
    }
    return values;
  };

  if (halves.length === 1) {
    const groups = parsePart(halves[0]);
    return groups && groups.length === 8 ? groups : null;
  }

  const left = parsePart(halves[0]);
  const right = parsePart(halves[1]);
  if (!left || !right) {
    return null;
  }
  const missing = 8 - left.length - right.length;
  if (missing < 1) {
    return null;
  }
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

function isPrivateOrReservedIpv6(host: string): boolean {
  const hextets = parseIpv6Hextets(host);
  if (!hextets) {
    return true; // Fail closed on malformed IPv6 literal
  }
  const allZero = hextets.every(h => h === 0);
  if (allZero) {
    return true; // :: unspecified
  }
  const firstSevenZero =
    hextets[0] === 0 &&
    hextets[1] === 0 &&
    hextets[2] === 0 &&
    hextets[3] === 0 &&
    hextets[4] === 0 &&
    hextets[5] === 0 &&
    hextets[6] === 0;
  if (firstSevenZero && hextets[7] === 1) {
    return true; // ::1 loopback
  }
  if (hextets[0] >= 0xfc00 && hextets[0] <= 0xfdff) {
    return true; // fc00::/7 ULA
  }
  if (hextets[0] >= 0xfe80 && hextets[0] <= 0xfebf) {
    return true; // fe80::/10 link-local
  }
  if (hextets[0] >= 0xfec0 && hextets[0] <= 0xfeff) {
    return true; // fec0::/10 site-local (deprecated)
  }
  if (hextets[0] >= 0xff00) {
    return true; // ff00::/8 multicast
  }
  // IPv4-mapped IPv6 (::ffff:0:0/96)
  const isIpv4Mapped =
    hextets[0] === 0 &&
    hextets[1] === 0 &&
    hextets[2] === 0 &&
    hextets[3] === 0 &&
    hextets[4] === 0 &&
    hextets[5] === 0xffff;
  // IPv4-translated IPv6 (::ffff:0:0:0/96)
  const isIpv4Translated =
    hextets[0] === 0 &&
    hextets[1] === 0 &&
    hextets[2] === 0 &&
    hextets[3] === 0 &&
    hextets[4] === 0xffff &&
    hextets[5] === 0;
  // IPv4-compatible IPv6 (::/96, deprecated)
  const isIpv4Compatible =
    hextets[0] === 0 &&
    hextets[1] === 0 &&
    hextets[2] === 0 &&
    hextets[3] === 0 &&
    hextets[4] === 0 &&
    hextets[5] === 0;
  if (isIpv4Mapped || isIpv4Translated || isIpv4Compatible) {
    const embedded: [number, number, number, number] = [
      Math.floor(hextets[6] / 256),
      hextets[6] % 256,
      Math.floor(hextets[7] / 256),
      hextets[7] % 256,
    ];
    if (isPrivateOrReservedIpv4(embedded)) {
      return true;
    }
  }
  return false;
}

/**
 * Validate an MCP OAuth URL (discovery, issuer, registration, authorization,
 * or token endpoint). Requires a public `https:` URL without embedded
 * credentials or local/private/link-local hosts.
 */
export function assertSafeOAuthUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('OAuth endpoint URL is not a valid URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(
      'OAuth endpoint URL must use https: — non-HTTPS URLs are not allowed.',
    );
  }
  if (parsed.username || parsed.password) {
    throw new Error('OAuth endpoint URL must not contain credentials.');
  }
  const rawHost = parsed.hostname.toLowerCase();
  if (!rawHost) {
    throw new Error('OAuth endpoint URL must include a valid hostname.');
  }
  if (rawHost.startsWith('[') && rawHost.endsWith(']')) {
    const ipv6 = rawHost.slice(1, -1);
    if (isPrivateOrReservedIpv6(ipv6)) {
      throw new Error(
        'OAuth endpoint URL must point to a public address, not a local or private network.',
      );
    }
    return parsed;
  }
  if (rawHost.includes(':')) {
    if (isPrivateOrReservedIpv6(rawHost)) {
      throw new Error(
        'OAuth endpoint URL must point to a public address, not a local or private network.',
      );
    }
    return parsed;
  }

  const normalizedHost = rawHost.replace(/\.+$/, '');
  if (
    !normalizedHost ||
    normalizedHost === 'localhost' ||
    normalizedHost.endsWith('.localhost') ||
    normalizedHost === 'local' ||
    normalizedHost.endsWith('.local')
  ) {
    throw new Error(
      'OAuth endpoint URL must point to a public address, not a local or private network.',
    );
  }

  const ipv4 = parseIpv4Octets(normalizedHost);
  if (ipv4 && isPrivateOrReservedIpv4(ipv4)) {
    throw new Error(
      'OAuth endpoint URL must point to a public address, not a local or private network.',
    );
  }

  return parsed;
}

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
  const parsedServer = assertSafeOAuthUrl(serverUrl);
  const {resourceMetadataUrl} = parseWwwAuthenticate(wwwAuthenticate);
  let prmUrl: string;
  if (resourceMetadataUrl) {
    const parsedPrm = assertSafeOAuthUrl(resourceMetadataUrl);
    if (parsedPrm.origin !== parsedServer.origin) {
      throw new Error(
        'The server’s OAuth metadata URL does not match the server origin.',
      );
    }
    prmUrl = resourceMetadataUrl;
  } else {
    prmUrl = protectedResourceMetadataUrl(serverUrl);
    assertSafeOAuthUrl(prmUrl);
  }
  const prm = await fetchJsonOrThrow(
    fetchJson,
    prmUrl,
    'Could not read the server’s OAuth setup (protected-resource metadata).',
  );
  const issuers: unknown[] = Array.isArray(prm.authorization_servers)
    ? prm.authorization_servers
    : [];
  if (issuers.length === 0) {
    throw new Error(
      'This MCP server needs sign-in, but it did not say which sign-in server to use.',
    );
  }
  const issuer = issuers[0];
  if (typeof issuer !== 'string') {
    throw new Error(
      'The server’s OAuth setup named an invalid sign-in server.',
    );
  }
  assertSafeOAuthUrl(issuer);
  const asMetaUrl = authorizationServerMetadataUrl(issuer);
  assertSafeOAuthUrl(asMetaUrl);
  const asMeta = await fetchJsonOrThrow(
    fetchJson,
    asMetaUrl,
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
  assertSafeOAuthUrl(asMeta.authorization_endpoint);
  assertSafeOAuthUrl(asMeta.token_endpoint);
  const registrationEndpoint =
    typeof asMeta.registration_endpoint === 'string'
      ? asMeta.registration_endpoint
      : undefined;
  if (registrationEndpoint !== undefined) {
    assertSafeOAuthUrl(registrationEndpoint);
  }
  return {
    authorizationEndpoint: asMeta.authorization_endpoint,
    tokenEndpoint: asMeta.token_endpoint,
    registrationEndpoint,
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
  } catch (err) {
    if (err instanceof Error && err.name === 'ContentNetworkBlockedError') {
      throw err;
    }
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
