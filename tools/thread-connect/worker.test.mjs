import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createWorker} from './worker.mjs';

const code = 'A'.repeat(43);
const other = 'B'.repeat(43);
const owner = 'tt_aaaaaaaaaaaaaaaa';
const hash = value => createHash('sha256').update(value).digest('hex');
const selection = {toolkitSlug: 'github', connectedAccountId: 'ca_abc'};
const base = 'https://backend.composio.dev/api/v3.1';
const active = {
  id: selection.connectedAccountId,
  status: 'ACTIVE',
  toolkit: {slug: 'github'},
  user_id: owner,
  is_disabled: false,
  auth_config: {is_disabled: false},
  experimental: {account_type: 'PRIVATE'},
  state: {private: 'never returned'},
};
const link = {
  redirect_url: 'https://connect.composio.dev/link/abc',
  connected_account_id: active.id,
};

function setup(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec(readFileSync(new URL('schema.sql', import.meta.url), 'utf8'));
  // Execute the same D1 SQL and parameter bindings with SQLite. Only the
  // provider is stubbed. Never send OAuth links or execute live tools here.
  const env = {
    ACCESS: JSON.stringify({
      [hash(code)]: owner,
      [hash(other)]: 'tt_bbbbbbbbbbbbbbbb',
    }),
    COMPOSIO_API_KEY: 'test-only',
    DB: {
      prepare(sql) {
        const statement = sqlite.prepare(sql);
        return {
          bind: (...values) => ({
            first: () => statement.get(...values),
            all: () => ({results: statement.all(...values)}),
            run: () => statement.run(...values),
          }),
        };
      },
    },
  };
  const calls = [];
  const mocks = [];
  const worker = createWorker(async (url, options) => {
    calls.push({url, options, body: JSON.parse(options.body ?? 'null')});
    const payload = mocks.shift();
    if (!payload) throw Error('Unexpected provider call');
    return payload instanceof Response ? payload : Response.json(payload);
  });
  async function call(path, body, token = code, status = 200) {
    const request = new Request('https://thread.invalid/v1/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        authorization: 'Bearer ' + token,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    return response.json();
  }
  async function connect(toolkitSlug = 'github') {
    mocks.push({session_id: 'trs_123'}, link);
    assert.deepEqual(await call('link', {toolkitSlug}), {
      url: link.redirect_url,
    });
  }
  return {calls, mocks, call, connect, sqlite, env};
}

test('session link, private selection, explicit read, then disconnect', async t => {
  const {call, calls, connect, mocks} = setup(t);
  await connect();
  assert.equal(calls[0].url, base + '/tool_router/session');
  assert.deepEqual(calls[0].body, {
    user_id: owner,
    toolkits: {enable: ['github']},
  });
  assert.equal(calls[1].url, base + '/tool_router/session/trs_123/link');
  assert.deepEqual(calls[1].body, {
    toolkit: 'github',
    experimental: {account_type: 'PRIVATE'},
  });
  mocks.push(
    {items: [active]},
    {items: [active]},
    {
      successful: true,
      data: {
        items: [
          {
            repo: {
              full_name: 'a/b',
              html_url: 'https://github.com/a/b',
              extra: 'omitted',
            },
          },
        ],
      },
    },
    {items: [active]},
    {success: true},
    {items: [active]},
  );
  assert.deepEqual(await call('accounts'), {
    accounts: [{...selection, status: 'ACTIVE'}],
  });
  assert.deepEqual(await call('read', selection), {
    successful: true,
    data: [
      {full_name: 'a/b', html_url: 'https://github.com/a/b', description: ''},
    ],
  });
  const url = new URL(calls[3].url);
  assert.equal(url.searchParams.get('user_ids'), owner);
  assert.equal(url.searchParams.get('account_type'), 'PRIVATE');
  assert.equal(url.searchParams.get('connected_account_ids'), active.id);
  assert.equal(
    calls[4].url,
    base +
      '/tools/execute/GITHUB_LIST_REPOSITORIES_STARRED_BY_THE_AUTHENTICATED_USER',
  );
  assert.equal(calls[4].body.connected_account_id, active.id);
  assert.equal(calls[4].body.user_id, owner);
  assert.equal(calls[4].body.arguments.per_page, 8);
  assert.deepEqual(await call('disconnect', selection), {ok: true});
  assert.equal(calls[6].options.method, 'DELETE');
  assert.equal(calls[6].url, base + '/connected_accounts/ca_abc');
  assert.deepEqual(await call('accounts'), {accounts: []});
  for (const c of calls) {
    assert.equal(c.options.redirect, 'error');
    assert.equal(c.options.headers['x-api-key'], 'test-only');
    assert.ok(!JSON.stringify(c).includes(code));
  }
});

for (const [slug, tool, data, expected] of [
  [
    'googledrive',
    'GOOGLEDRIVE_FIND_FILE',
    {files: [{name: 'Weather', extra: 'secret'}]},
    {name: 'Weather', webViewLink: '', description: ''},
  ],
  [
    'notion',
    'NOTION_SEARCH_NOTION_PAGE',
    {results: [{properties: {Name: {title: [{plain_text: 'Book'}]}}}]},
    {title: 'Book', url: ''},
  ],
])
  test('scoped ' + slug + ' read with user_id omitted by Composio', async t => {
    const {call, calls, connect, mocks} = setup(t);
    await connect(slug);
    mocks.push(
      {items: [{...active, user_id: undefined, toolkit: {slug}}]},
      {successful: true, data},
    );
    assert.deepEqual(await call('read', {...selection, toolkitSlug: slug}), {
      successful: true,
      data: [expected],
    });
    assert.equal(calls[3].url, base + '/tools/execute/' + tool);
  });

test('wrong owner, missing invite, stale credentials, unexpected actions', async t => {
  const {call, env, calls} = setup(t);
  await call('accounts', undefined, 'unrecognized', 401);
  await call('accounts', undefined, 'Y'.repeat(43), 401);
  await call('read', {...selection, user_id: 'other'}, code, 400);
  await call('read', {...selection, arguments: {}}, code, 400);
  await call('link', {toolkitSlug: 'gmail'}, code, 400);
  await call('link', {toolkitSlug: 'constructor'}, code, 400);
  await call(
    'read',
    {...selection, connectedAccountId: 'instant_account'},
    code,
    400,
  );
  await call('link', {toolkitSlug: 'g'.repeat(1300)}, code, 400);
  await call('accounts?user_id=x', undefined, code, 400);
  env.ACCESS = '{}';
  await call('accounts', undefined, code, 401);
  assert.equal(calls.length, 0);
});

test('link ID ledger excludes a second user, unlinked IDs, stale, mismatched and disabled accounts', async t => {
  const {call, calls, mocks, connect} = setup(t);
  await connect();
  const list = {items: [{...active, user_id: undefined}]};
  mocks.push(list, list, list);
  assert.deepEqual(await call('accounts', undefined, other), {accounts: []});
  await call('read', selection, other, 409);
  await call('disconnect', selection, other, 409);
  for (const change of [
    {id: 'not_linked'},
    {user_id: 'another'},
    {status: 'REVOKED'},
    {experimental: {account_type: 'SHARED'}},
    {is_disabled: true},
    {auth_config: {is_disabled: true}},
    {toolkit: {slug: 'notion'}},
  ]) {
    mocks.push({items: [{...active, ...change}]});
    await call('read', selection, code, 409);
  }
  assert.ok(calls.slice(2).every(c => c.options.method === 'GET'));
});

test('unsafe redirects, unconfigured storage and upstream error bodies fail closed', async t => {
  const {call, env, calls, mocks} = setup(t);
  for (const redirect_url of [
    'http://composio.dev/',
    'https://composio.dev.x.test/link',
    'https://connect.composio.dev@x.test/',
  ]) {
    mocks.push({session_id: 's'}, {...link, redirect_url});
    await call('link', {toolkitSlug: 'github'}, code, 502);
  }
  mocks.push(
    new Response('sensitive', {status: 429}),
    new Response('sensitive', {status: 401}),
  );
  assert.deepEqual(await call('accounts', undefined, code, 429), {
    error: 'request_failed',
  });
  assert.deepEqual(await call('accounts', undefined, code, 502), {
    error: 'request_failed',
  });
  env.DB = undefined;
  await call('accounts', undefined, code, 503);
  assert.equal(calls.length, 8);
});

test('per-person and aggregate caps reserve before upstream calls and survive concurrency', async t => {
  const {call, sqlite, mocks, calls} = setup(t);
  const month = new Date().toISOString().slice(0, 7);
  sqlite.prepare('INSERT INTO usage VALUES(?,?,?)').run(month, owner, 198);
  mocks.push({items: []}, {items: []});
  await Promise.all([call('accounts'), call('accounts')]);
  await call('accounts', undefined, code, 429);
  sqlite
    .prepare('INSERT INTO usage VALUES(?,?,?)')
    .run(month, 'prior_accounts', 3799);
  await call('link', {toolkitSlug: 'github'}, other, 429);
  mocks.push({items: []});
  await call('accounts', undefined, other);
  await call('accounts', undefined, other, 429);
  assert.equal(calls.length, 3);
});

test('account identifiers cannot be reassigned and large responses stop at the byte cap', async t => {
  const {call, connect, mocks} = setup(t);
  await connect();
  mocks.push(
    {session_id: 'trs_456'},
    link,
    {items: [active]},
    new Response('x'.repeat(2 * 1024 * 1024 + 1)),
  );
  await call('link', {toolkitSlug: 'github'}, other, 409);
  assert.deepEqual(await call('accounts'), {
    accounts: [{...selection, status: 'ACTIVE'}],
  });
  await call('accounts', undefined, code, 502);
});
