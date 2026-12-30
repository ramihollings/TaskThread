// Run on a local workerd instance with a real SQLite-backed Durable Object.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomBytes} = require('node:crypto');
const {join} = require('node:path');
const {Miniflare, convertV4MiniflareOptions} = require('miniflare');

const password = randomBytes(32).toString('base64url');
const url = 'https://personal.example.org/TaskThread.ttsync';
const auth = 'Basic ' + Buffer.from('thread:' + password).toString('base64');
const fixture = (context, value = password) => {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      host: '127.0.0.1',
      modules: true,
      scriptPath: join(__dirname, 'worker.mjs'),
      compatibilityDate: '2026-01-01',
      bindings: {SYNC_PASSWORD: value},
      durableObjects: {
        NOTEBOOK: {className: 'PersonalNotebook', useSQLite: true},
      },
    }),
  );
  context.after(() => mf.dispose());
  return (options = {}) =>
    mf.dispatchFetch(url, {
      ...options,
      headers: {Authorization: auth, ...options.headers},
    });
};
const data = (n = 600) =>
  Buffer.concat([Buffer.from('TTKS1'), randomBytes(n - 5)]);
const put = (body, tag) => ({
  method: 'PUT',
  headers: tag ? {'If-Match': tag} : {'If-None-Match': '*'},
  body,
});

test('no default login, no anonymous writes, no unversioned writes, no plaintext notes', async context => {
  const disabled = fixture(context, '');
  assert.equal((await disabled()).status, 503);
  const call = fixture(context);
  assert.equal(
    (await call({headers: {Authorization: 'Basic wrong'}})).status,
    401,
  );
  assert.equal((await call({method: 'DELETE'})).status, 405);
  assert.equal((await call({method: 'PUT', body: data()})).status, 412);
  assert.equal((await call(put(Buffer.alloc(70)))).status, 400);
  assert.equal((await call()).status, 404);
});

test('a single phone wins each revision and stale edits cannot overwrite it', async context => {
  const call = fixture(context);
  const [a, b] = [data(), data()];
  const create = await Promise.all([call(put(a)), call(put(b))]);
  assert.deepEqual(create.map(r => r.status).sort(), [201, 412]);
  const before = await call();
  assert.equal(before.status, 200);
  assert.deepEqual(
    Buffer.from(await before.arrayBuffer()),
    create[0].status === 201 ? a : b,
  );
  const tag = before.headers.get('etag');
  const edits = await Promise.all([call(put(b, tag)), call(put(a, tag))]);
  assert.deepEqual(edits.map(r => r.status).sort(), [204, 412]);
  assert.equal((await call(put(data(), tag))).status, 412);
  const after = await call();
  assert.notEqual(after.headers.get('etag'), tag);
  assert.deepEqual(
    Buffer.from(await after.arrayBuffer()),
    edits[0].status === 204 ? b : a,
  );
  assert.match(after.headers.get('cache-control'), /no-store/);
});

test('accepts the maximum encrypted Android file but refuses one extra byte', async context => {
  const call = fixture(context);
  const file = data(4 * 1024 * 1024 + 49);
  assert.equal((await call(put(file))).status, 201);
  const saved = await call();
  assert.deepEqual(Buffer.from(await saved.arrayBuffer()), file);
  assert.equal(
    (await call(put(data(file.length + 1), saved.headers.get('etag')))).status,
    413,
  );
});
