import {SpaceStore, inMemorySpaceStorage} from '../store';
import type {SpaceSource} from '../types';

const gmailSource = (connected = false): SpaceSource => ({
  toolkitSlug: 'gmail',
  label: 'Gmail',
  connected,
  enrichmentNote: connected
    ? 'Refreshes from Gmail.'
    : 'Connect Gmail in Settings.',
});

const makeStore = () => new SpaceStore(inMemorySpaceStorage());

describe('SpaceStore persistence', () => {
  it('creates tracker, planner, and board Spaces, pinned by default', async () => {
    const store = makeStore();
    await store.load();
    const tracker = await store.create({
      name: 'Workout Tracker',
      kind: 'tracker',
      description: 'track my workouts',
      source: gmailSource(),
    });
    const planner = await store.create({
      name: 'Meal Planner',
      kind: 'planner',
      description: "plan next week's meals",
      source: {
        toolkitSlug: 'googlecalendar',
        label: 'Google Calendar',
        connected: true,
        enrichmentNote: 'Refreshes from Google Calendar.',
      },
      refreshMinutes: 30,
    });
    const board = await store.create({
      name: 'House Move',
      kind: 'board',
      description: 'a board for the house move',
      source: {
        toolkitSlug: 'notion',
        label: 'Notion',
        connected: false,
        enrichmentNote: 'Connect Notion in Settings.',
      },
    });
    expect(store.spaces).toHaveLength(3);
    expect(tracker.pinned).toBe(true);
    expect(planner.refreshMinutes).toBe(30);
    expect(board.kind).toBe('board');
    expect(store.pinnedSpaces).toHaveLength(3);
  });

  it('persists across a reload from the same storage', async () => {
    const storage = inMemorySpaceStorage();
    const first = new SpaceStore(storage);
    await first.load();
    await first.create({
      name: 'Workout Tracker',
      kind: 'tracker',
      description: 'track my workouts',
      source: gmailSource(),
    });
    const second = new SpaceStore(storage);
    await second.load();
    expect(second.spaces).toHaveLength(1);
    expect(second.spaces[0].name).toBe('Workout Tracker');
    expect(second.spaces[0].pinned).toBe(true);
  });

  it('pins and unpins, renames, and rejects an empty rename', async () => {
    const store = makeStore();
    await store.load();
    const space = await store.create({
      name: 'Old Name',
      kind: 'tracker',
      description: 'track my workouts',
      source: gmailSource(),
    });
    await store.setPinned(space.id, false);
    expect(store.getById(space.id)?.pinned).toBe(false);
    expect(store.pinnedSpaces).toHaveLength(0);
    await store.setPinned(space.id, true);
    expect(store.pinnedSpaces).toHaveLength(1);
    await store.rename(space.id, 'New Name');
    expect(store.getById(space.id)?.name).toBe('New Name');
    expect(await store.rename(space.id, '   ')).toBeNull();
    expect(store.getById(space.id)?.name).toBe('New Name');
  });

  it('deletes a Space and reports unknown ids', async () => {
    const store = makeStore();
    await store.load();
    const space = await store.create({
      name: 'Temp',
      kind: 'board',
      description: 'a board',
      source: gmailSource(),
    });
    expect(await store.delete(space.id)).toBe(true);
    expect(store.spaces).toHaveLength(0);
    expect(await store.delete(space.id)).toBe(false);
    expect(await store.rename('missing', 'x')).toBeNull();
  });

  it('normalises refresh cadence and applies refresh results', async () => {
    const store = makeStore();
    await store.load();
    const space = await store.create({
      name: 'Planner',
      kind: 'planner',
      description: 'plan',
      source: gmailSource(),
      refreshMinutes: 999,
    });
    expect(space.refreshMinutes).toBe(1440);
    await store.setRefreshMinutes(space.id, 15);
    expect(store.getById(space.id)?.refreshMinutes).toBe(15);
    await store.applyRefresh(
      space.id,
      [{title: 'Dentist', detail: 'Tue 9am'}],
      'Refreshed from Gmail: 1 item(s).',
      123456,
    );
    const updated = store.getById(space.id);
    expect(updated?.data).toEqual([{title: 'Dentist', detail: 'Tue 9am'}]);
    expect(updated?.lastRefreshedAt).toBe(123456);
    expect(updated?.lastRefreshNote).toMatch(/Refreshed from Gmail/);
  });

  it('ignores corrupt stored payloads instead of crashing', async () => {
    const storage = inMemorySpaceStorage();
    await storage.setItem('taskthread.spaces.v1', '{not json');
    const store = new SpaceStore(storage);
    await store.load();
    expect(store.spaces).toEqual([]);
    expect(store.loaded).toBe(true);
  });
});
