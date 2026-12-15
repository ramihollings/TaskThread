// Exercise real transactions. Never use a deployed project.
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {test, after} = require('node:test');
if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) {
  throw Error('Run against the local Firestore emulator');
}
const {initializeApp, deleteApp} = require('firebase-admin/app');
const {getFirestore} = require('firebase-admin/firestore');
const {agreementRequest} = require('../lib/agreements');
const app = initializeApp({projectId: 'demo-taskthread'});
const db = getFirestore(app);
after(() => deleteApp(app));
const denied = {status: 403},
  stale = {status: 409};
async function setup() {
  const id = randomUUID(),
    uid = randomUUID();
  const owner = (action, version, fields = {}) =>
    agreementRequest(db, uid, {id, action, version, ...fields});
  const guest = (action, session, version, fields = {}) =>
    agreementRequest(db, null, {id, action, session, version, ...fields});
  const {invite} = await owner('publish', 0, {
    reviewer: 'David',
    terms: 'Cabinets\nKeep counters',
    notes: 'private',
  });
  const redeem = (fields = invite) => guest('redeem', null, 0, fields);
  return {owner, guest, redeem, invite, uid, id};
}

test('link alone cannot read terms, attempts lock persistently, expiry and rotation revoke credentials', async () => {
  const {owner, guest, redeem, invite, id} = await setup();
  const ref = db.doc('agreements/' + id);
  await assert.rejects(guest('read', invite.key), denied);
  for (let i = 0; i < 5; i++) {
    await assert.rejects(redeem({...invite, code: '00000000'}), denied);
  }
  await assert.rejects(redeem(), denied);
  const expired = await owner('invite', 1);
  await ref.update({'access.until': Date.now() - 1});
  await assert.rejects(redeem(expired.invite), denied);
  const next = await owner('invite', 2);
  const {session} = await redeem(next.invite);
  await assert.rejects(redeem(next.invite), denied);
  assert.ok((await guest('read', session)).agreement);
  const last = await owner('invite', 3);
  await assert.rejects(guest('read', session), denied);
  const active = await redeem(last.invite);
  await owner('revoke', 4);
  await assert.rejects(guest('read', active.session), denied);
  await owner('delete', 5);
  assert.equal((await ref.get()).exists, false);
});

test('guest edits require fresh owner confirmation, delivery findings and explicit closure', async () => {
  const {owner, guest, redeem, uid, id} = await setup();
  const {session, agreement} = await redeem();
  assert.equal((await owner('list')).items.length, 1);
  assert.equal(
    (await agreementRequest(db, 'outsider', {action: 'list'})).items.length,
    0,
  );
  await assert.rejects(
    agreementRequest(db, 'outsider', {id, action: 'revoke', version: 1}),
    denied,
  );
  const stored = JSON.stringify(
    (await db.doc('agreements/' + id).get()).data(),
  );
  assert.ok(!stored.includes('private') && !stored.includes(session));
  assert.ok(
    !JSON.stringify(agreement).includes(uid) && !('accessUntil' in agreement),
  );
  for (const action of [
    'delete',
    'invite',
    'revoke',
    'check',
    'close',
    'publish',
    'list',
  ]) {
    await assert.rejects(guest(action, session, 1), denied);
  }
  await assert.rejects(owner('confirm', 1), stale);
  const edited = await guest('propose', session, 1, {
    terms: 'Cabinets by Jan 17\nKeep counters',
  });
  assert.equal(edited.agreement.history.length, 2);
  await assert.rejects(guest('confirm', session, 2), stale);
  await assert.rejects(owner('confirm', 1), stale);
  const pair = await Promise.allSettled([
    owner('confirm', 2),
    owner('confirm', 2),
  ]);
  assert.equal(pair.filter(r => r.status === 'fulfilled').length, 1);
  await assert.rejects(owner('close', 3), stale);
  const evidence = 'Delivery photo 2';
  await assert.rejects(owner('check', 3, {evidence, findings: ['Matched']}), {
    status: 400,
  });
  await owner('check', 3, {
    evidence,
    findings: ['Matched', 'Needs clarification'],
  });
  await assert.rejects(owner('close', 4), stale);
  await owner('check', 4, {
    evidence: 'New photo',
    findings: ['Matched', 'Matched'],
  });
  const closed = await owner('close', 5);
  assert.ok(closed.agreement.closedAt);
  await assert.rejects(guest('propose', session, 6, {terms: 'No'}), stale);
  await owner('reopen', 6);
  await owner('propose', 7, {terms: 'New terms'});
  await guest('confirm', session, 8);
  await assert.rejects(owner('close', 9), stale);
  assert.equal((await guest('read', session)).agreement.history.length, 3);
  await owner('delete', 9);
});

test('declining ends access and leaves the proposal unconfirmed', async () => {
  const {owner, guest, redeem} = await setup();
  const {session} = await redeem();
  const {agreement} = await guest('decline', session, 1);
  assert.ok(agreement.declinedAt && !agreement.history[0].confirmedAt);
  await assert.rejects(guest('read', session), denied);
  await assert.rejects(owner('invite', 2), stale);
  await owner('delete', 2);
});

test('owner pages never skip or duplicate a record and direct reads are denied', async () => {
  const {owner, id} = await setup();
  const response = await fetch(
    `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/demo-taskthread/databases/(default)/documents/agreements/${id}`,
  );
  assert.equal(response.status, 403);
  const ids = [id, ...Array.from({length: 10}, () => randomUUID())];
  await Promise.all(
    ids.slice(1).map(nextId =>
      owner('publish', 0, {
        id: nextId,
        reviewer: 'David',
        terms: 'Check the counters',
      }),
    ),
  );
  const page = await owner('list');
  assert.equal(page.items.length, 10);
  const more = await owner('list', 0, {after: page.after});
  assert.equal(more.after, undefined);
  assert.deepEqual(
    [...page.items, ...more.items].map(a => a.id).sort(),
    ids.sort(),
  );
  await Promise.all(ids.map(nextId => owner('delete', 1, {id: nextId})));
});

test('conditional reads detect redemption, revisions and revoked access', async () => {
  const {owner, guest, redeem} = await setup();
  const {agreement} = await owner('get');
  const prior = {accessUntil: agreement.accessUntil};
  assert.deepEqual(await owner('get', 1, prior), {unchanged: true});
  const {session} = await redeem();
  assert.ok(
    (await owner('get', 1, prior)).agreement.accessUntil > prior.accessUntil,
  );
  assert.deepEqual(await guest('read', session, 1), {unchanged: true});
  await owner('propose', 1, {terms: 'New date'});
  const updated = await guest('read', session, 1);
  assert.equal(updated.agreement.version, 2);
  await assert.rejects(guest('confirm', session, 1), stale);
  await owner('revoke', 2);
  await assert.rejects(guest('read', session, 3), denied);
  await owner('delete', 3);
});

test('analysis checks the current confirmed version twice and never persists media or suggestions', async t => {
  const {evidenceJob} = require('../lib/evidenceJob');
  const {owner, guest, redeem, uid, id} = await setup();
  const image =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aKcAAAAASUVORK5CYII=';
  const run = (user, version, consent = true, google = false) =>
    evidenceJob(
      db,
      user,
      {
        mode: 'check',
        provider: google ? 'google' : 'openai',
        requestId: randomUUID(),
        consent,
        id,
        version,
        image,
      },
      google
        ? {project: 'demo-taskthread', token: async () => 'synthetic'}
        : 'test',
      new AbortController().signal,
    );
  let change = false;
  const stub = t.mock.method(global, 'fetch', async (url, init) => {
    assert.equal(
      url,
      init.headers.Authorization === 'Bearer synthetic'
        ? 'https://aiplatform.googleapis.com/v1/projects/demo-taskthread/locations/global/publishers/openai/v1/responses'
        : 'https://api.openai.com/v1/responses',
    );
    assert.doesNotMatch(init.body, /private|David/);
    if (change) await owner('propose', 2, {terms: 'New instructions'});
    const suggestions = ['Cabinets', 'Keep counters'].map(term => ({
      term,
      source: term,
      location: 'Left',
      observation: 'Evidence detail',
      next: '',
      status: 'Matched',
      clear: true,
      startMs: null,
      endMs: null,
    }));
    return Response.json({
      status: 'completed',
      output: [
        {
          type: 'message',
          status: 'completed',
          content: [{type: 'output_text', text: JSON.stringify({suggestions})}],
        },
      ],
    });
  });
  await assert.rejects(run('stranger', 1), denied);
  await assert.rejects(run(uid, 1), stale);
  const {session} = await redeem();
  await guest('confirm', session, 1);
  await assert.rejects(run(uid, 1), stale);
  await assert.rejects(run(uid, 2, false), {status: 400});
  assert.equal(stub.mock.callCount(), 0);
  const result = await run(uid, 2);
  assert.equal(result.suggestions.length, 2);
  assert.deepEqual(await run(uid, 2, true, true), result);
  change = true;
  await assert.rejects(run(uid, 2, true, true), stale);
  const record = (await db.doc('agreements/' + id).get()).data();
  assert.deepEqual(record.agreement.deliveries, []);
  assert.equal(JSON.stringify(record).includes(image), false);
  assert.equal(JSON.stringify(record).includes('Evidence detail'), false);
});

test('pilot limits are atomic across instances, count failed attempts and block duplicate submissions', async () => {
  const {reserveAnalysis} = require('../lib/evidenceJob');
  const owner = randomUUID(),
    id = randomUUID();
  const limit = db.doc('evidenceLimits/pilot');
  await limit.delete();
  await reserveAnalysis(db, owner, id);
  await assert.rejects(reserveAnalysis(db, owner, id), {status: 429});
  const attempts = await Promise.allSettled(
    Array.from({length: 4}, () => reserveAnalysis(db, owner, randomUUID())),
  );
  assert.equal(attempts.filter(a => a.status === 'fulfilled').length, 2);
  for (let i = 3; i < 12; i++)
    await reserveAnalysis(db, randomUUID(), randomUUID());
  await assert.rejects(reserveAnalysis(db, randomUUID(), randomUUID()), {
    status: 429,
  });
  const doc = (await limit.get()).data();
  assert.equal(doc.runs.length, 12);
  assert.equal(JSON.stringify(doc).includes(owner), false);
});

test('the correction exchange stays on one check and a reply cannot resolve it', async () => {
  const {owner, guest, redeem} = await setup();
  const {session} = await redeem();
  await guest('confirm', session, 1);
  const fields = {check: 1, message: 'Please redo only the finish.'};
  await assert.rejects(owner('requestCorrection', 2, fields), stale);
  await owner('check', 2, {
    findings: ['Discrepancy', 'Matched'],
    evidence: 'Wrong finish',
  });
  await assert.rejects(guest('requestCorrection', session, 3, fields), denied);
  await assert.rejects(guest('reply', session, 3, fields), stale);
  await assert.rejects(
    owner('requestCorrection', 3, {...fields, check: 2}),
    stale,
  );
  await assert.rejects(
    owner('requestCorrection', 3, {...fields, message: ' '}),
    {status: 400},
  );
  await owner('requestCorrection', 3, fields);
  const current = await guest('read', session, 3);
  assert.equal(
    current.agreement.deliveries[0].correction.message,
    fields.message,
  );
  await assert.rejects(owner('reply', 4, fields), denied);
  await assert.rejects(owner('requestCorrection', 4, fields), stale);
  await guest('reply', session, 4, {check: 1, message: 'See new proof'});
  await assert.rejects(guest('reply', session, 5, fields), stale);
  await assert.rejects(owner('close', 5), stale);
  const next = await owner('check', 5, {
    findings: ['Matched', 'Matched'],
    evidence: 'New proof',
  });
  const [first, second] = next.agreement.deliveries;
  assert.equal(first.correction.reply.message, 'See new proof');
  assert.equal(first.findings[0], 'Discrepancy');
  assert.equal(second.correction, undefined);
  await assert.rejects(guest('reply', session, 6, fields), stale);
  await assert.rejects(
    owner('requestCorrection', 6, {...fields, check: 2}),
    stale,
  );
  await owner('close', 6);
});

test('a deliberate exception needs an owner and a reason, never rewrites a finding or travels to a new version', async () => {
  const {owner, guest, redeem} = await setup();
  const {session} = await redeem();
  await guest('confirm', session, 1);
  await owner('check', 2, {
    findings: ['Needs clarification', 'Matched'],
    evidence: 'Partial photo',
  });
  const exception = {
    check: 1,
    message: 'Accepting the missing photo after an in-person visit.',
  };
  await assert.rejects(guest('except', session, 3, exception), denied);
  await assert.rejects(owner('except', 3, {...exception, message: ''}), {
    status: 400,
  });
  await owner('except', 3, exception);
  await assert.rejects(owner('except', 4, exception), stale);
  const closed = await owner('close', 4);
  assert.equal(
    closed.agreement.deliveries[0].findings[0],
    'Needs clarification',
  );
  assert.equal(
    closed.agreement.deliveries[0].exception.message,
    exception.message,
  );
  await owner('reopen', 5);
  await owner('propose', 6, {terms: 'New terms'});
  await guest('confirm', session, 7);
  await assert.rejects(owner('close', 8), stale);
  await assert.rejects(owner('except', 8, exception), stale);
});

test('replays are private, bound to a check, and purged atomically on removal or deletion', async () => {
  const {owner, guest, redeem, id} = await setup();
  const {session} = await redeem();
  await guest('confirm', session, 1);
  const suggestions = ['Cabinets', 'Keep counters'].map(term => ({
    term,
    status: 'Matched',
    source: 'private quote',
    startMs: 100,
    endMs: 1900,
    location: 'left',
    observation: 'a private observation',
    next: '',
  }));
  const replay = {
    imageHash: 'a'.repeat(64),
    videoHash: 'b'.repeat(64),
    suggestions,
  };
  const fields = {
    evidence: 'Shared summary',
    findings: ['Discrepancy', 'Matched'],
    replay,
  };
  const read = () =>
    db.collection('agreements').doc(id).collection('replays').get();
  for (const bad of [
    {...replay, imageHash: 'content://file'},
    {...replay, suggestions: [suggestions[0]]},
    {...replay, suggestions: [...suggestions].reverse()},
    {
      ...replay,
      suggestions: [{...suggestions[0], startMs: 3000}, suggestions[1]],
    },
  ]) {
    await assert.rejects(
      owner('checkWithReplay', 2, {...fields, replay: bad}),
      {status: 400},
    );
  }
  assert.equal((await read()).size, 0);
  const {agreement} = await owner('checkWithReplay', 2, fields);
  assert.deepEqual(agreement.replayChecks, [1]);
  assert.equal(JSON.stringify(agreement).includes('private'), false);
  assert.equal((await read()).size, 1);
  const response = await fetch(
    `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/demo-taskthread/databases/(default)/documents/agreements/${id}/replays/1`,
  );
  assert.equal(response.status, 403);
  const shared = await guest('read', session, 2);
  assert.doesNotMatch(JSON.stringify(shared), /private|replayChecks|imageHash/);
  await assert.rejects(guest('replay', session, 3, {check: 1}), denied);
  await assert.rejects(guest('forgetReplay', session, 3, {check: 1}), denied);
  await assert.rejects(
    agreementRequest(db, 'stranger', {action: 'replay', id, check: 1}),
    denied,
  );
  const saved = await owner('replay', 3, {check: 1});
  assert.deepEqual(saved.replay, replay);
  assert.equal(agreement.deliveries[0].findings[0], 'Discrepancy');
  assert.equal(saved.replay.suggestions[0].status, 'Matched');
  await owner('checkWithReplay', 3, fields);
  await owner('forgetReplay', 4, {check: 1});
  assert.equal((await read()).size, 1);
  await assert.rejects(owner('replay', 5, {check: 1}), denied);
  const updated = await owner('get');
  assert.equal(updated.agreement.deliveries.length, 2);
  await owner('delete', 5);
  assert.equal((await read()).size, 0);
});

test('rotating a link or publishing new terms blocks old correction replies', async () => {
  const {owner, guest, redeem} = await setup();
  const {session} = await redeem();
  await guest('confirm', session, 1);
  const check = {
    evidence: 'First proof',
    findings: ['Needs clarification', 'Matched'],
  };
  const fields = {check: 1, message: 'Can you verify the finish?'};
  await owner('check', 2, check);
  await owner('requestCorrection', 3, fields);
  const {invite} = await owner('invite', 4);
  await assert.rejects(guest('reply', session, 4, fields), denied);
  const replacement = await redeem(invite);
  assert.equal(
    replacement.agreement.deliveries[0].correction.message,
    fields.message,
  );
  await owner('propose', 5, {terms: 'Confirm the finish in person'});
  await assert.rejects(guest('reply', replacement.session, 6, fields), stale);
  await guest('confirm', replacement.session, 6);
  await assert.rejects(guest('reply', replacement.session, 7, fields), stale);
  await owner('delete', 7);
});

// Choose a real zone with a fixed offset so tests work at every UTC hour.
function testTime(hour = 12) {
  const at = Date.now() + 90000;
  const offset = ((new Date(at).getUTCHours() - hour + 36) % 24) - 12;
  const timeZone = offset
    ? 'Etc/GMT' + (offset > 0 ? '+' : '') + offset
    : 'UTC';
  return {at, timeZone};
}
async function scheduled() {
  const flow = await setup();
  const {session} = await flow.redeem();
  await flow.guest('confirm', session, 1);
  const planned = await flow.owner('scheduleReminder', 2, {
    reminderVersion: 0,
    ...testTime(),
  });
  const reminderId = planned.agreement.reminder.id;
  const claim = () => flow.owner('claimReminder', undefined, {reminderId});
  const ref = db.doc('agreements/' + flow.id);
  const due = () => ref.update({'reminder.at': Date.now() - 1000});
  return {...flow, session, planned, reminderId, claim, due, ref};
}
test('an owner-only reminder is private, device-safe and released just once across competing claims', async () => {
  const {planned, guest, owner, session, id, claim, due, reminderId} =
    await scheduled();
  assert.equal(planned.agreement.version, 2);
  assert.equal(planned.agreement.reminderVersion, 1);
  const view = (await guest('read', session)).agreement;
  assert.doesNotMatch(JSON.stringify(view), /reminder/i);
  await assert.rejects(
    guest('claimReminder', session, 2, {reminderId}),
    denied,
  );
  await assert.rejects(
    agreementRequest(db, 'stranger', {action: 'claimReminder', id, reminderId}),
    denied,
  );
  assert.deepEqual(await claim(), {notify: false, retry: true});
  assert.deepEqual(
    await owner('claimReminder', 2, {reminderId: randomUUID()}),
    {notify: false},
  );
  await due();
  const results = await Promise.all([claim(), claim()]);
  assert.deepEqual(
    results.filter(x => x.notify),
    [{notify: true}],
  );
  assert.deepEqual(await claim(), {notify: false});
  const {agreement} = await owner('get', 2, {
    accessUntil: planned.agreement.accessUntil,
    reminderVersion: 1,
  });
  assert.equal(agreement.reminder.claimed, true);
  assert.ok(agreement.reminder.lastRunAt);
  assert.equal(agreement.version, 2);
  assert.deepEqual(
    await owner('get', 2, {
      accessUntil: agreement.accessUntil,
      reminderVersion: 2,
    }),
    {unchanged: true},
  );
  const snoozed = await owner('scheduleReminder', 2, {
    reminderVersion: 2,
    ...testTime(),
  });
  assert.equal(
    snoozed.agreement.reminder.lastRunAt,
    agreement.reminder.lastRunAt,
  );
  assert.equal(snoozed.agreement.reminder.claimed, undefined);
  assert.deepEqual(await claim(), {notify: false});
});
test('pause, snooze, stale edits and deletion invalidate every previously issued wake', async () => {
  const {owner, claim, due} = await scheduled();
  await owner('pauseReminder', 2, {reminderVersion: 1});
  await due();
  assert.deepEqual(await claim(), {notify: false});
  await assert.rejects(
    owner('scheduleReminder', 2, {reminderVersion: 1, ...testTime()}),
    stale,
  );
  const {agreement} = await owner('scheduleReminder', 2, {
    reminderVersion: 2,
    ...testTime(),
  });
  await due();
  assert.deepEqual(await claim(), {notify: false});
  const removed = await owner('deleteReminder', 2, {reminderVersion: 3});
  assert.equal(removed.agreement.reminder, undefined);
  assert.deepEqual(
    await owner('claimReminder', 2, {reminderId: agreement.reminder.id}),
    {notify: false},
  );
  await assert.rejects(
    owner('scheduleReminder', 2, {reminderVersion: 0, ...testTime()}),
    stale,
  );
});
test('reject invalid or unconfirmed schedules and defer quiet hours even on late delivery', async () => {
  const {owner, guest, redeem, id} = await setup();
  const fields = {...testTime(), reminderVersion: 0};
  await assert.rejects(owner('scheduleReminder', 1, fields), stale);
  const {session} = await redeem();
  await guest('confirm', session, 1);
  for (const invalid of [
    testTime(23),
    {timeZone: 'bad zone'},
    {at: Date.now() - 1000},
    {at: Date.now() + 8 * 86400000},
  ])
    await assert.rejects(
      owner('scheduleReminder', 2, {...fields, ...invalid}),
      {status: 400},
    );
  const {agreement} = await owner('scheduleReminder', 2, fields);
  const ref = db.doc('agreements/' + id);
  await ref.update({
    'reminder.at': Date.now() - 5000,
    'reminder.timeZone': testTime(2).timeZone,
  });
  assert.deepEqual(
    await owner('claimReminder', 2, {reminderId: agreement.reminder.id}),
    {notify: false, retry: true},
  );
});
test('closure, expired or replaced access, deletion and new terms suppress pending notifications', async () => {
  for (const action of [
    'revoke',
    'invite',
    'expire',
    'propose',
    'close',
    'delete',
  ]) {
    const {owner, guest, session, claim, due, ref} = await scheduled();
    await due();
    if (action === 'expire')
      await ref.update({'access.until': Date.now() - 1000});
    else if (action === 'propose')
      await guest('propose', session, 2, {terms: 'Changed terms'});
    else if (action === 'close') {
      await owner('check', 2, {
        findings: ['Matched', 'Matched'],
        evidence: 'Both present',
      });
      await owner('close', 3);
      await owner('reopen', 4);
    } else await owner(action, 2);
    if (action === 'delete') await assert.rejects(claim(), denied);
    else {
      assert.deepEqual(await claim(), {notify: false}, action);
      if (action !== 'expire')
        assert.equal((await owner('get')).agreement.reminder, undefined);
    }
  }
});
