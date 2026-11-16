import {WorkspaceStore} from '../../../store/WorkspaceStore';
import {parseWorkspaceSnapshot} from '../types';
import type {WorkspaceStorage} from '../storage';

function storageHarness() {
  let value: string | null = null;
  let fail = false;
  const storage: WorkspaceStorage = {
    read: async () => value,
    write: async next => {
      if (fail) {
        throw new Error('Storage full');
      }
      value = next;
    },
  };
  return {
    storage,
    raw: () => value,
    setRaw: (raw: string) => {
      value = raw;
    },
    failWrites: (next: boolean) => {
      fail = next;
    },
  };
}

describe('local workspace', () => {
  it('serializes mutations started before hydration and restores stable identities', async () => {
    const disk = storageHarness();
    const store = new WorkspaceStore(disk.storage);
    const [a, b] = await Promise.all([
      store.createProject({name: 'Launch'}),
      store.createProject({name: 'Home'}),
    ]);
    await Promise.all([
      store.addTask({title: 'Write listing', projectId: a.id}),
      store.addTask({title: 'Buy shelves', projectId: b.id}),
      store.setActiveProject(a.id),
    ]);
    const restored = new WorkspaceStore(disk.storage);
    await restored.load();
    expect(restored.projects.map(item => item.id)).toEqual([a.id, b.id]);
    expect(restored.tasks.map(item => item.title)).toEqual([
      'Write listing',
      'Buy shelves',
    ]);
    expect(restored.activeProjectId).toBe(a.id);
  });

  it('keeps committed memory and disk unchanged when saving fails, then permits retry', async () => {
    const disk = storageHarness();
    const store = new WorkspaceStore(disk.storage);
    const project = await store.createProject({name: 'Original'});
    const before = disk.raw();
    disk.failWrites(true);
    await expect(
      store.updateProject(project.id, {name: 'Unsaved'}),
    ).rejects.toThrow('Storage full');
    expect(store.projects[0].name).toBe('Original');
    expect(disk.raw()).toBe(before);
    expect(store.error).toContain('Storage full');
    disk.failWrites(false);
    await store.updateProject(project.id, {name: 'Saved'});
    expect(store.projects[0].name).toBe('Saved');
    expect(store.error).toBeNull();
  });

  it('moves resource membership without duplicating it and never deletes source content', async () => {
    const disk = storageHarness();
    const store = new WorkspaceStore(disk.storage);
    const a = await store.createProject({name: 'A'});
    const b = await store.createProject({name: 'B'});
    const source = {
      kind: 'meeting' as const,
      id: 'meeting-1',
      title: 'Planning',
    };
    await store.linkResource(a.id, source);
    await store.linkResource(b.id, source);
    expect(store.getProjectResources(a.id)).toEqual([]);
    expect(store.projectForResource('meeting', source.id)?.id).toBe(b.id);
    const task = await store.addTask({
      title: 'Send notes',
      projectId: b.id,
      source,
    });
    await store.setActiveProject(b.id);
    await store.removeProject(b.id);
    expect(store.activeProjectId).toBeNull();
    expect(store.tasks.find(item => item.id === task.id)).toMatchObject({
      projectId: null,
      source,
    });
    expect(store.projectForResource('meeting', source.id)).toBeUndefined();
    expect(store.projects.map(item => item.id)).toEqual([a.id]);
  });

  it('deduplicates repeated action handoff but keeps distinct actions from one meeting', async () => {
    const store = new WorkspaceStore(storageHarness().storage);
    const source = {
      kind: 'meeting' as const,
      id: 'meeting-1',
      title: 'Planning',
    };
    const first = await store.addTask({title: 'Send notes', source});
    const repeated = await store.addTask({title: ' send   NOTES ', source});
    await store.addTask({title: 'Book room', source});
    expect(repeated.id).toBe(first.id);
    expect(store.tasks).toHaveLength(2);
    const identified = await store.addTask({
      title: 'Draft agenda',
      source,
      sourceActionId: 'action-1',
    });
    const edited = await store.addTask({
      title: 'Draft the revised agenda',
      source,
      sourceActionId: 'action-1',
    });
    expect(edited.id).toBe(identified.id);
    // Manual tasks have no external handoff identity and can repeat.
    await store.addTask({title: 'Water plants'});
    await store.addTask({title: 'Water plants'});
    expect(store.tasks).toHaveLength(5);
  });

  it('updates task status, due date and project without changing provenance', async () => {
    const store = new WorkspaceStore(storageHarness().storage);
    const project = await store.createProject({name: 'Launch'});
    const source = {kind: 'chat' as const, id: 'chat-1', title: 'Ideas'};
    const task = await store.addTask({title: 'Review', source});
    const dueAt = new Date(2027, 0, 10).getTime();
    await store.updateTask(task.id, {
      title: 'Review draft',
      projectId: project.id,
      status: 'done',
      dueAt,
    });
    expect(store.tasks[0]).toMatchObject({
      id: task.id,
      title: 'Review draft',
      status: 'done',
      projectId: project.id,
      dueAt,
      source,
    });
    expect(store.tasks[0].completedAt).toEqual(expect.any(Number));
    await store.updateTask(task.id, {status: 'doing', dueAt: null});
    expect(store.tasks[0].completedAt).toBeNull();
    await store.removeTask(task.id);
    expect(store.tasks).toEqual([]);
  });

  it('fails closed on corrupt or unknown-schema storage and does not overwrite it', async () => {
    const disk = storageHarness();
    disk.setRaw('{broken');
    const store = new WorkspaceStore(disk.storage);
    await expect(store.load()).rejects.toThrow(/retained/);
    await expect(store.createProject({name: 'New'})).rejects.toThrow(
      /retained/,
    );
    expect(disk.raw()).toBe('{broken');
    expect(store.loaded).toBe(false);
    disk.setRaw(
      JSON.stringify({
        version: 99,
        projects: [],
        tasks: [],
        resources: [],
        activity: [],
        activeProjectId: null,
      }),
    );
    await expect(store.load()).rejects.toThrow(/retained/);
  });

  it('rejects malformed project references, overlong text, nonfinite dates and invalid statuses', async () => {
    const store = new WorkspaceStore(storageHarness().storage);
    await expect(store.createProject({name: ' '})).rejects.toThrow();
    await expect(
      store.createProject({name: 'x'.repeat(161)}),
    ).rejects.toThrow();
    await expect(
      store.addTask({title: 'Task', projectId: '../missing'}),
    ).rejects.toThrow();
    await expect(store.addTask({title: 'Task', dueAt: NaN})).rejects.toThrow();
    const task = await store.addTask({title: 'Task'});
    await expect(
      store.updateTask(task.id, {status: 'bad' as any}),
    ).rejects.toThrow();
    const snapshot = JSON.parse(
      JSON.stringify({
        version: 1,
        projects: [],
        tasks: store.tasks,
        resources: [],
        activity: [],
        activeProjectId: null,
      }),
    );
    snapshot.tasks[0].projectId = 'missing';
    expect(() => parseWorkspaceSnapshot(JSON.stringify(snapshot))).toThrow(
      /retained/,
    );
  });
});
