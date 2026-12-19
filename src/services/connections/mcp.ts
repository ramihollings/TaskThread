import native from '../../specs/NativeInterestFeed';
import {McpClient, type McpFetchFn} from '../mcp/client';
import {headersForAuth} from '../mcp/auth';
import {clean, excerpt, PAGE, type Candidate, type Source} from './source';

let seq = 0;
// Android's general-purpose fetch can follow redirects with credentials. The
// native reader has no cookies, no redirects and a 1 MiB decoded response cap.
const readMcp: McpFetchFn = async (url, {signal, headers, body}) => {
  if (!native?.readMcp || !body || signal?.aborted) throw Error('Unavailable');
  const id = 'mcp-' + ++seq;
  const cancel = () => native?.cancel(id);
  signal?.addEventListener('abort', cancel);
  try {
    const reply = await native.readMcp(
      id,
      url,
      body,
      headers.Authorization ?? '',
      headers['Mcp-Session-Id'] ?? '',
      headers['MCP-Protocol-Version'] ?? '',
    );
    return {
      status: reply.status,
      ok: reply.status >= 200 && reply.status < 300,
      statusText: '',
      headers: {
        get: name =>
          name === 'Content-Type'
            ? reply.type
            : name === 'Mcp-Session-Id'
              ? reply.session
              : null,
      },
      text: async () => reply.text,
    };
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
};

export function mcpSource(
  raw: string,
  token: string,
  transport = readMcp,
): Source | null {
  let url: URL;
  try {
    const address = raw.trim();
    url = new URL(address);
    if (
      !/^https:\/\//i.test(address) ||
      /[?#@\\\s]/.test(address) ||
      url.username ||
      url.password ||
      url.port ||
      !url.hostname ||
      address.length > 1024 ||
      /\s/.test(token.trim())
    )
      return null;
  } catch {
    return null;
  }
  const origin = 'MCP · ' + url.host;
  return {
    title: origin,
    async list(signal) {
      const client = new McpClient(url.href, {
        getAuthHeaders: async () => headersForAuth('bearer', token.trim()),
        fetchFn: async (endpoint, init) => {
          if (signal.aborted) throw Error('Closed');
          const controller = new AbortController();
          const abort = () => controller.abort();
          signal.addEventListener('abort', abort);
          init.signal?.addEventListener('abort', abort);
          try {
            return await transport(endpoint, {
              ...init,
              signal: controller.signal,
            });
          } finally {
            signal.removeEventListener('abort', abort);
            init.signal?.removeEventListener('abort', abort);
          }
        },
      });
      const items: Candidate[] = [];
      for (const resource of await client.listResources()) {
        if (!resource || typeof resource !== 'object') continue;
        const {name, title, uri, mimeType, description} = resource as Record<
          string,
          unknown
        >;
        const label = clean(title) || clean(name);
        if (
          !label ||
          typeof uri !== 'string' ||
          !uri ||
          uri.length > 4096 ||
          (mimeType &&
            !/^(text\/|application\/(?:json|xml)(?:;|$))/i.test(
              String(mimeType),
            ))
        )
          continue;
        items.push({
          title: label,
          summary: clean(description, 350),
          detail: 'Read excerpt · ' + url.host,
          async preview(current) {
            if (current.aborted || signal.aborted) throw Error('Closed');
            const text = await client.readResource(uri);
            return excerpt(label, origin, text);
          },
        });
        if (items.length === PAGE) break;
      }
      return items;
    },
  };
}
