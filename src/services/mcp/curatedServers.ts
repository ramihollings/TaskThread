/**
 * Curated official remote MCP servers.
 *
 * Every URL below was verified against the vendor's own documentation
 * on 2026-11-08 — do not add a URL from memory; check the vendor docs
 * first (see README.md). These are offered as one-tap adds in
 * Settings; the user still taps Connect explicitly, and each server's
 * own auth (OAuth sign-in or a personal token) applies.
 *
 * Community servers are NOT listed here: a user-added server gets a
 * plain-language warning in Settings that it is untested and should
 * only be used with accounts/data they can afford to expose.
 */

import type {McpAuthKind} from './types';

export interface CuratedMcpServer {
  name: string;
  url: string;
  description: string;
  auth: McpAuthKind;
  /** Hint shown next to the add button (e.g. what credential it needs). */
  authHint: string;
}

export const CURATED_MCP_SERVERS: readonly CuratedMcpServer[] = [
  {
    name: 'GitHub',
    url: 'https://api.githubcopilot.com/mcp/',
    description:
      'Repos, issues, pull requests, Actions and code search — hosted by GitHub.',
    auth: 'oauth',
    authHint:
      'Sign in with GitHub (OAuth), or paste a personal access token as Bearer.',
  },
  {
    name: 'Notion',
    url: 'https://mcp.notion.com/mcp',
    description:
      'Search, read, create and update Notion pages and databases — hosted by Notion.',
    auth: 'oauth',
    authHint: 'Sign in with Notion (OAuth).',
  },
  {
    name: 'Cloudflare API',
    url: 'https://mcp.cloudflare.com/mcp',
    description:
      'The full Cloudflare API (DNS, Workers, R2, Zero Trust…) plus docs — hosted by Cloudflare.',
    auth: 'oauth',
    authHint:
      'Sign in with Cloudflare (OAuth), or paste an API token as Bearer.',
  },
  {
    name: 'Cloudflare Docs',
    url: 'https://docs.mcp.cloudflare.com/mcp',
    description:
      'Search Cloudflare developer documentation — hosted by Cloudflare, no sign-in needed.',
    auth: 'none',
    authHint: 'No sign-in needed.',
  },
];

/** True when a URL is one of the curated official servers. */
export function isCuratedMcpUrl(url: string): boolean {
  const normalized = url.trim().replace(/\/$/, '');
  return CURATED_MCP_SERVERS.some(s => s.url.replace(/\/$/, '') === normalized);
}
