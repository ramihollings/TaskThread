import {applyContentPolicy} from '../privacy/contentPolicy';
import {WorkspaceStore} from '../../store/WorkspaceStore';
import {firebaseNativeBridge as native} from '../firebase/firebaseNativeBridge';
import {
  mergeWorkspace,
  parseWorkspace,
  syncDataset,
  SyncConflict,
  type Resolve,
} from '../firebase/workspaceSync';
import {emptyWorkspace} from '../workspace/types';

jest.mock('../firebase/firebaseNativeBridge', () => ({
  firebaseNativeBridge: {
    getStatus: jest.fn(),
    firestoreSetDoc: jest.fn(),
    firestoreGetDoc: jest.fn(),
  },
}));
const bridge = jest.mocked(native);
let revision = 0,
  parts: string[] = [];
const memory = () => {
  let value: string | null = null;
  return {
    read: async () => value,
    write: async (raw: string) => {
      value = raw;
    },
  };
};
function phone() {
  const local = new WorkspaceStore(memory());
  const base = memory();
  const sync = (resolution?: Resolve) =>
    syncDataset(
      'owner',
      {
        channel: 'workspace',
        parse: parseWorkspace,
        merge: mergeWorkspace,
        read: () => local.syncSnapshot(),
        apply: (...args) => local.applySync(...args),
      },
      base,
      () => {},
      resolution,
    );
  return {local, sync, base};
}
beforeEach(() => {
  revision = 0;
  parts = [];
  jest.clearAllMocks();
  applyContentPolicy({hydrated: true, localOnly: false});
  bridge.getStatus.mockResolvedValue({
    initialized: true,
    currentUser: {uid: 'owner', provider: 'password'},
  } as any);
  bridge.firestoreGetDoc.mockImplementation(async (path, id) =>
    path.endsWith('/parts')
      ? {revision, data: parts[+id]}
      : revision
        ? {version: 1, revision, count: parts.length}
        : null,
  );
  bridge.firestoreSetDoc.mockImplementation(async (path, id, d) => {
    expect(path).toBe('users/owner/syncHeads');
    if (d.revision !== revision + 1) throw Error('stale');
    parts = d.parts as string[];
    revision++;
    return true;
  });
});
afterEach(() => applyContentPolicy({hydrated: false, localOnly: true}));

it('merges offline changes, propagates deletes and skips unchanged writes', async () => {
  const a = phone(),
    b = phone();
  const task = await a.local.addTask({title: 'A'});
  await a.sync();
  await b.local.addTask({title: 'B'});
  await b.sync();
  await a.sync();
  expect(a.local.tasks.map(t => t.title)).toEqual(['A', 'B']);
  await b.local.updateTask(task.id, {status: 'done'});
  await b.sync();
  await a.sync();
  expect(a.local.tasks[0].status).toBe('done');
  await a.local.removeTask(task.id);
  await a.sync();
  await b.sync();
  expect(b.local.tasks.map(t => t.title)).toEqual(['B']);
  const count = revision;
  await b.sync();
  await a.sync();
  expect(revision).toBe(count);
});
it('preserves both sides on an edit collision until a current decision', async () => {
  const a = phone(),
    b = phone();
  const t = await a.local.addTask({title: 'original'});
  await a.sync();
  await b.sync();
  await a.local.updateTask(t.id, {title: 'one'});
  await b.local.updateTask(t.id, {title: 'two'});
  await a.sync();
  const conflict = await b.sync().catch(e => e);
  expect(conflict).toBeInstanceOf(SyncConflict);
  expect(b.local.tasks[0].title).toBe('two');
  await b.sync({conflict, choice: 'remote'});
  expect(b.local.tasks[0].title).toBe('one');
});
it('rejects incomplete or stale parts without advancing the baseline', async () => {
  const a = phone(),
    b = phone();
  await a.sync();
  parts[0] = '';
  await expect(b.sync()).rejects.toThrow();
  expect(await b.base.read()).toBeNull();
  expect(revision).toBe(1);
});
it('does not dispatch with privacy enabled, an account mismatch, or an anonymous account', async () => {
  const a = phone();
  applyContentPolicy({hydrated: true, localOnly: true});
  await expect(a.sync()).rejects.toThrow();
  applyContentPolicy({hydrated: true, localOnly: false});
  for (const user of [
    {uid: 'other', provider: 'password'},
    {uid: 'owner', provider: 'anonymous'},
  ]) {
    bridge.getStatus.mockResolvedValueOnce({
      initialized: true,
      currentUser: user,
    } as any);
    await expect(a.sync()).rejects.toThrow();
  }
  expect(bridge.firestoreGetDoc).not.toHaveBeenCalled();
});
it('syncs a workspace larger than one Firestore document and restores the original title', async () => {
  const snapshot = emptyWorkspace();
  snapshot.tasks = Array.from({length: 1600}, (_, i) => ({
    id: 'id' + i,
    title: 'é'.repeat(400),
    status: 'todo',
    projectId: null,
    dueAt: null,
    createdAt: 1,
    updatedAt: 1,
    completedAt: null,
  }));
  const a = phone(),
    b = phone();
  await a.local.applySync(JSON.stringify(emptyWorkspace()), snapshot, () => {});
  await a.sync();
  expect(parts.length).toBeGreaterThan(1);
  await b.sync();
  expect(b.local.tasks[1599].title).toBe(snapshot.tasks[1599].title);
});

it('does not reuse approval for a newer conflict', async () => {
  const a = phone(),
    b = phone();
  const t = await a.local.addTask({title: 'old'});
  await a.sync();
  await b.sync();
  await b.local.updateTask(t.id, {title: 'B'});
  await a.local.updateTask(t.id, {title: 'A'});
  await a.sync();
  const conflict = await b.sync().catch(e => e);
  await a.local.updateTask(t.id, {title: 'newer'});
  await a.sync();
  await expect(b.sync({conflict, choice: 'local'})).rejects.toBeInstanceOf(
    SyncConflict,
  );
  expect(b.local.tasks[0].title).toBe('B');
});
it('keeps unsynced edits through an offline failure and retries', async () => {
  const a = phone(),
    b = phone();
  await a.local.addTask({title: 'Capture offline'});
  bridge.firestoreSetDoc.mockRejectedValueOnce(Error('offline'));
  await expect(a.sync()).rejects.toThrow('offline');
  expect(await a.base.read()).toBeNull();
  await a.sync();
  await b.sync();
  expect(b.local.tasks[0].title).toBe('Capture offline');
});

it('syncs only the Notebook and feed snapshot between two simulated phones, including a deletion and conflict', async () => {
  const storage =
    require('../workspace/storage') as typeof import('../workspace/storage');
  const {interests} =
    require('../interests/store') as typeof import('../interests/store');
  const {syncChannel} =
    require('../firebase/syncChannels') as typeof import('../firebase/syncChannels');
  const baseline = jest.spyOn(storage, 'createWorkspaceFileStorage');
  const original = {id: '1', text: 'Cabin check-in', updated: 1};
  function device() {
    const files = memory();
    let notes: (typeof original)[] = [];
    return async (edits = notes, resolution?: Resolve) => {
      baseline.mockReturnValueOnce(files);
      await interests.update({
        notes: edits,
        saved: [],
        sources: [],
        stories: [],
        autoImages: true,
      });
      await syncChannel('interests', 'owner', () => {}, resolution);
      notes = interests.snapshot().notes;
      return notes;
    };
  }
  try {
    await interests.load();
    const a = device(),
      b = device();
    await a([original]);
    expect(await b()).toEqual([original]);
    expect(revision).toBe(1);
    const changed = {...original, text: 'New arrival time', updated: 2};
    const offline = {...original, text: 'Other time', updated: 3};
    await a([changed]);
    const conflict = await b([offline]).catch(e => e);
    expect(conflict).toBeInstanceOf(SyncConflict);
    expect(await b([offline], {conflict, choice: 'remote'})).toEqual([changed]);
    await b([]);
    expect(await a()).toEqual([]);
    for (const [, channel, data] of bridge.firestoreSetDoc.mock.calls) {
      expect(channel).toBe('interests');
      const payload = JSON.parse(
        Buffer.from((data.parts as string[]).join(''), 'base64').toString(),
      );
      expect(Object.keys(payload).sort()).toEqual([
        'notes',
        'saved',
        'sources',
      ]);
    }
  } finally {
    baseline.mockRestore();
  }
});
