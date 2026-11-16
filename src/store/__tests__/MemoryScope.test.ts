import {MemoryStore} from '../MemoryStore';
import {InMemoryMemoryBackend} from '../../services/memory/MemoryRepository';
import type {MemoryRuntime} from '../../services/memory/runtimeDeps';
import type {MemoryRecord} from '../../services/memory/types';
const base = {
  kind: 'fact' as const,
  title: 'Launch',
  content: 'Private launch notes',
};
const runtime = (extra: Partial<MemoryRuntime> = {}): MemoryRuntime => ({
  isBusy: () => false,
  hasDownloadedLocalModel: () => true,
  hasLoadedLocalModel: () => true,
  resolveLocalRunner: () => ({
    kind: 'local',
    complete: async () => '{"ops":[]}',
  }),
  resolveCloudRunner: () => undefined,
  getRecentLogs: () => [
    {role: 'user', text: 'I enjoy tea', createdAt: Date.now()},
  ],
  ...extra,
});

describe('durable memory scope', () => {
  it('records scope with content and does not broaden it when a source project moves or disappears', async () => {
    let project = 'alpha';
    const backend = new InMemoryMemoryBackend();
    const store = new MemoryStore(
      backend,
      runtime({resolveSourceScope: async () => `project:${project}`}),
    );
    const memory = await store.addMemory({
      ...base,
      sourceSessionId: 'conversation',
    });
    expect(memory.scope).toBe('project:alpha');
    project = 'beta';
    await store.updateMemory(memory.id, {content: 'Edited private notes'});
    const restored = new MemoryStore(backend, runtime());
    await restored.loadMemories();
    expect(restored.memories[0].scope).toBe('project:alpha');
    expect(restored.memoryIndexText).toBe('');
    expect(restored.memoryContextForChat('launch', false).sources).toEqual([]);
  });
  it('changes scope and content in the same write and retains both on failure', async () => {
    const backend = new InMemoryMemoryBackend();
    const store = new MemoryStore(backend, runtime());
    const saved = await store.addMemory({...base, scope: 'project:alpha'});
    const update = backend.update.bind(backend);
    backend.update = async () => {
      throw new Error('Disk full');
    };
    await expect(
      store.updateMemory(saved.id, {scope: 'global', content: 'Public note'}),
    ).rejects.toThrow('Disk full');
    expect(store.memories[0]).toEqual(
      expect.objectContaining({scope: 'project:alpha', content: base.content}),
    );
    expect((await backend.list())[0].scope).toBe('project:alpha');
    backend.update = update;
    await store.updateMemory(saved.id, {
      scope: 'global',
      content: 'Public note',
    });
    expect((await backend.list())[0]).toEqual(
      expect.objectContaining({scope: 'global', content: 'Public note'}),
    );
  });
  it('never creates an unscoped intermediate record if scope hydration fails', async () => {
    const backend = new InMemoryMemoryBackend();
    const store = new MemoryStore(
      backend,
      runtime({
        resolveSourceScope: async () => {
          throw new Error('Projects unavailable');
        },
      }),
    );
    await expect(
      store.addMemory({...base, sourceSessionId: 'conversation'}),
    ).rejects.toThrow('Projects unavailable');
    expect(await backend.list()).toEqual([]);
    await expect(store.addMemory({...base, scope: 'project:'})).rejects.toThrow(
      /scope/i,
    );
  });
  it('keeps scoped notes out of global prompts and refuses model edits to excluded IDs', async () => {
    const seed: MemoryRecord[] = [
      {
        ...base,
        id: 'private',
        scope: 'project:alpha',
        links: [],
        pinnedToIndex: true,
        createdAt: 1,
        updatedAt: 1,
      },
      {
        ...base,
        id: 'public',
        scope: 'global',
        content: 'Enjoys coffee',
        links: [],
        pinnedToIndex: false,
        createdAt: 1,
        updatedAt: 1,
      },
    ];
    let seenPrompt = '';
    const store = new MemoryStore(
      new InMemoryMemoryBackend(seed),
      runtime({
        getRecentLogs: () => [
          {
            role: 'user',
            text: 'Project confidential text',
            createdAt: 100,
            scope: 'project:alpha',
          },
          {role: 'user', text: 'I prefer tea', createdAt: 200, scope: 'global'},
        ],
        resolveLocalRunner: () => ({
          kind: 'local',
          complete: async prompt => {
            seenPrompt = prompt;
            return JSON.stringify({
              ops: [
                {op: 'delete', id: 'private'},
                {
                  op: 'merge',
                  ids: ['public', 'private'],
                  title: 'Merged',
                  content: 'Bad merge',
                },
                {op: 'correct', id: 'public', content: 'Enjoys tea'},
              ],
            });
          },
        }),
      }),
    );
    await store.loadMemories();
    await store.runConsolidationNow();
    expect(seenPrompt).not.toContain('Private launch notes');
    expect(seenPrompt).not.toContain('Project confidential text');
    expect(store.memories.find(item => item.id === 'private')?.content).toBe(
      base.content,
    );
    expect(store.memories.find(item => item.id === 'public')?.content).toBe(
      'Enjoys tea',
    );
  });
});

it('does not publish a partial consolidation when the atomic batch fails', async () => {
  const backend = new InMemoryMemoryBackend();
  const saved = await backend.create({...base, scope: 'global'});
  const store = new MemoryStore(
    backend,
    runtime({
      resolveLocalRunner: () => ({
        kind: 'local',
        complete: async () =>
          JSON.stringify({
            ops: [
              {op: 'correct', id: saved.id, content: 'New text'},
              {
                op: 'add',
                kind: 'fact',
                title: 'Added',
                content: 'Another note',
              },
            ],
          }),
      }),
    }),
  );
  await store.loadMemories();
  backend.applyChanges = async () => {
    throw new Error('Transaction failed');
  };
  expect((await store.runConsolidationNow()).status).toBe('failed');
  expect(await backend.list()).toEqual([saved]);
  expect(store.memories).toEqual([saved]);
});

it('validates every batch edit before committing any scope or content change', async () => {
  const backend = new InMemoryMemoryBackend();
  const saved = await backend.create({...base, scope: 'project:alpha'});
  await expect(
    backend.applyChanges([
      {
        op: 'update',
        id: saved.id,
        patch: {scope: 'global', content: 'Changed'},
      },
      {op: 'update', id: 'missing', patch: {content: 'Missing'}},
    ]),
  ).rejects.toThrow();
  expect(await backend.list()).toEqual([saved]);
});
