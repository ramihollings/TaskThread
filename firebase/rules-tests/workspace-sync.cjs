/* eslint-env node, es2022 */
const fs = require('fs'),
  path = require('path'),
  assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const {initializeTestEnvironment} = require('@firebase/rules-unit-testing');
const {
  doc,
  getDoc,
  getDocFromServer,
  runTransaction,
} = require('firebase/firestore');
const ts = require('typescript');
assert.match(
  process.env.FIRESTORE_EMULATOR_HOST || '',
  /^(127\.0\.0\.1|localhost):\d+$/,
);
const uid = 'emulator-owner';
// Compile isolated clients beneath the checkout so each can resolve the app's
// own packages. Android storage and native bridges are replaced on each phone.
const scratch = fs.mkdtempSync(path.join(root, '.task-thread-sync-'));
function phone(name, env) {
  const dir = path.join(scratch, name, 'services');
  for (const m of [
    '../store/WorkspaceSyncStore',
    '../api/providerConnect/sha256',
    'firebase/syncChannels',
    'interests/feed',
    'interests/snapshot',
    'interests/store',
    'vault/rows',
    'living/index',
    'living/questions',
    'connections/source',
    'notebook/collections',
    'notebook/discovery',
    'notebook/homeMap',
    'notebook/privateRecall',
    'notebook/recall',
    'notebook/threads',
    'memory/retrieval',
    'memory/types',
    'workspace/parseReminder',
    'workspace/taskDates',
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
  function stub(module, values = {}) {
    const file = path.join(dir, module + '.js');
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, '');
    Object.assign(require(file), values);
  }
  // None of these other channels should run under Notebook-only consent.
  for (const module of [
    '../store/DocumentStore',
    '../store/MeetingStore',
    '../store/WorkspaceStore',
    '../store/MemoryStore',
    '../store/ChatSessionStore',
    '../store/SkillStore',
    'documents/repository',
    'meetings/meetingFiles',
    'spaces/store',
    'firebase/chatSync',
    '../specs/NativeInterestFeed',
    '../specs/NativeKnowledgeVault',
  ])
    stub(module);
  const files = new Map();
  stub('../node_modules/@react-native-async-storage/async-storage', {
    default: {
      getItem: async k => files.get(k),
      setItem: async (k, v) => files.set(k, v),
    },
  });
  stub('../node_modules/@dr.pogodin/react-native-fs', {
    DocumentDirectoryPath: '/app',
  });
  stub('workspace/storage', {
    createWorkspaceFileStorage: key => ({
      read: async () => files.get(key),
      write: async value => files.set(key, value),
    }),
  });
  stub('../node_modules/@env', {FIREBASE_PROJECT_ID: 'demo-taskthread'});
  stub('../node_modules/react-native', {AppState: {currentState: 'active'}});
  stub('avatarPresence', {avatarPresence: {signal: () => {}}});
  stub('share/previews', {
    pruneKnotPreviews: async () => {},
    removeKnotPreview: async () => {},
  });
  const db = env
    .authenticatedContext(uid, {firebase: {sign_in_provider: 'password'}})
    .firestore();
  const account = {uid, provider: 'password'};
  const bridge = {};
  stub('firebase/firebaseNativeBridge', {firebaseNativeBridge: bridge});
  stub('../store/ThreadHubStore', {threadHubStore: {user: account}});
  let reads = 0,
    writes = 0,
    prior = null;
  bridge.getStatus = async () => ({
    initialized: true,
    currentUser: account,
    projectId: 'demo-taskthread',
  });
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
  const {interests: book} = require(path.join(dir, 'interests/store'));
  const {knowledgeThreads} = require(path.join(dir, 'notebook/threads'));
  const {workspaceSyncStore: sync} = require(
    path.join(dir, '../store/WorkspaceSyncStore'),
  );
  // Hydrated, foreground client. No periodic timer or other workspace channel.
  sync.ready = true;
  return {
    book,
    threads: () => knowledgeThreads(book.data),
    syncNotebook: async () => {
      if (!sync.enabled) await sync.toggle(uid, true, 'notebook');
      else await sync.sync();
      assert.ok(sync.enabled && sync.notebookOnly);
      assert.match(sync.notice, /^Synced at /);
    },
    async readNotebook() {
      // Inspect raw stored bytes, before the receiving parser can strip fields.
      const ref = doc(db, 'users', uid, 'syncHeads', 'interests');
      const head = (await getDocFromServer(ref)).data();
      assert.equal(head.count, 1);
      const part = (await getDocFromServer(doc(ref, 'parts', '0'))).data();
      assert.equal(part.revision, head.revision);
      return JSON.parse(Buffer.from(part.data, 'base64').toString('utf8'));
    },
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
async function notebookOnly(a, b) {
  const source = {name: 'Observatory', url: 'https://example.org/feed'};
  const story = {
    source,
    title: 'A lunar eclipse',
    url: 'https://example.org/eclipse',
    summary: 'The Moon at night.',
    image: '',
    date: 90,
  };
  const note = {
    id: 'moon',
    text: 'The Moon drives tides. #space #oceans',
    updated: 101,
  };
  const snapshot = {sources: [source], saved: [story], notes: [note]};
  await a.book.load();
  await a.book.update({
    ...snapshot,
    homePins: ['#space'],
    living: {
      history: [],
      questions: [
        {
          label: '#space',
          prompt: 'A question private to A',
          anchor: {key: 'Note:moon', updated: note.updated},
        },
      ],
    },
    autoImages: true,
    homeChecks: [{url: source.url, at: 100}],
    stories: [{...story, title: 'Unread only on A'}],
  });
  assert.deepEqual(a.book.data.homePins, ['#space']);
  assert.equal(a.book.data.living.questions.length, 1);
  const [reads, writes] = a.counts();
  await a.syncNotebook();
  assert.deepEqual(a.counts(), [reads + 1, writes + 1]);
  assert.deepEqual(await a.readNotebook(), snapshot);
  await b.syncNotebook();
  assert.deepEqual(b.book.snapshot(), snapshot);
  assert.equal(b.book.data.homePins, undefined);
  assert.equal(b.book.data.living, undefined);
  assert.equal(b.book.data.autoImages, undefined);
  assert.equal(b.book.data.homeChecks, undefined);
  assert.deepEqual(b.book.data.stories, []);
  const original = b.book.data.notes[0];
  for (const label of ['#space', '#oceans']) {
    const topic = b.threads().groups.find(group => group.label === label);
    assert.equal(topic.items[0].owner, original);
  }
  console.log(
    'PASS Notebook-only sync shares one original across topics without device preferences or unread stories',
  );

  const edited = {
    ...note,
    text: 'The Moon reflects sunlight. #space #light',
    updated: 103,
  };
  const second = {
    id: 'bird',
    text: 'Ravens remember faces. #birds',
    updated: 102,
  };
  await b.book.update({homePins: ['#oceans'], notes: [second, original]});
  assert.deepEqual(b.book.data.homePins, ['#oceans']);
  await a.book.update({notes: [edited]});
  await a.syncNotebook();
  await b.syncNotebook();
  await a.syncNotebook();
  const merged = {...snapshot, notes: [edited, second]};
  assert.deepEqual(await b.readNotebook(), merged);
  assert.deepEqual(a.book.snapshot(), merged);
  assert.deepEqual(b.book.snapshot(), merged);
  assert.deepEqual(a.book.data.homePins, ['#space']);
  assert.equal(b.book.data.homePins, undefined);
  assert.ok(!b.threads().groups.some(group => group.label === '#oceans'));
  assert.equal(
    b.threads().groups.find(group => group.label === '#light').items[0].owner,
    b.book.data.notes[0],
  );
  const before = b.counts();
  b.policy(true);
  await b.book.update({homePins: ['#birds']});
  await b.syncNotebook();
  assert.deepEqual(b.counts(), before);
  b.policy(false);
  await b.syncNotebook();
  assert.deepEqual(b.counts(), [before[0] + 1, before[1]]);
  console.log(
    'PASS Notebook edits merge across clients, rebuild links and leave a pin-only change local',
  );
}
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
    await notebookOnly(a, b);
  } finally {
    fs.rmSync(scratch, {recursive: true, force: true});
    await env?.cleanup();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
