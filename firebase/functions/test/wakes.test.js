const test = require('node:test');
const assert = require('node:assert/strict');
const {wakeSlot, morning, evening, nightly, runWake} = require('../lib/wakes');

test('keeps 8am across both US daylight saving changes and skips a missed slot', () => {
  for (const [now, expected] of [
    ['2026-03-07T13:02Z', '2026-03-08T12:00Z'],
    ['2026-10-31T12:00Z', '2026-11-01T13:00Z'],
    ['2026-02-12T12:58Z', '2026-02-12T13:00Z'],
  ])
    assert.equal(
      wakeSlot(Date.parse(now), 'America/New_York', morning).nextRunAt,
      Date.parse(expected),
    );
  assert.equal(
    wakeSlot(Date.parse('2026-04-03T10:00Z'), 'Asia/Kathmandu', nightly)
      .nextRunAt,
    Date.parse('2026-04-03T21:15Z'),
  );
});
function harness(kind = morning, patch = {}) {
  const now = Date.parse('2026-04-03T14:01Z');
  const state = {
    enabled: true,
    id: kind,
    version: 2,
    timeZone: 'UTC',
    nextRunAt: now - 1000,
    updatedAt: 2,
    ...patch,
  };
  const results = [];
  const user = {
    collection: name => ({
      doc: id => ({
        name,
        id,
        get: async () => ({data: () => ({lines: ['a note']})}),
      }),
    }),
  };
  const ref = {
    path: 'users/owner/wakes/' + kind,
    id: kind,
    parent: {parent: user},
    get: async () => ({data: () => ({...state})}),
  };
  const db = {
    runTransaction: f =>
      f({
        get: r => r.get(),
        update: (_, v) => Object.assign(state, v),
        set: (r, v) => results.push([r, v]),
      }),
  };
  return {state, results, now, run: fn => runWake(db, ref, kind, now, fn)};
}
test('rechecks freshness, consent and leases after the query', async () => {
  for (const patch of [
    {enabled: false},
    {nextRunAt: Date.now() + 1e12},
    {leaseUntil: Date.now() + 1e12},
    {version: 1},
    {timeZone: 'invalid'},
  ]) {
    const w = harness(nightly, patch);
    await w.run(() => assert.fail());
    assert.equal(w.state.lastRunAt, undefined);
  }
});
test('morning signal advances exactly once with no model call', async () => {
  const w = harness();
  await w.run(() => assert.fail());
  assert.equal(w.state.lastRunAt, w.now);
  const before = {...w.state};
  await w.run();
  assert.deepEqual(w.state, before);
});
test('nightly summary is private, separate from core memory and deduplicated', async () => {
  const w = harness(nightly);
  await w.run(async notes => ({status: 'ready', text: notes.join('')}));
  await w.run(() => assert.fail());
  assert.equal(w.results.length, 1);
  assert.equal(w.results[0][0].name, 'wakeResults');
  assert.equal(w.results[0][1].text, 'a note');
  assert.equal(w.state.leaseUntil, null);
});
test('a disabled schedule cannot publish a late result', async () => {
  const w = harness(nightly);
  await w.run(async () => {
    w.state.enabled = false;
    return {status: 'ready'};
  });
  assert.equal(w.results.length, 0);
});
test('failed generation leaves the slot due for retry after the lease', async () => {
  const w = harness(nightly);
  await assert.rejects(
    w.run(async () => {
      throw new Error('transient');
    }),
  );
  assert.equal(w.state.lastRunAt, undefined);
  assert.ok(w.state.nextRunAt <= w.now);
  assert.ok(w.state.leaseUntil > w.now);
});

test('6pm recap runs once locally without sending any tasks to Gemini', async () => {
  const w = harness(evening, {timeZone: 'Asia/Kolkata'});
  await w.run(() => assert.fail());
  assert.equal(w.state.lastRunAt, w.now);
  assert.equal(w.state.nextRunAt, Date.parse('2026-04-04T12:30Z'));
  assert.equal(w.results.length, 0);
});
test('early recap is deferred until 6pm and follows daylight saving', async () => {
  const w = harness(evening);
  await w.run(() => assert.fail());
  assert.equal(w.state.lastRunAt, undefined);
  assert.equal(w.state.nextRunAt, Date.parse('2026-04-03T18:00Z'));
  assert.equal(
    wakeSlot(Date.parse('2026-03-07T23:00Z'), 'America/New_York', evening)
      .nextRunAt,
    Date.parse('2026-03-08T22:00Z'),
  );
});
