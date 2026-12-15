// Exercise the deployed HTTP handler with two independent Auth sessions and
// Firestore transactions. App Check attestation needs an actual Android device.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {once} = require('node:events');
const express = require('express');
const {getAppCheck} = require('firebase-admin/app-check');
const {deleteApp, getApp} = require('firebase-admin/app');
const {getAuth} = require('firebase-admin/auth');

for (const host of [
  process.env.FIRESTORE_EMULATOR_HOST,
  process.env.FIREBASE_AUTH_EMULATOR_HOST,
]) {
  assert.match(host || '', /^127\.0\.0\.1:\d+$/, 'Local emulators required');
}
process.env.GCLOUD_PROJECT = 'demo-taskthread';
const {agreementsApi, evidenceApi} = require('../lib/index');

async function post(url, body, headers = {}) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', ...headers},
    body: JSON.stringify(body),
  });
  return {status: response.status, data: await response.json()};
}

test('two owner sessions and a guest converge, even after a missed update', async t => {
  t.mock.method(getAppCheck(), 'verifyToken', async token => {
    assert.equal(token, 'test-only');
    return {appId: 'test'};
  });
  const server = express()
    .use(express.json())
    .post('/', agreementsApi)
    .post('/evidence', evidenceApi)
    .listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    await deleteApp(getApp());
  });
  await once(server, 'listening');
  const endpoint = 'http://127.0.0.1:' + server.address().port;
  const auth =
    'http://' +
    process.env.FIREBASE_AUTH_EMULATOR_HOST +
    '/identitytoolkit.googleapis.com/v1/accounts:';
  const account = {
    email: randomUUID() + '@example.invalid',
    password: randomUUID(),
    returnSecureToken: true,
  };
  const first = await post(auth + 'signUp?key=demo', account);
  const second = await post(auth + 'signInWithPassword?key=demo', account);
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  // The availability check contains no file. It must still require attestation,
  // a non-anonymous owner, a configured provider, and explicit pilot enrollment.
  const url = endpoint + '/evidence';
  const credentials = {
    Authorization: 'Bearer ' + first.data.idToken,
    'X-Firebase-AppCheck': 'test-only',
  };
  const body = {mode: 'available', ownerUid: first.data.localId};
  assert.equal(
    (await post(url, body, {Authorization: credentials.Authorization})).status,
    401,
  );
  assert.equal(
    (await post(url, body, {'X-Firebase-AppCheck': 'test-only'})).status,
    401,
  );
  assert.equal(
    (await post(url, {...body, ownerUid: 'other'}, credentials)).status,
    403,
  );
  assert.equal(
    (await post(url, {...body, guest: true}, credentials)).status,
    403,
  );
  process.env.TASKTHREAD_EVIDENCE_PROVIDER = 'openai';
  process.env.OPENAI_API_KEY = 'emulator-no-network';
  process.env.TASKTHREAD_EVIDENCE_UIDS = 'someone-else';
  assert.equal((await post(url, body, credentials)).status, 503);
  process.env.TASKTHREAD_EVIDENCE_UIDS = first.data.localId;
  assert.deepEqual(await post(url, body, credentials), {
    status: 200,
    data: {suggestions: [], provider: 'openai'},
  });
  const refusal = await post(
    url,
    {...body, mode: 'draft', video: 'private-value', consent: false},
    credentials,
  );
  assert.equal(refusal.status, 400);
  assert.equal(JSON.stringify(refusal).includes('private-value'), false);
  delete process.env.OPENAI_API_KEY;
  assert.equal((await post(url, body, credentials)).status, 503);
  process.env.TASKTHREAD_EVIDENCE_PROVIDER = 'google';
  assert.deepEqual(await post(url, body, credentials), {
    status: 200,
    data: {suggestions: [], provider: 'google'},
  });
  for (const provider of ['google', 'openai', undefined]) {
    const invalid = await post(
      url,
      {...body, mode: 'draft', provider, consent: true, video: 'private'},
      credentials,
    );
    assert.equal(invalid.status, 400);
  }
  delete process.env.TASKTHREAD_EVIDENCE_PROVIDER;
  assert.equal((await post(url, body, credentials)).status, 503);
  delete process.env.TASKTHREAD_EVIDENCE_UIDS;
  const id = randomUUID();
  const owner = (device, action, fields = {}) =>
    post(
      endpoint,
      {
        action,
        id,
        ownerUid: device.data.localId,
        ...fields,
      },
      {
        Authorization: 'Bearer ' + device.data.idToken,
        'X-Firebase-AppCheck': 'test-only',
      },
    );
  const guest = (action, fields) =>
    post(endpoint, {guest: true, action, id, ...fields});
  for (const device of [first, second]) {
    assert.deepEqual(await owner(device, 'verifyConnection'), {
      status: 200,
      data: {verified: true},
    });
  }
  assert.equal(
    (await owner(first, 'verifyConnection', {ownerUid: 'other'})).status,
    403,
  );
  assert.equal(
    (await post(endpoint, {action: 'verifyConnection'})).status,
    401,
  );
  assert.notEqual((await guest('verifyConnection')).status, 200);
  const publish = await owner(first, 'publish', {
    reviewer: 'Guest',
    terms: 'Monday',
  });
  assert.equal(publish.status, 200);
  const list = await owner(second, 'list');
  assert.equal(list.data.items[0].id, id);
  const {session} = (await guest('redeem', publish.data.invite)).data;
  assert.ok(session);
  assert.equal(
    (await guest('propose', {session, version: 1, terms: 'Tuesday'})).status,
    200,
  );
  assert.equal((await owner(first, 'confirm', {version: 1})).status, 409);
  const latest = await owner(second, 'get', {version: 1});
  assert.equal(latest.data.agreement.history[1].terms, 'Tuesday');
  assert.equal((await owner(second, 'confirm', {version: 2})).status, 200);
  const refreshed = await owner(first, 'get');
  const shared = await guest('read', {session, version: 2});
  assert.deepEqual(
    shared.data.agreement.history,
    refreshed.data.agreement.history,
  );
  assert.ok(shared.data.agreement.history[1].confirmedAt);
  const at = Date.now() + 60000;
  const offset = new Date(at).getUTCHours() - 12;
  const timeZone = offset
    ? 'Etc/GMT' + (offset > 0 ? '+' : '') + offset
    : 'UTC';
  const planned = await owner(first, 'scheduleReminder', {
    version: 3,
    at,
    timeZone,
    reminderVersion: 0,
  });
  assert.equal(planned.status, 200);
  const reminderId = planned.data.agreement.reminder.id;
  assert.equal(
    (await owner(second, 'get')).data.agreement.reminder.id,
    reminderId,
  );
  assert.equal(
    (await guest('claimReminder', {session, reminderId})).status,
    403,
  );
  assert.deepEqual((await owner(first, 'claimReminder', {reminderId})).data, {
    notify: false,
    retry: true,
  });
  assert.equal(
    (await owner(second, 'pauseReminder', {version: 3, reminderVersion: 1}))
      .status,
    200,
  );
  assert.deepEqual((await owner(first, 'claimReminder', {reminderId})).data, {
    notify: false,
  });
  assert.equal((await owner(first, 'delete', {version: 3})).status, 200);
  assert.equal((await guest('read', {session, version: 3})).status, 403);
  assert.equal((await owner(second, 'get')).status, 403);
  await getAuth().deleteUser(first.data.localId);
});
