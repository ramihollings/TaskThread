const fs = require('fs'),
  path = require('path'),
  assert = require('node:assert/strict');
const os = require('node:os');
const root = path.resolve(__dirname, '../..');
const {initializeTestEnvironment} = require('@firebase/rules-unit-testing');
const {doc, getDoc, runTransaction} = require('firebase/firestore');
const ts = require('typescript');
assert.match(
  process.env.FIRESTORE_EMULATOR_HOST || '',
  /^(127\.0\.0\.1|localhost):\d+$/,
);
const uid = 'emulator-owner';
// Each client gets its own module state. Run the application sources directly
// through TypeScript, replacing only the Android bridge with the Firestore SDK.
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'task-thread-sync-'));
function phone(name, env) {
  const dir = path.join(scratch, name);
  for (const m of [
    'workspace/types',
    'firebase/deviceDraft',
    'firebase/workspaceSync',
    'privacy/contentPolicy',
  ]) {
    const file = path.join(dir, m + '.js');
    fs.mkdirSync(path.dirname(file), {recursive: true});
    const source = fs.readFileSync(
      path.join(root, 'src/services', m + '.ts'),
      'utf8',
    );
    fs.writeFileSync(
      file,
      ts.transpileModule(source, {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2020,
        },
      }).outputText,
    );
  }
  const bridgefile = path.join(dir, 'firebase/firebaseNativeBridge.js');
  fs.writeFileSync(bridgefile, 'exports.firebaseNativeBridge = {}');
  const db = env
    .authenticatedContext(uid, {firebase: {sign_in_provider: 'password'}})
    .firestore();
  const account = {uid, provider: 'password'};
  const bridge = require(bridgefile).firebaseNativeBridge;
  let reads = 0,
    writes = 0,
    prior = null;
  bridge.getStatus = async () => ({initialized: true, currentUser: account});
  bridge.firestoreGetDoc = async (p, id) => {
    reads++;
    return (await getDoc(doc(db, p, id))).data() || null;
  };
  // Match FirebaseBridgeModule.firestoreSetDoc for syncHeads, including stale writes.
  bridge.firestoreSetDoc = async (p, id, {revision, parts}) => {
    writes++;
    return runTransaction(db, async tx => {
      const ref = doc(db, p, id),
        prev = (await tx.get(ref)).data();
      assert.equal(revision, (prev?.revision || 0) + 1);
      tx.set(ref, {version: 1, revision, count: parts.length});
      parts.forEach((data, n) =>
        tx.set(doc(ref, 'parts', String(n)), {revision, data}),
      );
      for (let i = parts.length; i < (prev?.count || 0); i++)
        tx.delete(doc(ref, 'parts', String(i)));
      return true;
    });
  };
  const {mergeWorkspace, parseWorkspace, syncDataset} = require(
    path.join(dir, 'firebase/workspaceSync'),
  );
  const {applyContentPolicy} = require(path.join(dir, 'privacy/contentPolicy'));
  const local = {
    rows: require(path.join(dir, 'workspace/types')).emptyWorkspace(),
  };
  const channel = {
    channel: 'workspace',
    merge: mergeWorkspace,
    parse: parseWorkspace,
    read: async () => local.rows,
    apply: async (raw, data, check) => {
      check();
      assert.equal(raw, JSON.stringify(local.rows));
      local.rows = data;
    },
  };
  const storage = {
    read: async () => prior,
    write: async value => {
      prior = value;
    },
  };
  const policy = only => applyContentPolicy({hydrated: true, localOnly: only});
  policy(false);
  return {
    account,
    local,
    policy,
    counts: () => [reads, writes],
    sync: choice => syncDataset(uid, channel, storage, () => {}, choice),
  };
}
const task = (id, title) => ({
  id,
  title,
  projectId: null,
  createdAt: 101,
  updatedAt: 101,
  dueAt: null,
  status: 'todo',
  completedAt: null,
});
(async () => {
  let env;
  try {
    env = await initializeTestEnvironment({
      projectId: 'demo-taskthread',
      firestore: {
        rules: fs.readFileSync(
          path.join(root, 'firebase/firestore.rules'),
          'utf8',
        ),
      },
    });
    const a = phone('a', env),
      b = phone('b', env);
    a.local.rows.tasks.push(task('one', 'Check the logo 🌙'));
    await a.sync();
    await b.sync();
    assert.deepEqual(b.local.rows, a.local.rows);
    console.log('PASS new task across two Firestore emulator clients');
    const counts = b.counts();
    b.policy(true);
    b.local.rows.tasks.push(task('two', 'Proof tomorrow'));
    await assert.rejects(b.sync(), /Stay on this device/);
    assert.deepEqual(counts, b.counts());
    b.policy(false);
    b.account.uid = 'different';
    await assert.rejects(b.sync(), /Sign in/);
    assert.deepEqual(counts, b.counts());
    b.account.uid = uid;
    console.log(
      'PASS device-only mode and changed account prevent network reads and writes',
    );
    a.local.rows.tasks[0].title = 'Check the moon';
    await a.sync();
    await b.sync();
    await a.sync();
    assert.deepEqual(a.local.rows, b.local.rows);
    assert.equal(a.local.rows.tasks.length, 2);
    assert.equal(b.local.rows.tasks[0].title, 'Check the moon');
    console.log('PASS offline edit merged with new task after reconnect');
    a.local.rows.tasks[0].title = 'Choose moon';
    b.local.rows.tasks[0].title = 'Choose sun';
    await a.sync();
    const conflict = await b.sync().catch(err => err);
    assert.equal(conflict.channel, 'workspace');
    assert.equal(b.local.rows.tasks[0].title, 'Choose sun');
    await b.sync({conflict, choice: 'remote'});
    assert.equal(b.local.rows.tasks[0].title, 'Choose moon');
    console.log(
      'PASS concurrent edits block until explicit conflict resolution',
    );
    a.local.rows.tasks.shift();
    await a.sync();
    await b.sync();
    assert.equal(b.local.rows.tasks.length, 1);
    assert.equal(b.local.rows.tasks[0].id, 'two');
    console.log('PASS deletion reconciled with acknowledged baseline');
    const before = b.counts();
    await b.sync();
    assert.deepEqual(b.counts(), [before[0] + 1, before[1]]);
    console.log('PASS idle sync reads only the header');
  } finally {
    fs.rmSync(scratch, {recursive: true, force: true});
    await env?.cleanup();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
