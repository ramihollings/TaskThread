/* eslint-env node, es2022 */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {run, storage, estimate, publicReplay} = require('./launch-replay.cjs');
const generate = ['--generate', '--confirmed-hard-limit'];
const verify = async () => {};
const usage = {input_tokens: 8000, output_tokens: 500};
const result = {suggestions: [{term: 'Sample', raw: 'excluded'}]};

function fake() {
  let doc;
  let writes = 0;
  return {
    read: async () => structuredClone(doc),
    async write(state, expected) {
      assert.equal(expected, doc?.version);
      const version = String(++writes);
      doc = {version, state: structuredClone(state)};
      return version;
    },
    key: async () => 'dummy',
  };
}

test('budget initialization is create only and never touches a key', async () => {
  const requests = [];
  const db = storage('dummy', async (url, options) => {
    requests.push(url);
    assert.equal(options.redirect, 'error');
    if (!options.body) return new Response(null, {status: 404});
    assert.equal(
      JSON.parse(JSON.parse(options.body).fields.ledger.stringValue).limitCents,
      2500,
    );
    return Response.json({updateTime: 'test'});
  });
  const status = await run(['--init-budget'], db);
  assert.equal(status.spentCents, 0);
  assert.deepEqual(requests, [
    'https://firestore.googleapis.com/v1/projects/task-thread-e8aad/databases/(default)/documents/evidenceLimits/astra-launch',
    requests[0] + '?currentDocument.exists=false',
  ]);
  await assert.rejects(run(['--generate'], db));
  assert.equal(requests.length, 2);
});

test('stale Firestore writes fail closed without retries', async () => {
  let calls = 0;
  const db = storage('dummy', async (url, options) => {
    calls++;
    assert.equal(options.method, 'PATCH');
    assert.ok(url.endsWith('?currentDocument.updateTime=20%3A18'));
    return new Response(null, {status: 409});
  });
  await assert.rejects(db.write({}, '20:18'), /409/);
  assert.equal(calls, 1);
});

test('only the three verified samples run once, including concurrent invocations', async () => {
  const db = fake();
  await run(['--init-budget'], db);
  let calls = 0;
  async function analyze(key, media, terms) {
    calls++;
    assert.equal(key, 'dummy');
    assert.equal(media.durationMs, 9825);
    assert.ok(media.imageUrl.startsWith('data:image/png;'));
    assert.deepEqual(terms, []);
    assert.equal((await db.read()).state.pending.reserveCents, 2000);
    return {result, usage};
  }
  const workers = await Promise.allSettled([
    run(generate, db, analyze, verify),
    run(generate, db, analyze, verify),
  ]);
  assert.equal(workers.filter(w => w.status === 'fulfilled').length, 1);
  db.key = () => assert.fail('no key required for completed takes');
  const status = await run(generate, db, analyze, verify);
  assert.equal(calls, 3);
  assert.equal(status.spentCents, 3 * 19);
  assert.equal(status.pending, null);
  const state = (await db.read()).state;
  const replay = publicReplay(state);
  assert.deepEqual(
    replay.takes.map(t => t.take),
    ['A', 'B', 'C'],
  );
  assert.doesNotMatch(JSON.stringify(replay), /excluded|dummy|spentCents/);
  state.results.A.proofSha256 = 'different';
  assert.throws(() => publicReplay(state));
});

test('unknown charges and interruptions lock out subsequent attempts including init and rollover', async () => {
  for (const failure of [
    async () => ({result}),
    async () => {
      throw Error('interrupted');
    },
  ]) {
    const db = fake();
    await run(['--init-budget'], db);
    await assert.rejects(run(generate, db, failure, verify));
    const {state, version} = await db.read();
    state.month = '2020-01';
    await db.write(state, version);
    assert.equal((await run(['--init-budget'], db)).pending.take, 'A');
    await assert.rejects(run(generate, db, failure, verify), /Reconcile/);
    assert.throws(() => publicReplay(state));
  }
});

test('remaining balance is checked before secret access and provider calls', async () => {
  const db = fake();
  await run(['--init-budget'], db);
  const {state, version} = await db.read();
  state.spentCents = 501;
  await db.write(state, version);
  db.key = () => assert.fail('no key');
  await assert.rejects(run(generate, db, assert.fail, verify), /Insufficient/);
  assert.equal(estimate({input_tokens: 922000, output_tokens: 4096}), 1869);
  for (const invalid of [null, -1, 1.5, Infinity, 922001])
    assert.throws(() => estimate({...usage, input_tokens: invalid}));
});
