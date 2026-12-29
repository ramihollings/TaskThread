// One invite per person. A project key is never accepted from or sent to Android.
const base = 'https://backend.composio.dev/api/v3.1';
const operations = {
  github: [
    'GITHUB_LIST_REPOSITORIES_STARRED_BY_THE_AUTHENTICATED_USER',
    {page: 1, per_page: 8, sort: 'created', direction: 'desc'},
  ],
  googledrive: [
    'GOOGLEDRIVE_FIND_FILE',
    {
      q: 'trashed = false',
      orderBy: 'modifiedTime desc',
      pageSize: 8,
      fields:
        'nextPageToken,files(id,name,webViewLink,description,modifiedTime)',
    },
  ],
  notion: [
    'NOTION_SEARCH_NOTION_PAGE',
    {
      page_size: 8,
      filter_value: 'page',
      timestamp: 'last_edited_time',
      direction: 'descending',
    },
  ],
};

const idOK = value =>
  typeof value === 'string' &&
  /^[a-zA-Z0-9_-]{1,128}$/.test(value) &&
  value.toLowerCase() !== 'instant_account';
const supported = slug =>
  typeof slug === 'string' && Object.hasOwn(operations, slug);
const reject = status => {
  throw new Failure(status);
};
class Failure extends Error {
  constructor(status) {
    super('Request rejected');
    this.status = status;
  }
}

async function principal(request, env) {
  const match = /^Bearer ([a-zA-Z0-9_-]{32,128})$/.exec(
    request.headers.get('Authorization'),
  );
  if (!match) reject(401);
  if (!env.ACCESS || !env.DB || !env.COMPOSIO_API_KEY?.trim()) reject(503);
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(match[1]),
  );
  const digest = Array.from(new Uint8Array(bytes), n =>
    n.toString(16).padStart(2, '0'),
  ).join('');
  const table = JSON.parse(env.ACCESS);
  const owner = table[digest];
  if (
    !Object.hasOwn(table, digest) ||
    typeof owner !== 'string' ||
    !/^tt_[A-Za-z0-9_-]{16,64}$/.test(owner)
  )
    reject(401);
  return owner;
}

// One atomic SQLite write. Reserve every potential upstream request before I/O,
// including the owner check. A failed or cancelled request consumes its budget.
async function reserve(db, owner, units) {
  const row = await db
    .prepare(
      `
    INSERT INTO usage(month,owner,used)
    SELECT ?1, ?2, ?3
    WHERE (SELECT COALESCE(SUM(used),0) FROM usage WHERE month=?1) + ?3 <= 4000
    ON CONFLICT(month,owner) DO UPDATE SET used=used+excluded.used
    WHERE used+excluded.used <= 200
    RETURNING used`,
    )
    .bind(new Date().toISOString().slice(0, 7), owner, units)
    .first();
  if (!row) reject(429);
}

async function json(message, limit, status) {
  if (!message.body || Number(message.headers.get('content-length')) > limit)
    reject(status);
  const reader = message.body.getReader();
  const decoder = new TextDecoder('utf-8', {fatal: true});
  let text = '';
  try {
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      limit -= value.byteLength;
      if (limit < 0) {
        await reader.cancel();
        reject(status);
      }
      text += decoder.decode(value, {stream: true});
    }
    return JSON.parse(text + decoder.decode());
  } catch {
    reject(status);
  }
}

async function requestBody(request, path) {
  if (path === '/v1/accounts') {
    if (request.method !== 'GET' || request.body) reject(405);
    return {};
  }
  if (!['/v1/link', '/v1/read', '/v1/disconnect'].includes(path)) reject(404);
  if (request.method !== 'POST') reject(405);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')))
    reject(415);
  const body = await json(request, 1024, 400);
  const link = path === '/v1/link';
  if (
    !supported(body?.toolkitSlug) ||
    (!link && !idOK(body.connectedAccountId)) ||
    Object.keys(body).length !== (link ? 1 : 2)
  )
    reject(400);
  return body;
}

async function openLink(api, db, owner, slug) {
  const {session_id: session} = await api('/tool_router/session', 'POST', {
    user_id: owner,
    toolkits: {enable: [slug]},
  });
  if (!idOK(session)) reject(502);
  const result = await api(
    '/tool_router/session/' + session + '/link',
    'POST',
    {
      toolkit: slug,
      experimental: {account_type: 'PRIVATE'},
    },
  );
  const {redirect_url: url, connected_account_id: id} = result;
  if (
    !idOK(id) ||
    typeof url !== 'string' ||
    url.length > 4096 ||
    !/^https:\/\/(?:[a-z0-9-]+\.)*composio\.(?:dev|io)\/[!-~]+$/i.test(url) ||
    url.includes('\\') ||
    (result.experimental && result.experimental.account_type !== 'PRIVATE')
  )
    reject(502);
  // A pre-existing account must never change owner. Do not trust callback URLs.
  const recorded = await db
    .prepare(
      'INSERT INTO links(account,owner,toolkit) VALUES(?,?,?) ON CONFLICT DO NOTHING RETURNING account',
    )
    .bind(id, owner, slug)
    .first();
  if (!recorded) reject(409);
  return {url};
}

async function list(api, db, owner, selected) {
  const params = new URLSearchParams({
    user_ids: owner,
    account_type: 'PRIVATE',
    statuses: 'ACTIVE',
    limit: '100',
  });
  if (selected) params.set('connected_account_ids', selected);
  const {items} = await api('/connected_accounts?' + params);
  if (!Array.isArray(items) || items.length > 100) reject(502);
  // Composio can omit the deprecated user_id field. Require BOTH a link
  // created by this service for this principal and an active private result
  // from that principal's filtered account list.
  const active = items.filter(
    a =>
      idOK(a?.id) &&
      supported(a.toolkit?.slug) &&
      a.status === 'ACTIVE' &&
      a.auth_config?.is_disabled === false &&
      a.is_disabled === false &&
      (a.user_id === undefined || a.user_id === owner) &&
      (!a.experimental || a.experimental.account_type === 'PRIVATE'),
  );
  if (!active.length) return [];
  const {results} = await db
    .prepare(
      'SELECT account, toolkit FROM links WHERE owner=? AND account IN (SELECT value FROM json_each(?))',
    )
    .bind(owner, JSON.stringify(active.map(a => a.id)))
    .all();
  const known = new Map(results.map(row => [row.account, row.toolkit]));
  return active
    .filter(a => known.get(a.id) === a.toolkit.slug)
    .map(a => ({
      connectedAccountId: a.id,
      toolkitSlug: a.toolkit.slug,
      status: 'ACTIVE',
    }));
}

// Return just the fields needed for an eight-item import preview.
function project(slug, data) {
  for (let i = 0; i < 5 && !Array.isArray(data); i++) {
    data =
      typeof data === 'string'
        ? JSON.parse(data)
        : (data?.files ??
          data?.results ??
          data?.items ??
          data?.data ??
          data?.response_data);
  }
  if (!Array.isArray(data)) reject(502);
  const text = x => (typeof x === 'string' ? x.slice(0, 2048) : '');
  return data.slice(0, 8).map(item => {
    if (slug === 'github') {
      const {full_name, description, html_url} = item.repo ?? item;
      return {
        full_name: text(full_name),
        description: text(description),
        html_url: text(html_url),
      };
    }
    if (slug === 'googledrive') {
      return {
        name: text(item.name),
        description: text(item.description),
        webViewLink: text(item.webViewLink),
      };
    }
    const title = [item, ...Object.values(item.properties ?? {})].find(f =>
      Array.isArray(f?.title),
    )?.title;
    return {
      title: text(
        title ? title.map(p => text(p?.plain_text)).join('') : item.title,
      ),
      url: text(item.url),
    };
  });
}

async function handle(request, env, send) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (url.protocol !== 'https:' || url.search) reject(400);
  const owner = await principal(request, env);
  const {toolkitSlug: slug, connectedAccountId: id} = await requestBody(
    request,
    path,
  );
  const db = env.DB;
  await reserve(db, owner, path === '/v1/accounts' ? 1 : 2);
  const api = async (endpoint, method = 'GET', body) => {
    const response = await send(base + endpoint, {
      method,
      headers: {
        'x-api-key': env.COMPOSIO_API_KEY,
        'Content-Type': 'application/json',
      },
      redirect: 'error',
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) reject(response.status === 429 ? 429 : 502);
    return json(response, 2 * 1024 * 1024, 502);
  };
  if (path === '/v1/link') return openLink(api, db, owner, slug);
  const accounts = await list(api, db, owner, id);
  if (path === '/v1/accounts') return {accounts};
  if (
    !accounts.some(a => a.toolkitSlug === slug && a.connectedAccountId === id)
  )
    reject(409);
  if (path === '/v1/disconnect') {
    const result = await api('/connected_accounts/' + id, 'DELETE');
    if (result.success !== true) reject(502);
    await db
      .prepare('DELETE FROM links WHERE account=? AND owner=?')
      .bind(id, owner)
      .run();
    return {ok: true};
  }
  const [name, args] = operations[slug];
  const result = await api('/tools/execute/' + name, 'POST', {
    user_id: owner,
    connected_account_id: id,
    arguments: args,
  });
  if (result.successful !== true || result.error) reject(502);
  return {successful: true, data: project(slug, result.data)};
}

export function createWorker(send) {
  return {
    async fetch(request, env) {
      const headers = {
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      };
      try {
        return Response.json(await handle(request, env, send), {headers});
      } catch (error) {
        const status = error instanceof Failure ? error.status : 503;
        return Response.json({error: 'request_failed'}, {status, headers});
      }
    },
  };
}

export default createWorker((url, options) => fetch(url, options));
