const assert = require('node:assert/strict');
// Run only against disposable synthetic data in the local Firestore emulator.
if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ''))
  throw Error('Firestore emulator is required');
process.env.GCLOUD_PROJECT = 'demo-taskthread';
delete process.env.GOOGLE_API_KEY;
delete process.env.GEMINI_API_KEY;
const {deleteApp, getApp} = require('firebase-admin/app');
const {sweepWakes, dream} = require('../lib/index.js');
const db = require('firebase-admin/firestore').getFirestore();
const now = Date.now();
// Use a fixed-offset zone where all three check-ins are due. Etc/GMT
// reverses the sign, so UTC+2 is written as Etc/GMT-2.
const offset = ((new Date(now).getUTCHours() - 20 + 36) % 24) - 12;
const timeZone = 'Etc/GMT' + (offset >= 0 ? '+' : '') + offset;
async function seed(uid, id, enabled, version = 2) {
  const doc = db.doc('users/' + uid + '/wakes/' + id);
  await doc.set({
    id,
    enabled,
    version,
    timeZone,
    nextRunAt: now - 120000,
    updatedAt: now - 360000,
  });
  return doc;
}
(async () => {
  const a = await seed('one', 'wake_morning_brief', true);
  const b = await seed('two', 'wake_morning_brief', false);
  const c = await seed('three', 'wake_3am_dream', true);
  const evening = await seed('one', 'wake_evening_brief', true);
  const old = await seed('legacy', 'wake_3am_dream', true, 1);
  await Promise.all([sweepWakes.run({}), sweepWakes.run({}), dream.run({})]);
  const recap = (await evening.get()).data();
  assert.ok(recap.lastRunAt >= now && recap.nextRunAt > now);
  assert.equal(recap.leaseUntil, null);
  const first = (await a.get()).data();
  assert.ok(first.lastRunAt >= now && first.nextRunAt > now);
  await sweepWakes.run({});
  assert.equal((await a.get()).data().lastRunAt, first.lastRunAt);
  assert.equal((await evening.get()).data().lastRunAt, recap.lastRunAt);
  assert.equal((await b.get()).data().lastRunAt, undefined);
  assert.equal((await old.get()).data().enabled, false);
  assert.equal(
    (await db.doc('users/three/wakeResults/wake_3am_dream').get()).data()
      .status,
    'no-notes',
  );
  assert.ok((await c.get()).data().lastRunAt >= now);
  console.log(
    'PASS emulator morning and evening signals, concurrent claims, disabled, legacy, no-notes, repeat',
  );
})()
  .catch(e => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => deleteApp(getApp()));
