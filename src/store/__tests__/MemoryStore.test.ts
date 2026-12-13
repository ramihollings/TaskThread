import {MemoryStore} from '../MemoryStore';
import {InMemoryMemoryBackend} from '../../services/memory/MemoryRepository';
import type {MemoryRuntime} from '../../services/memory/runtimeDeps';
import type {SessionLogEntry} from '../../services/memory/consolidation';

jest.mock('mobx-persist-store', () => ({
  makePersistable: jest.fn().mockReturnValue(Promise.resolve()),
}));

function idleRuntime(overrides: Partial<MemoryRuntime> = {}): MemoryRuntime {
  const logs: SessionLogEntry[] = [
    {role: 'user', text: 'I moved to Lisbon.', createdAt: 2000},
  ];
  return {
    isBusy: () => false,
    hasDownloadedLocalModel: () => true,
    hasLoadedLocalModel: () => true,
    resolveLocalRunner: () => ({
      kind: 'local',
      complete: jest
        .fn()
        .mockResolvedValue(
          '{"ops": [{"op": "add", "kind": "fact", "title": "City", "content": "Lives in Lisbon."}]}',
        ),
    }),
    resolveCloudRunner: () => undefined,
    getRecentLogs: () => logs,
    ...overrides,
  };
}

describe('MemoryStore', () => {
  it('keeps cloud chat permission separate from consolidation and local access', async () => {
    const store = new MemoryStore(new InMemoryMemoryBackend(), idleRuntime());
    await store.loadMemories();
    await store.addMemory({
      kind: 'fact',
      title: 'Secret',
      content: 'Private note',
      pinnedToIndex: true,
    });
    store.setCloudConsolidationEnabled(true);
    expect(store.cloudChatMemoryEnabled).toBe(false);
    expect(store.memoryIndexForChat(false)).toContain('Secret');
    expect(store.memoryIndexForChat(true)).toBe('');
    store.setCloudChatMemoryEnabled(true);
    expect(store.memoryIndexForChat(true)).toContain('Secret');
    store.setCloudChatMemoryEnabled(false);
    expect(store.memoryIndexForChat(true)).toBe('');
  });
  it('loads memories from the backend', async () => {
    const store = new MemoryStore(
      new InMemoryMemoryBackend([
        {
          id: 'm1',
          kind: 'fact',
          title: 'City',
          content: 'Lives in Berlin.',
          links: [],
          pinnedToIndex: false,
          createdAt: 1,
          updatedAt: 1,
        },
      ]),
      idleRuntime(),
    );
    await store.loadMemories();
    expect(store.loaded).toBe(true);
    expect(store.memories).toHaveLength(1);
    expect(store.memories[0].title).toBe('City');
  });

  describe('CRUD', () => {
    it('creates, reads, updates and deletes a memory', async () => {
      const store = new MemoryStore(new InMemoryMemoryBackend(), idleRuntime());
      await store.loadMemories();

      const created = await store.addMemory({
        kind: 'preference',
        title: 'Coffee',
        content: 'Likes black coffee.',
      });
      expect(store.memories).toHaveLength(1);
      expect(created.title).toBe('Coffee');

      const updated = await store.updateMemory(created.id, {
        content: 'Likes black coffee, no sugar.',
      });
      expect(updated.content).toBe('Likes black coffee, no sugar.');
      expect(store.memories[0].content).toBe('Likes black coffee, no sugar.');

      await store.deleteMemory(created.id);
      expect(store.memories).toHaveLength(0);
    });

    it('rejects a memory with no title or no text', async () => {
      const store = new MemoryStore(new InMemoryMemoryBackend(), idleRuntime());
      await expect(
        store.addMemory({kind: 'fact', title: '  ', content: 'x'}),
      ).rejects.toThrow(/title and text/);
      await expect(
        store.addMemory({kind: 'fact', title: 'T', content: '   '}),
      ).rejects.toThrow(/title and text/);
      expect(store.memories).toHaveLength(0);
    });

    it('rejects an update that empties the title', async () => {
      const store = new MemoryStore(new InMemoryMemoryBackend(), idleRuntime());
      const created = await store.addMemory({
        kind: 'fact',
        title: 'City',
        content: 'Lives in Berlin.',
      });
      await expect(
        store.updateMemory(created.id, {title: ' '}),
      ).rejects.toThrow(/title/);
    });
  });

  describe('always-loaded index', () => {
    it('builds the index from stored memories', async () => {
      const store = new MemoryStore(new InMemoryMemoryBackend(), idleRuntime());
      await store.addMemory({
        kind: 'preference',
        title: 'Coffee',
        content: 'Likes black coffee.',
        pinnedToIndex: true,
      });
      expect(store.memoryIndexText).toContain('Coffee');
      expect(store.memoryIndexText).toContain('Likes black coffee.');
    });

    it('drops a deleted memory from the index', async () => {
      const store = new MemoryStore(new InMemoryMemoryBackend(), idleRuntime());
      const created = await store.addMemory({
        kind: 'fact',
        title: 'City',
        content: 'Lives in Berlin.',
      });
      expect(store.memoryIndexText).toContain('Berlin');
      await store.deleteMemory(created.id);
      expect(store.memoryIndexText).toBe('');
    });

    it('updates and prunes cached retrieval tokens across edits, deletes, reloads, and consolidation', async () => {
      const backend = new InMemoryMemoryBackend();
      let forgetId = '';
      const store = new MemoryStore(
        backend,
        idleRuntime({
          resolveLocalRunner: () => ({
            kind: 'local',
            complete: jest
              .fn()
              .mockImplementation(async () =>
                JSON.stringify({ops: [{op: 'delete', id: forgetId}]}),
              ),
          }),
        }),
      );
      await store.loadMemories();

      const kept = await store.addMemory({
        kind: 'fact',
        title: 'Travel',
        content: 'Prefers trains.',
      });
      const removed = await store.addMemory({
        kind: 'fact',
        title: 'Coffee',
        content: 'Drinks espresso.',
      });
      const forgotten = await store.addMemory({
        kind: 'fact',
        title: 'Obsolete',
        content: 'Old project note.',
      });
      forgetId = forgotten.id;

      expect(
        store.memoryContextForChat('trains', false).sources.map(s => s.id),
      ).toEqual([kept.id]);
      const cache = (store as unknown as {tokenCache: Map<string, unknown>})
        .tokenCache;
      expect(cache.has(kept.id)).toBe(true);
      expect(cache.has(removed.id)).toBe(true);
      expect(cache.has(forgotten.id)).toBe(true);

      await store.updateMemory(kept.id, {content: 'Prefers ferries.'});
      expect(store.memoryContextForChat('trains', false).sources).toEqual([]);
      expect(
        store.memoryContextForChat('ferries', false).sources.map(s => s.id),
      ).toEqual([kept.id]);

      await store.deleteMemory(removed.id);
      expect(cache.has(removed.id)).toBe(false);
      expect(store.memoryContextForChat('espresso', false).sources).toEqual([]);

      const outcome = await store.runConsolidationNow();
      expect(outcome.status).toBe('ran');
      expect(cache.has(forgotten.id)).toBe(false);
      expect(cache.has(kept.id)).toBe(true);

      // Simulate external removal and reload
      await backend.delete(kept.id);
      await store.loadMemories();
      expect(cache.has(kept.id)).toBe(false);
    });
  });

  describe('defaults: on-device only', () => {
    it('defaults consolidation on and cloud consolidation off', () => {
      const store = new MemoryStore(new InMemoryMemoryBackend(), idleRuntime());
      expect(store.consolidationEnabled).toBe(true);
      expect(store.cloudConsolidationEnabled).toBe(false);
    });

    it('says plainly when no local model is downloaded', () => {
      const store = new MemoryStore(
        new InMemoryMemoryBackend(),
        idleRuntime({hasDownloadedLocalModel: () => false}),
      );
      expect(store.localModelNote).toMatch(/No local model is downloaded/);
    });
  });

  describe('runConsolidationNow', () => {
    it('applies the model ops and records the run', async () => {
      const store = new MemoryStore(new InMemoryMemoryBackend(), idleRuntime());
      const outcome = await store.runConsolidationNow();
      expect(outcome.status).toBe('ran');
      expect(store.memories).toHaveLength(1);
      expect(store.memories[0].title).toBe('City');
      expect(store.lastConsolidationAt).not.toBeNull();
      expect(store.lastConsolidationNote).toMatch(/on-device/i);
    });

    it('corrects a wrong note via consolidation', async () => {
      const backend = new InMemoryMemoryBackend([
        {
          id: 'm1',
          kind: 'fact',
          title: 'City',
          content: 'Lives in Berlin.',
          links: [],
          pinnedToIndex: false,
          createdAt: 1,
          updatedAt: 1,
        },
      ]);
      const store = new MemoryStore(
        backend,
        idleRuntime({
          resolveLocalRunner: () => ({
            kind: 'local',
            complete: jest
              .fn()
              .mockResolvedValue(
                '{"ops": [{"op": "correct", "id": "m1", "content": "Lives in Lisbon."}]}',
              ),
          }),
        }),
      );
      await store.loadMemories();
      const outcome = await store.runConsolidationNow();
      expect(outcome.status).toBe('ran');
      expect(store.memories).toHaveLength(1);
      expect(store.memories[0].content).toBe('Lives in Lisbon.');
    });

    it('does not run mid-turn and records the skip note', async () => {
      const store = new MemoryStore(
        new InMemoryMemoryBackend(),
        idleRuntime({isBusy: () => true}),
      );
      const outcome = await store.runConsolidationNow();
      expect(outcome.status).toBe('skipped');
      expect(store.memories).toHaveLength(0);
      expect(store.lastConsolidationNote).toMatch(/chat was in progress/);
      expect(store.lastConsolidationAt).toBeNull();
    });

    it('does not run when no local model is downloaded', async () => {
      const store = new MemoryStore(
        new InMemoryMemoryBackend(),
        idleRuntime({
          hasDownloadedLocalModel: () => false,
          hasLoadedLocalModel: () => false,
        }),
      );
      const outcome = await store.runConsolidationNow();
      expect(outcome.status).toBe('skipped');
      if (outcome.status === 'skipped') {
        expect(outcome.reason).toBe('no-local-model-downloaded');
      }
      expect(store.lastConsolidationNote).toMatch(
        /no local model is downloaded/i,
      );
    });
  });

  describe('idle scheduler', () => {
    it('does not consolidate while busy, then runs once idle long enough', async () => {
      jest.useFakeTimers();
      try {
        let busy = true;
        const store = new MemoryStore(
          new InMemoryMemoryBackend(),
          idleRuntime({isBusy: () => busy}),
        );
        store.startIdleScheduler();
        await jest.advanceTimersByTimeAsync(61_000);
        expect(store.memories).toHaveLength(0);

        busy = false;
        await jest.advanceTimersByTimeAsync(5 * 61_000);
        expect(store.memories).toHaveLength(1);
        expect(store.memories[0].title).toBe('City');
        store.stopIdleScheduler();
      } finally {
        jest.useRealTimers();
      }
    });

    it('start/stop is idempotent and safe', () => {
      const store = new MemoryStore(new InMemoryMemoryBackend(), idleRuntime());
      store.startIdleScheduler();
      store.startIdleScheduler();
      store.stopIdleScheduler();
      store.stopIdleScheduler();
    });
  });
});

it('keeps memory IDs, links and scope across devices without trusting remote timestamps', async () => {
  const a = new MemoryStore(new InMemoryMemoryBackend(), idleRuntime());
  const b = new MemoryStore(new InMemoryMemoryBackend(), idleRuntime());
  const m = await a.addMemory({
    title: 'Research',
    content: 'private',
    kind: 'page',
    links: ['linked'],
    scope: 'project:abc',
  });
  const data = await a.syncSnapshot();
  await b.applySync('[]', data, () => {});
  expect(await b.syncSnapshot()).toEqual(data);
  expect(b.memories[0].id).toBe(m.id);
  await b.applySync(JSON.stringify(data), [], () => {});
  expect(await b.syncSnapshot()).toEqual([]);
});
