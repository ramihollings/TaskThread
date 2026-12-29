import {Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {sha256Hex} from '../../api/providerConnect/sha256';
import native from '../../specs/NativeInterestFeed';
import {
  ContentNetworkBlockedError,
  isContentNetworkAllowed,
  withContentRequest,
} from '../privacy/contentPolicy';
/**
 * Composio API client (BYOK).
 *
 * Talks to the user's OWN Composio project with the project API key the
 * user pasted in Settings. Base: https://backend.composio.dev/api/v3.1,
 * auth header `x-api-key`. The fetch implementation is injectable so
 * tests never touch the network.
 *
 * Response parsing is deliberately tolerant: Composio wraps lists in
 * `{items: [...]}` / `{data: [...]}` depending on the endpoint, and field
 * names for toolkits vary (`toolkit: {slug}` vs `toolkit_slug`). We key
 * off the documented names first and fall back gracefully.
 */

export const COMPOSIO_API_BASE = 'https://backend.composio.dev/api/v3.1';
/** Default per-request timeout for Composio API calls (ms). */
export const DEFAULT_COMPOSIO_TIMEOUT_MS = 10_000;

export interface ComposioToolkitConnection {
  connectedAccountId: string;
  toolkitSlug: string;
  status: string;
}

export interface ComposioToolInfo {
  slug: string;
  name: string;
  description: string;
  toolkitSlug: string;
  /** JSON-schema object for the tool's arguments (OpenAI-style). */
  parameters: Record<string, any>;
}

export interface ComposioExecuteResult {
  successful: boolean;
  data: unknown;
  error?: string;
}

type FetchFn = (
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
  json: () => Promise<any>;
  text: () => Promise<string>;
}>;

let seq = 0;
const projectRequest: FetchFn = async (url, init) => {
  if (Platform.OS !== 'android')
    return fetch(url, {...init, credentials: 'omit', redirect: 'error'});
  if (!native?.requestComposio || init.signal?.aborted)
    throw Error('Secure connection unavailable');
  const id = 'composio-' + ++seq;
  const cancel = () => native?.cancel(id);
  init.signal?.addEventListener('abort', cancel);
  try {
    const {status, text} = await native.requestComposio(
      id,
      url,
      init.method,
      init.body ?? '',
      init.headers['x-api-key'],
    );
    return {
      status,
      ok: status >= 200 && status < 300,
      statusText: '',
      text: async () => text,
      json: async () => JSON.parse(text),
    };
  } finally {
    init.signal?.removeEventListener('abort', cancel);
  }
};

export class ComposioApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ComposioApiError';
    this.status = status;
  }
}

function asArray(payload: any): any[] {
  if (Array.isArray(payload)) {
    return payload;
  }
  if (Array.isArray(payload?.items)) {
    return payload.items;
  }
  if (Array.isArray(payload?.data)) {
    return payload.data;
  }
  return [];
}

function toolkitSlugOf(item: any): string {
  return (
    item?.toolkit?.slug ??
    item?.toolkit_slug ??
    item?.toolkitSlug ??
    item?.appName ??
    ''
  );
}

// Composio v3.1 is removing user_id from account list responses. A
// filtered list alone cannot establish ownership. Remember only fingerprints
// for private sign-ins started here. Never persist an OAuth URL or token.
const receipts = 'TaskThread.composio.links.v1';
function fingerprint(user: string, toolkit: string, account: string) {
  return sha256Hex(JSON.stringify([user, toolkit.toLowerCase(), account]));
}
async function knownLinks(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(receipts);
  const list = raw ? JSON.parse(raw) : [];
  if (
    !Array.isArray(list) ||
    !list.every(v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v))
  )
    return [];
  return list;
}

export class ComposioClient {
  private readonly apiKey: string;
  private readonly fetchFn: FetchFn;
  private readonly base: string;
  private readonly timeoutMs: number;

  constructor(
    apiKey: string,
    fetchFn: FetchFn = projectRequest,
    base: string = COMPOSIO_API_BASE,
    timeoutMs: number = DEFAULT_COMPOSIO_TIMEOUT_MS,
  ) {
    this.apiKey = apiKey;
    this.fetchFn = fetchFn;
    this.base = base;
    this.timeoutMs = timeoutMs;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: Record<string, unknown>,
    parent?: AbortSignal,
  ): Promise<T> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (parent?.aborted) abort();
    parent?.addEventListener('abort', abort);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.timeoutMs);
    let response;
    try {
      response = await withContentRequest(
        'Connected apps',
        signal =>
          this.fetchFn(`${this.base}${path}`, {
            signal,
            method,
            headers: {
              'x-api-key': this.apiKey,
              'Content-Type': 'application/json',
            },
            body: body === undefined ? undefined : JSON.stringify(body),
          }),
        controller.signal,
      );
    } catch (err) {
      if (err instanceof ContentNetworkBlockedError) {
        throw err;
      }
      if (!timedOut && !isContentNetworkAllowed()) {
        throw new ContentNetworkBlockedError('Connected apps');
      }
      if (timedOut) {
        throw new ComposioApiError(
          0,
          `Composio request timed out after ${this.timeoutMs}ms (${path})`,
        );
      }
      throw new ComposioApiError(
        0,
        `Could not reach Composio: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      clearTimeout(timer);
      parent?.removeEventListener('abort', abort);
    }
    const payload = await response.json().catch(() => undefined);
    if (!response.ok) {
      const message =
        payload?.error?.message ??
        payload?.message ??
        `Composio request failed (${response.status} ${response.statusText})`;
      throw new ComposioApiError(response.status, String(message));
    }
    return payload as T;
  }

  /** Lightweight authenticated call used to validate a pasted API key. */
  async validateKey(userId: string) {
    return this.listConnectedAccounts(userId);
  }

  /** Create (or reuse server-side) a Tool Router session for the user. */
  async createToolRouterSession(userId: string): Promise<{sessionId: string}> {
    const payload = await this.request<any>('POST', '/tool_router/session', {
      user_id: userId,
    });
    const sessionId = payload?.session_id ?? payload?.id ?? payload?.data?.id;
    if (typeof sessionId !== 'string' || !sessionId) {
      throw new ComposioApiError(
        0,
        'Composio did not return a Tool Router session id.',
      );
    }
    return {sessionId};
  }

  async listConnectedAccounts(
    userId: string,
  ): Promise<ComposioToolkitConnection[]> {
    const payload = await this.request<any>(
      'GET',
      `/connected_accounts?user_ids=${encodeURIComponent(userId)}&account_type=PRIVATE&limit=100`,
    );
    if (![payload, payload?.items, payload?.data].some(Array.isArray))
      throw new ComposioApiError(0, 'Composio did not return an account list.');
    const links = new Set(await knownLinks());
    return asArray(payload)
      .filter(item => {
        const id = item?.id ?? item?.connected_account_id;
        const slug = toolkitSlugOf(item);
        if (
          !userId ||
          typeof id !== 'string' ||
          !id ||
          typeof slug !== 'string' ||
          !slug ||
          item.is_disabled === true ||
          item.auth_config?.is_disabled === true ||
          (item.experimental && item.experimental.account_type !== 'PRIVATE')
        )
          return false;
        return (
          item.user_id === userId ||
          (item.user_id === undefined &&
            links.has(fingerprint(userId, slug, id)))
        );
      })
      .map(item => ({
        connectedAccountId: String(
          item?.id ?? item?.connected_account_id ?? '',
        ),
        toolkitSlug: toolkitSlugOf(item).toLowerCase(),
        status: String(item?.status ?? 'UNKNOWN'),
      }))
      .filter(c => c.connectedAccountId && c.toolkitSlug);
  }

  async listToolsForToolkit(toolkitSlug: string): Promise<ComposioToolInfo[]> {
    const payload = await this.request<any>(
      'GET',
      `/tools?toolkit_slug=${encodeURIComponent(toolkitSlug)}&limit=50`,
    );
    return asArray(payload)
      .map(item => ({
        slug: String(item?.slug ?? ''),
        name: String(item?.name ?? item?.slug ?? ''),
        description: String(item?.description ?? ''),
        toolkitSlug: toolkitSlugOf(item).toLowerCase() || toolkitSlug,
        parameters: (item?.input_parameters ??
          item?.parameters ?? {type: 'object', properties: {}}) as Record<
          string,
          any
        >,
      }))
      .filter(t => t.slug);
  }

  async executeTool(
    toolSlug: string,
    userId: string,
    args: Record<string, unknown>,
    connectedAccountId?: string,
    signal?: AbortSignal,
  ): Promise<ComposioExecuteResult> {
    if (
      connectedAccountId !== undefined &&
      (!connectedAccountId.trim() ||
        connectedAccountId.trim().toLowerCase() === 'instant_account')
    ) {
      throw new ComposioApiError(0, 'Choose a personal account.');
    }
    const payload = await this.request<any>(
      'POST',
      `/tools/execute/${encodeURIComponent(toolSlug)}`,
      {
        arguments: args,
        user_id: userId,
        ...(connectedAccountId
          ? {connected_account_id: connectedAccountId}
          : {}),
      },
      signal,
    );
    const data = payload?.data ?? payload;
    const error = payload?.error;
    return {
      successful: payload?.successful !== false && !error,
      data,
      error:
        typeof error === 'string'
          ? error
          : error?.message
            ? String(error.message)
            : undefined,
    };
  }

  async findAuthConfigId(toolkitSlug: string): Promise<string | null> {
    const payload = await this.request<any>(
      'GET',
      `/auth_configs?toolkit_slug=${encodeURIComponent(toolkitSlug)}&limit=10`,
    );
    const first = asArray(payload).find(
      item =>
        toolkitSlugOf(item).toLowerCase() === toolkitSlug &&
        item.status !== 'DISABLED',
    );
    const id = first?.id ?? first?.auth_config_id;
    return typeof id === 'string' && id ? id : null;
  }

  // Respect existing custom OAuth configurations. For a new personal project
  // request a single-toolkit session and let Composio manage authentication.
  async createConnectLink(
    userId: string,
    toolkitSlug: string,
    toolkitLabel: string,
  ): Promise<string> {
    const authConfigId = await this.findAuthConfigId(toolkitSlug);
    let payload;
    if (authConfigId) {
      payload = await this.request<any>('POST', '/connected_accounts/link', {
        user_id: userId,
        auth_config_id: authConfigId,
      });
    } else {
      const session = await this.request<any>('POST', '/tool_router/session', {
        user_id: userId,
        toolkits: {enable: [toolkitSlug]},
      });
      const id = session?.session_id;
      if (typeof id !== 'string' || !/^[a-z0-9_-]+$/i.test(id)) {
        throw new ComposioApiError(
          0,
          `Check session permissions and Auth Configs for ${toolkitLabel} in your Composio dashboard.`,
        );
      }
      payload = await this.request<any>(
        'POST',
        `/tool_router/session/${id}/link`,
        {
          toolkit: toolkitSlug,
          experimental: {account_type: 'PRIVATE'},
        },
      );
    }
    if (
      payload?.experimental?.account_type &&
      payload.experimental.account_type !== 'PRIVATE'
    )
      throw new ComposioApiError(0, 'Choose a private account.');
    const url = payload?.redirect_url ?? payload?.redirectUrl;
    if (!isConnectLink(url)) {
      throw new ComposioApiError(
        0,
        'Composio did not return a sign-in link for this app.',
      );
    }
    const id = payload?.connected_account_id;
    if (typeof id === 'string' && /^[a-z0-9_-]{1,128}$/i.test(id)) {
      const links = new Set(await knownLinks());
      links.add(fingerprint(userId, toolkitSlug, id));
      await AsyncStorage.setItem(
        receipts,
        JSON.stringify([...links].slice(-100)),
      );
    }
    return url;
  }

  async deleteConnectedAccount(connectedAccountId: string): Promise<void> {
    await this.request(
      'DELETE',
      `/connected_accounts/${encodeURIComponent(connectedAccountId)}`,
    );
  }
}

export function isConnectLink(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 4096 &&
    /^https:\/\/(?:[a-z0-9-]+\.)*composio\.(?:dev|io)\/[^\\\s]+$/i.test(value)
  );
}

/** Popular toolkits offered in the "Connect an app" list. */
export const POPULAR_TOOLKITS: Array<{
  slug: string;
  label: string;
  blurb: string;
}> = [
  {slug: 'gmail', label: 'Gmail', blurb: 'Read and send email.'},
  {
    slug: 'googlecalendar',
    label: 'Google Calendar',
    blurb: 'See and manage your calendar events.',
  },
  {slug: 'github', label: 'GitHub', blurb: 'Repos, issues, and pull requests.'},
  {
    slug: 'googledrive',
    label: 'Google Drive',
    blurb: 'Recent files and descriptions.',
  },
  {slug: 'slack', label: 'Slack', blurb: 'Read and post messages.'},
  {slug: 'notion', label: 'Notion', blurb: 'Pages and databases.'},
];
