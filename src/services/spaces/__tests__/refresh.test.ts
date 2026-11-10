import {SpaceStore, inMemorySpaceStorage} from '../store';
import {SpaceRefresher, isSpaceDue} from '../refresh';
import type {SpaceFetcher} from '../composioRefresh';
import type {SpaceSource} from '../types';

jest.useFakeTimers();

const flush = async () => {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
};

const gmailSource = (): SpaceSource => ({
  toolkitSlug: 'gmail',
  label: 'Gmail',
  connected: true,
  enrichmentNote: 'Refreshes from Gmail.',
});

async function seededStore() {
  const store = new SpaceStore(inMemorySpaceStorage());
  await store.load();
  const due = await store.create({
    name: 'Due Space',
    kind: 'tracker',
    description: 'track',
    source: gmailSource(),
    refreshMinutes: 60,
  });
  const manual = await store.create({
    name: 'Manual Space',
    kind: 'board',
    description: 'board',
    source: gmailSource(),
    refreshMinutes: 0,
  });
  return {store, due, manual};
}

describe('isSpaceDue', () => {
  it('is due when never refreshed, not due when manual, due after the interval', () => {
    expect(isSpaceDue({refreshMinutes: 60, lastRefreshedAt: null}, 1000)).toBe(true);
    expect(isSpaceDue({refreshMinutes: 0, lastRefreshedAt: null}, 1000)).toBe(false);
    expect(
      isSpaceDue({refreshMinutes: 60, lastRefreshedAt: 0}, 59 * 60 * 1000),
    ).toBe(false);
    expect(
      isSpaceDue({refreshMinutes: 60, lastRefreshedAt: 0}, 60 * 60 * 1000),
    ).toBe(true);
  });
});

describe('SpaceRefresher (foreground-only, timer-driven)', () => {
  it('refreshes due Spaces on start and on each tick, never manual ones', async () => {
    const {store, due, manual} = await seededStore();
    const fetcher: SpaceFetcher = jest.fn(async () => ({
      rows: [{title: 'Fresh row'}],
      note: 'Refreshed from Gmail: 1 item(s).',
    }));
    const refresher = new SpaceRefresher({store, fetcher});
    refresher.start();
    // The start() call refreshes due Spaces immediately.
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(store.getById(due.id)?.data).toEqual([{title: 'Fresh row'}]);
    expect(store.getById(manual.id)?.lastRefreshedAt).toBeNull();

    // A tick before the interval passes refreshes nothing new.
    jest.advanceTimersByTime(60 * 1000);
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);

    // After the interval, the next tick refreshes the due Space again.
    jest.advanceTimersByTime(60 * 60 * 1000);
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(2);
    refresher.stop();
  });

  it('stops ticking after stop() — no refresh when the screen is gone', async () => {
    const {store} = await seededStore();
    const fetcher: SpaceFetcher = jest.fn(async () => ({
      rows: [{title: 'x'}],
      note: 'ok',
    }));
    const refresher = new SpaceRefresher({store, fetcher});
    refresher.start();
    await flush();
    const callsAfterStart = (fetcher as jest.Mock).mock.calls.length;
    refresher.stop();
    expect(refresher.running).toBe(false);
    jest.advanceTimersByTime(24 * 60 * 60 * 1000);
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(callsAfterStart);
  });

  it('never refreshes a deleted Space, even mid-flight', async () => {
    const {store, due} = await seededStore();
    let release!: () => void;
    const pending = new Promise<void>(resolve => {
      release = resolve;
    });
    const fetcher: SpaceFetcher = jest.fn(async () => {
      await pending;
      return {rows: [{title: 'too late'}], note: 'ok'};
    });
    const refresher = new SpaceRefresher({store, fetcher});
    const run = refresher.refreshOne(due.id);
    await store.delete(due.id);
    release();
    await run;
    expect(store.getById(due.id)).toBeUndefined();
    // The deleted Space is gone from the store entirely.
    expect(store.spaces).toHaveLength(1);
  });

  it('records a plain failure note instead of throwing', async () => {
    const {store, due} = await seededStore();
    const fetcher: SpaceFetcher = jest.fn(async () => {
      throw new Error('network down');
    });
    const refresher = new SpaceRefresher({store, fetcher});
    await expect(refresher.refreshOne(due.id)).resolves.toBe(false);
    expect(store.getById(due.id)?.lastRefreshNote).toMatch(/Refresh failed/);
  });

  it('refreshOne is a no-op for an unknown id', async () => {
    const {store} = await seededStore();
    const fetcher: SpaceFetcher = jest.fn(async () => ({
      rows: [],
      note: 'ok',
    }));
    const refresher = new SpaceRefresher({store, fetcher});
    await expect(refresher.refreshOne('missing')).resolves.toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
