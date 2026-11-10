/**
 * Tests for the WatermelonDB setup-failure fallback (diagnosis rank 3).
 *
 * Before the fix, `onSetUpError` in src/database/index.ts only logged
 * the failure: the database stayed broken for the life of the process
 * with no recovery and no signal to the rest of the app. Now a setup /
 * migration failure attempts one fresh-DB recovery
 * (`unsafeResetDatabase`: drop all tables, re-run migrations) and, when
 * no recovery is possible, marks the database degraded so the memory
 * layer degrades to off instead of retrying a dead database.
 *
 * The logic lives in `./setupHealth`, imported here directly: Jest's
 * global setup (jest/setup.ts) mocks the `src/database` directory
 * module with only `{database}`, so importing the same functions
 * through `../index` would resolve to that mock and they would be
 * undefined. `index.ts` itself is thin wiring (its
 * `handleDatabaseSetupError` is a one-line delegation to
 * `recordDatabaseSetupError` + `resetDatabaseToFresh` on the module
 * adapter) and is type-checked by tsc. The real adapter's
 * `unsafeResetDatabase` is a WatermelonDB API, not re-implemented here.
 */
import {
  __resetDatabaseHealthForTests,
  getDatabaseSetupError,
  isDatabaseDegraded,
  recordDatabaseSetupError,
  resetDatabaseToFresh,
} from '../setupHealth';
import {MemoryStore} from '../../store/MemoryStore';
import {InMemoryMemoryBackend} from '../../services/memory/MemoryRepository';

jest.mock('mobx-persist-store', () => ({
  makePersistable: jest.fn().mockReturnValue(Promise.resolve()),
}));

/** The adapter callback in index.ts, minus the module adapter. */
function simulateSetupError(
  error: unknown,
  adapter: unknown = {},
): void {
  recordDatabaseSetupError(error, () => resetDatabaseToFresh(adapter));
}

describe('database setup-failure fallback', () => {
  beforeEach(() => {
    __resetDatabaseHealthForTests();
  });

  afterEach(() => {
    __resetDatabaseHealthForTests();
  });

  it('resetDatabaseToFresh returns false when the adapter offers no reset', async () => {
    await expect(resetDatabaseToFresh({})).resolves.toBe(false);
    await expect(resetDatabaseToFresh(undefined)).resolves.toBe(false);
  });

  it('resetDatabaseToFresh runs unsafeResetDatabase when the adapter offers it', async () => {
    const unsafeResetDatabase = jest.fn().mockResolvedValue(undefined);
    await expect(
      resetDatabaseToFresh({unsafeResetDatabase}),
    ).resolves.toBe(true);
    expect(unsafeResetDatabase).toHaveBeenCalledTimes(1);
  });

  it('resetDatabaseToFresh propagates a reset failure instead of hiding it', async () => {
    const unsafeResetDatabase = jest
      .fn()
      .mockRejectedValue(new Error('reset failed'));
    await expect(
      resetDatabaseToFresh({unsafeResetDatabase}),
    ).rejects.toThrow('reset failed');
  });

  it('a setup error marks the database degraded instead of throwing', () => {
    // The Jest SQLiteAdapter mock offers no unsafeResetDatabase, so no
    // fresh-DB recovery is possible here and the degraded flag must stay.
    expect(() =>
      simulateSetupError(new Error('migration failed')),
    ).not.toThrow();
    expect(isDatabaseDegraded()).toBe(true);
    expect(getDatabaseSetupError()?.message).toBe('migration failed');
  });

  it('a setup error clears the degraded flag when the fresh-DB reset succeeds', async () => {
    const unsafeResetDatabase = jest.fn().mockResolvedValue(undefined);
    simulateSetupError(new Error('migration failed'), {
      unsafeResetDatabase,
    });
    expect(isDatabaseDegraded()).toBe(true);
    // The recovery runs fire-and-forget; let the promise chain settle.
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(unsafeResetDatabase).toHaveBeenCalledTimes(1);
    expect(isDatabaseDegraded()).toBe(false);
    expect(getDatabaseSetupError()).toBeNull();
  });

  it('memory degrades to off (empty, loaded) when the database is degraded', async () => {
    simulateSetupError(new Error('migration failed'));
    expect(isDatabaseDegraded()).toBe(true);

    const list = jest.fn().mockRejectedValue(new Error('db dead'));
    const store = new MemoryStore({list} as any);
    await store.loadMemories();

    // Never retried the dead database; memory is off, not crashing.
    expect(list).not.toHaveBeenCalled();
    expect(store.memories).toEqual([]);
    expect(store.loaded).toBe(true);
  });

  it('memory loads normally once the database is healthy again', async () => {
    const seed = [
      {
        id: 'm1',
        kind: 'fact' as const,
        title: 'City',
        content: 'Lives in Berlin.',
        links: [],
        pinnedToIndex: false,
        createdAt: 1,
        updatedAt: 1,
      },
    ];
    const store = new MemoryStore(new InMemoryMemoryBackend(seed));
    await store.loadMemories();
    expect(store.loaded).toBe(true);
    expect(store.memories).toHaveLength(1);
    expect(store.memories[0].title).toBe('City');
  });
});
