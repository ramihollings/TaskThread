/**
 * Lane A — routineStore tests. The WatermelonDB `database` module is replaced
 * with an in-memory fake (same technique as
 * ChatSessionRepository.pinned.test.ts); Q predicates are irrelevant to the
 * fake because the store filters by key client-side after fetch.
 */

interface FakeRecord {
  key: string;
  value: string;
  update: (mutator: (record: any) => void) => Promise<void>;
}

const mockKv = new Map<string, {key: string; value: string}>();

function mockToRecordApi(entry: {key: string; value: string}): FakeRecord {
  return {
    key: entry.key,
    value: entry.value,
    update: async mutator => {
      mutator(entry);
    },
  };
}

jest.mock('../../database', () => ({
  database: {
    write: async (callback: () => Promise<void>) => {
      await callback();
    },
    collections: {
      get: (table: string) => {
        if (table !== 'global_settings') {
          throw new Error(`unexpected table: ${table}`);
        }
        return {
          query: () => ({
            fetch: async () => [...mockKv.values()].map(mockToRecordApi),
          }),
          create: async (mutator: (record: any) => void) => {
            const record: any = {};
            mutator(record);
            mockKv.set(record.key, {key: record.key, value: record.value});
            return mockToRecordApi(mockKv.get(record.key)!);
          },
        };
      },
    },
  },
}));

// Load-bearing: requireActual after the mock above, so assertions run against
// the real store instead of an auto-mock.
const {RoutineStore} = jest.requireActual('../routineStore');
const {routineStore: _singletonCheck} = jest.requireActual('../routineStore');

import type {RoutineStep} from '../types';

const TAP: RoutineStep = {kind: 'tap', selector: {by: 'text', value: 'Search'}};
const HOME: RoutineStep = {kind: 'home'};

describe('RoutineStore', () => {
  let store: InstanceType<typeof RoutineStore>;

  beforeEach(() => {
    mockKv.clear();
    store = new RoutineStore();
  });

  it('creates a routine with generated id and timestamps', async () => {
    const created = await store.saveRoutine({name: 'Morning', steps: [TAP]});
    expect(created.id).toBeTruthy();
    expect(created.name).toBe('Morning');
    expect(created.steps).toEqual([TAP]);
    expect(created.createdAt).toBeGreaterThan(0);
    expect(created.updatedAt).toBe(created.createdAt);
  });

  it('lists routines most-recently-updated first', async () => {
    const a = await store.saveRoutine({name: 'A', steps: [HOME]});
    const b = await store.saveRoutine({name: 'B', steps: [TAP]});
    // Touch A so it becomes the most recently updated.
    await store.saveRoutine({id: a.id, name: 'A2', steps: [HOME]});
    const list = await store.listRoutines();
    expect(list.map(r => r.name)).toEqual(['A2', 'B']);
    expect(b.id).not.toBe(a.id);
  });

  it('gets a routine by id and returns null for unknown ids', async () => {
    const created = await store.saveRoutine({name: 'X', steps: [HOME]});
    expect((await store.getRoutine(created.id))?.name).toBe('X');
    expect(await store.getRoutine('nope')).toBeNull();
  });

  it('updates name and steps while keeping id and createdAt', async () => {
    const created = await store.saveRoutine({name: 'Old', steps: [HOME]});
    const updated = await store.saveRoutine({
      id: created.id,
      name: 'New',
      steps: [TAP, HOME],
    });
    expect(updated.id).toBe(created.id);
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.name).toBe('New');
    expect(updated.steps).toEqual([TAP, HOME]);
    expect(updated.updatedAt).toBeGreaterThanOrEqual(created.updatedAt);
  });

  it('deletes a routine and is a no-op for unknown ids', async () => {
    const created = await store.saveRoutine({name: 'Gone', steps: [HOME]});
    await store.deleteRoutine(created.id);
    expect(await store.listRoutines()).toEqual([]);
    await expect(store.deleteRoutine('unknown')).resolves.toBeUndefined();
  });

  it('rejects empty names', async () => {
    await expect(
      store.saveRoutine({name: '   ', steps: [HOME]}),
    ).rejects.toThrow('Routine name must not be empty');
  });

  it('rejects structurally invalid steps', async () => {
    await expect(
      store.saveRoutine({
        name: 'Bad',
        steps: [{kind: 'tap', selector: {by: 'text', value: ''}} as any],
      }),
    ).rejects.toThrow('Step 1 is invalid');
  });

  it('rejects updates to unknown ids', async () => {
    await expect(
      store.saveRoutine({id: 'missing', name: 'X', steps: [HOME]}),
    ).rejects.toThrow('Routine not found');
  });

  it('skips corrupt stored payloads instead of crashing', async () => {
    mockKv.set('taskthread.routines.v1', {
      key: 'taskthread.routines.v1',
      value: 'not-json{{',
    });
    expect(await store.listRoutines()).toEqual([]);
    // And a subsequent write heals the key.
    await store.saveRoutine({name: 'Healed', steps: [HOME]});
    expect((await store.listRoutines()).map(r => r.name)).toEqual(['Healed']);
  });

  it('persists the disclosure flag', async () => {
    expect(await store.isDisclosureAccepted()).toBe(false);
    await store.setDisclosureAccepted(true);
    expect(await store.isDisclosureAccepted()).toBe(true);
    await store.setDisclosureAccepted(false);
    expect(await store.isDisclosureAccepted()).toBe(false);
  });

  it('exports a shared singleton', () => {
    expect(_singletonCheck).toBeInstanceOf(RoutineStore);
  });
});
