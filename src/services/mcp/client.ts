import {
  ContentNetworkBlockedError,
  isContentNetworkAllowed,
  withContentRequest,
} from '../privacy/contentPolicy';
/**
 * Minimal Streamable HTTP MCP client, hand-rolled for React Native.
 *
 * WHY NOT THE OFFICIAL SDK — verified against
 * `@modelcontextprotocol/sdk@1.32.2` (installed, then removed; see
 * README.md in this folder for the full evidence):
 *
 * 1. `StreamableHTTPClientTransport._handleSseStream` pipes
 *    `response.body` through `TextDecoderStream` and
 *    `EventSourceParserStream` and calls `.getReader()`.
 *    React Native's `fetch` is XHR-based: `response.body` is always
 *    `null`, so an SSE-mode server's reply never delivers — the
 *    transport silently returns on a null stream and the request hangs.
 * 2. The SDK's OAuth path (`client/auth.js`) requires
 *    `pkce-challenge`, which dynamically imports `node:crypto` — a
 *    Node-only module that cannot run in the Hermes runtime.
 * 3. The client entry point pulls `../server/zod-compat.js` and the
 *    package drags server-side dependencies (express, hono, cors).
 *
 * So this client speaks the same wire protocol — JSON-RPC 2.0 over
 * Streamable HTTP (MCP 2025-06-18) — with plain `fetch` and
 * `response.text()`, which React Native supports, plus a small manual
 * SSE parser for servers that answer with `text/event-stream`. No
 * streaming body, no `TransformStream`, no Node modules.
 *
 * Protocol subset (v1): `initialize` (+ `notifications/initialized`),
 * `tools/list`, `tools/call`, `resources/list` and `resources/read`. No sampling,
 * no roots, no elicitation — the chat agent never offers those.
 */

import type {McpToolInfo} from './types';

export const MCP_PROTOCOL_VERSION = '2025-06-18';
export const MCP_CLIENT_NAME = 'Task Thread';
export const MCP_CLIENT_VERSION = '1.0.0';

/** Default per-request timeout for MCP JSON-RPC calls (ms). */
export const DEFAULT_MCP_TIMEOUT_MS = 10_000;
/** Default timeout for fire-and-forget `notifications/initialized` calls (ms). */
export const DEFAULT_MCP_NOTIFICATION_TIMEOUT_MS = 3_000;

/** MCP session id header (spec name; servers also accept the legacy case). */
export const MCP_SESSION_ID_HEADER = 'Mcp-Session-Id';

export class McpError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'McpError';
    this.status = status;
  }
}

/**
 * The server answered 401 and the client has no (usable) credential.
 * Carries the raw `WWW-Authenticate` header so the OAuth discovery
 * flow knows where to look (RFC 9728 `resource_metadata` param).
 */
export class McpAuthRequiredError extends McpError {
  readonly wwwAuthenticate: string | null;
  constructor(wwwAuthenticate: string | null) {
    super(
      'This MCP server needs sign-in (OAuth). Connect it from Settings → Advanced → MCP servers.',
    );
    this.name = 'McpAuthRequiredError';
    this.wwwAuthenticate = wwwAuthenticate;
  }
}

export interface McpJsonRpcResponse {
  jsonrpc: '2.0';
  id: number | string;
  result?: Record<string, any>;
  error?: {code: number; message: string; data?: unknown};
}

/** Minimal fetch surface the client needs (injectable for tests). */
export type McpFetchFn = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<{
  ok: boolean;
  status: number;
  statusText: string;
  headers?: {get: (name: string) => string | null};
  text: () => Promise<string>;
}>;

export interface McpClientDeps {
  /** Extra headers per request (auth). Resolved fresh each call so a
   * refreshed OAuth token is picked up without rebuilding the client. */
  getAuthHeaders: () => Promise<Record<string, string>>;
  fetchFn?: McpFetchFn;
  /** Called when a 401 arrives — lets the store mark the server
   * `needs-auth` instead of the call just failing silently. */
  onAuthRequired?: (wwwAuthenticate: string | null) => void;
  /** Optional per-request timeout override in ms (defaults to 10000). */
  requestTimeoutMs?: number;
  /** Optional notification timeout override in ms (defaults to 3000). */
  notificationTimeoutMs?: number;
}

/**
 * Parse a `text/event-stream` body (already fully read via
 * `response.text()`) into its JSON-RPC messages. Lines starting with
 * `:` are comments; `event:` lines are ignored — only `data:` payloads
 * carry messages. A multi-line `data:` block joins with `\n`.
 */
export function parseSseMessages(text: string): unknown[] {
  const messages: unknown[] = [];
  let dataLines: string[] = [];
  const flush = () => {
    if (dataLines.length === 0) {
      return;
    }
    const data = dataLines.join('\n');
    dataLines = [];
    if (data.trim() === '[DONE]') {
      return;
    }
    try {
      messages.push(JSON.parse(data));
    } catch {
      // A non-JSON data line (e.g. a server keep-alive payload) is
      // ignored — it carries no JSON-RPC message.
    }
  };
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine;
    if (line === '') {
      flush();
      continue;
    }
    if (line.startsWith(':')) {
      continue;
    }
    if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).replace(/^ /, ''));
    }
    // `event:` / `id:` / `retry:` lines carry no payload for us.
  }
  flush();
  return messages;
}

function isJsonRpcResult(
  msg: unknown,
): msg is McpJsonRpcResponse & {result: Record<string, any>} {
  return (
    typeof msg === 'object' &&
    msg !== null &&
    (msg as Record<string, any>).jsonrpc === '2.0' &&
    typeof (msg as Record<string, any>).result === 'object' &&
    (msg as Record<string, any>).result !== null
  );
}

function isJsonRpcError(msg: unknown): msg is McpJsonRpcResponse & {
  error: {code: number; message: string};
} {
  return (
    typeof msg === 'object' &&
    msg !== null &&
    (msg as Record<string, any>).jsonrpc === '2.0' &&
    typeof (msg as Record<string, any>).error === 'object' &&
    (msg as Record<string, any>).error !== null
  );
}

export class ResourcesUnavailableError extends McpError {
  constructor() {
    super('Use an MCP server with resource support.');
  }
}

export class McpClient {
  private readonly url: string;
  private readonly deps: McpClientDeps;
  private readonly fetchFn: McpFetchFn;
  private readonly requestTimeoutMs: number;
  private readonly notificationTimeoutMs: number;
  private nextId = 1;
  private sessionId: string | null = null;
  private initialized = false;
  private resources = false;
  private version?: string;

  constructor(url: string, deps: McpClientDeps) {
    this.url = url;
    this.deps = deps;
    this.fetchFn = deps.fetchFn ?? (fetch as unknown as McpFetchFn);
    this.requestTimeoutMs = deps.requestTimeoutMs ?? DEFAULT_MCP_TIMEOUT_MS;
    this.notificationTimeoutMs =
      deps.notificationTimeoutMs ?? DEFAULT_MCP_NOTIFICATION_TIMEOUT_MS;
  }

  /** Session id the server assigned during `initialize` (if any). */
  getSessionId(): string | null {
    return this.sessionId;
  }

  /**
   * Full connect: `initialize` handshake, then the
   * `notifications/initialized` notification. Idempotent — a second
   * call is a no-op.
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }
    const result = await this.post('initialize', {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: {name: MCP_CLIENT_NAME, version: MCP_CLIENT_VERSION},
    });
    if (typeof result.protocolVersion !== 'string') {
      throw new McpError('MCP server returned an invalid initialize result.');
    }
    if (result.protocolVersion === MCP_PROTOCOL_VERSION) {
      this.version = MCP_PROTOCOL_VERSION;
      this.resources = !!result.capabilities?.resources;
    }
    // The initialized notification needs no response; fire-and-forget
    // so a server that answers it with an empty 202 doesn't stall us.
    try {
      await this.postNotification('notifications/initialized', {});
    } catch (err) {
      if (err instanceof ContentNetworkBlockedError) {
        throw err;
      }
      // A server that rejects or times out on the notification still
      // counts as connected once initialize succeeded — ignore.
    }
    this.initialized = true;
  }

  /** A bounded first page. URI is an opaque identifier on this server. */
  async listResources(): Promise<unknown[]> {
    await this.initialize();
    if (!this.resources) throw new ResourcesUnavailableError();
    const result = await this.post('resources/list', {});
    if (!Array.isArray(result.resources))
      throw new McpError('Invalid resource list.');
    return result.resources;
  }

  async readResource(uri: string): Promise<string> {
    if (!this.resources || !this.initialized)
      throw new ResourcesUnavailableError();
    const {contents} = await this.post('resources/read', {uri});
    if (
      !Array.isArray(contents) ||
      contents.length !== 1 ||
      contents[0]?.uri !== uri ||
      typeof contents[0].text !== 'string' ||
      contents[0].blob != null ||
      !contents[0].text.trim()
    ) {
      throw new McpError('Expected one matching text resource.');
    }
    return contents[0].text;
  }

  /** List every tool the server exposes (follows `nextCursor`). */
  async listTools(): Promise<McpToolInfo[]> {
    await this.initialize();
    const tools: McpToolInfo[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page++) {
      const result = await this.post('tools/list', cursor ? {cursor} : {});
      const listed = Array.isArray(result.tools) ? result.tools : [];
      for (const tool of listed) {
        if (typeof tool?.name !== 'string') {
          continue;
        }
        tools.push({
          serverId: '',
          serverName: '',
          name: tool.name,
          description:
            typeof tool.description === 'string' ? tool.description : '',
          inputSchema:
            tool.inputSchema?.type === 'object'
              ? tool.inputSchema
              : {type: 'object', properties: tool.inputSchema ?? {}},
        });
      }
      cursor =
        typeof result.nextCursor === 'string' ? result.nextCursor : undefined;
      if (!cursor) {
        break;
      }
    }
    return tools;
  }

  /**
   * Call one tool. Returns the rendered text of the result's content
   * blocks. `isError` results throw an McpError — the talent engine
   * turns that into a chat-visible error, never into model input.
   */
  async callTool(
    name: string,
    args: Record<string, any>,
  ): Promise<{text: string; isError: boolean}> {
    await this.initialize();
    const result = await this.post('tools/call', {
      name,
      arguments: args ?? {},
    });
    if (result.isError === true) {
      throw new McpError(
        `MCP tool ${name} returned an error: ${renderToolContent(result.content)}`,
      );
    }
    return {text: renderToolContent(result.content), isError: false};
  }

  private async postNotification(
    method: string,
    params: Record<string, any>,
  ): Promise<void> {
    const headers = await this.buildHeaders();
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.notificationTimeoutMs);
    let response: Awaited<ReturnType<McpFetchFn>>;
    try {
      response = await withContentRequest(
        'MCP tools',
        signal =>
          this.fetchFn(this.url, {
            signal,
            method: 'POST',
            headers,
            body: JSON.stringify({jsonrpc: '2.0', method, params}),
          }),
        controller.signal,
      );
    } catch (err) {
      if (err instanceof ContentNetworkBlockedError) {
        throw err;
      }
      if (!timedOut && !isContentNetworkAllowed()) {
        throw new ContentNetworkBlockedError('MCP tools');
      }
      if (timedOut) {
        throw new McpError(
          `MCP server notification timed out after ${this.notificationTimeoutMs}ms (${this.url}) for ${method}.`,
        );
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
    // Notifications get no result; drain the body so the connection
    // is released, then ignore the status entirely.
    await response.text().catch(() => '');
  }

  /** One JSON-RPC request/response round-trip. */
  private async post(
    method: string,
    params: Record<string, any>,
  ): Promise<Record<string, any>> {
    const id = this.nextId++;
    const headers = await this.buildHeaders();
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.requestTimeoutMs);
    let response: Awaited<ReturnType<McpFetchFn>>;
    try {
      response = await withContentRequest(
        'MCP tools',
        signal =>
          this.fetchFn(this.url, {
            signal,
            method: 'POST',
            headers,
            body: JSON.stringify({jsonrpc: '2.0', id, method, params}),
          }),
        controller.signal,
      );
    } catch (err) {
      if (err instanceof ContentNetworkBlockedError) {
        throw err;
      }
      if (!timedOut && !isContentNetworkAllowed()) {
        throw new ContentNetworkBlockedError('MCP tools');
      }
      if (timedOut) {
        throw new McpError(
          `MCP server timed out after ${this.requestTimeoutMs}ms (${this.url}) for ${method}.`,
        );
      }
      throw new McpError(
        `Could not reach the MCP server (${this.url}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    } finally {
      clearTimeout(timer);
    }
    const sessionId = response.headers?.get?.(MCP_SESSION_ID_HEADER);
    if (sessionId) {
      this.sessionId = sessionId;
    }
    if (response.status === 401) {
      const www = response.headers?.get?.('WWW-Authenticate') ?? null;
      this.deps.onAuthRequired?.(www);
      throw new McpAuthRequiredError(www);
    }
    const bodyText = await response.text().catch(() => '');
    if (!response.ok) {
      throw new McpError(
        `MCP server answered ${response.status} ${response.statusText || ''} for ${method}.`,
        response.status,
      );
    }
    const contentType = response.headers?.get?.('Content-Type') ?? '';
    const messages = contentType.includes('text/event-stream')
      ? parseSseMessages(bodyText)
      : parseJsonBody(bodyText, method);
    const match = messages.find(m => {
      if (!isJsonRpcResult(m) && !isJsonRpcError(m)) {
        return false;
      }
      return (m as McpJsonRpcResponse).id === id;
    }) as McpJsonRpcResponse | undefined;
    if (!match) {
      // Some servers answer with a bare result object (no JSON-RPC
      // envelope) on the JSON path — accept it as the result.
      const bare = tryParseBareResult(bodyText);
      if (bare) {
        return bare;
      }
      throw new McpError(`MCP server sent no result for ${method} (id ${id}).`);
    }
    if (isJsonRpcError(match)) {
      throw new McpError(
        `MCP server error for ${method}: ${match.error.message} (code ${match.error.code})`,
      );
    }
    return (match as McpJsonRpcResponse).result ?? {};
  }

  private async buildHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
    };
    if (this.version) headers['MCP-Protocol-Version'] = this.version;
    if (this.sessionId) {
      headers[MCP_SESSION_ID_HEADER] = this.sessionId;
    }
    const auth = await this.deps.getAuthHeaders();
    return {...headers, ...auth};
  }
}

function parseJsonBody(text: string, method: string): unknown[] {
  if (!text.trim()) {
    return [];
  }
  try {
    return [JSON.parse(text)];
  } catch {
    throw new McpError(
      `MCP server sent an unreadable (non-JSON) reply for ${method}.`,
    );
  }
}

function tryParseBareResult(text: string): Record<string, any> | null {
  try {
    const parsed = JSON.parse(text);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      !('jsonrpc' in parsed)
    ) {
      return parsed as Record<string, any>;
    }
  } catch {
    // Not a bare result — the caller reports the missing envelope.
  }
  return null;
}

/** Render an MCP `tools/call` result's content blocks as plain text. */
export function renderToolContent(content: unknown): string {
  if (!Array.isArray(content)) {
    return typeof content === 'string'
      ? content
      : JSON.stringify(content ?? '');
  }
  const parts: string[] = [];
  for (const block of content) {
    if (!block || typeof block !== 'object') {
      continue;
    }
    const b = block as Record<string, any>;
    if (b.type === 'text' && typeof b.text === 'string') {
      parts.push(b.text);
    } else if (b.type === 'resource' && b.resource?.text) {
      parts.push(String(b.resource.text));
    } else if (b.type === 'image') {
      parts.push('[image result — not shown as text]');
    } else {
      parts.push(JSON.stringify(b));
    }
  }
  return parts.join('\n');
}
