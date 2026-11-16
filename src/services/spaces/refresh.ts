/**
 * Foreground-only scheduled refresh for Spaces.
 *
 * A Space with `refreshMinutes > 0` is due when it has never refreshed, or
 * when `refreshMinutes` have passed since `lastRefreshedAt`. The refresher
 * ticks on a `setInterval` while the Spaces screen is mounted (started by
 * the screen, stopped on unmount) — it runs ONLY while the app is open.
 * There is no background service, no headless task, and nothing refreshes
 * when the app is closed; that is a deliberate product limit, stated in
 * the screen copy.
 *
 * Deleted Spaces are never refreshed: every tick re-reads the store list,
 * so an id removed between ticks simply is not there.
 */
import type {SpaceStore} from './store';
import type {SpaceFetcher} from './composioRefresh';

export interface SpaceRefresherDeps {
  store: SpaceStore;
  fetcher: SpaceFetcher;
  /** Clock, injected for tests. */
  now?: () => number;
  /** Timer functions, injected for tests (defaults are the globals). */
  setIntervalFn?: typeof setInterval;
  clearIntervalFn?: typeof clearInterval;
}

export const SPACE_REFRESH_TICK_MS = 60 * 1000;

export function isSpaceDue(
  space: {
    refreshMinutes: number;
    lastRefreshedAt: number | null;
  },
  nowMs: number,
): boolean {
  if (space.refreshMinutes <= 0) {
    return false;
  }
  if (space.lastRefreshedAt === null) {
    return true;
  }
  return nowMs - space.lastRefreshedAt >= space.refreshMinutes * 60 * 1000;
}

export class SpaceRefresher {
  private timer: ReturnType<typeof setInterval> | null = null;
  private refreshing = new Set<string>();

  constructor(private readonly deps: SpaceRefresherDeps) {}

  get running(): boolean {
    return this.timer !== null;
  }

  /** Start ticking (idempotent). Call from the Spaces screen on mount. */
  start(): void {
    if (this.timer !== null) {
      return;
    }
    const setIntervalFn = this.deps.setIntervalFn ?? setInterval;
    this.timer = setIntervalFn(() => {
      void this.refreshDueSpaces();
    }, SPACE_REFRESH_TICK_MS);
    // Refresh anything due right away — the user just opened Spaces.
    void this.refreshDueSpaces();
  }

  /** Stop ticking. Call from the Spaces screen on unmount. */
  stop(): void {
    if (this.timer === null) {
      return;
    }
    (this.deps.clearIntervalFn ?? clearInterval)(this.timer);
    this.timer = null;
  }

  /** Refresh every due Space once. Skips Spaces already refreshing and
   *  Spaces deleted since the last tick (they are not in the store list). */
  async refreshDueSpaces(): Promise<void> {
    const nowMs = (this.deps.now ?? Date.now)();
    const due = this.deps.store.spaces.filter(s => isSpaceDue(s, nowMs));
    await Promise.all(due.map(s => this.refreshOne(s.id)));
  }

  /** Refresh one Space by id now (manual "Refresh" button). No-op when
   *  the Space no longer exists. */
  async refreshOne(id: string): Promise<boolean> {
    const space = this.deps.store.getById(id);
    if (!space || this.refreshing.has(id)) {
      return false;
    }
    this.refreshing.add(id);
    try {
      const expectedData = JSON.stringify(space.data);
      const {rows, note, preserveData} = await this.deps.fetcher(space);
      // Re-check existence after the await: the user may have deleted
      // the Space while the fetch was in flight.
      if (!this.deps.store.getById(id)) {
        return false;
      }
      if (preserveData) {
        await this.deps.store.recordRefreshFailure(id, note);
        return false;
      }
      await this.deps.store.applyRefresh(
        id,
        rows,
        note,
        Date.now(),
        expectedData,
      );
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (this.deps.store.getById(id)) {
        try {
          await this.deps.store.recordRefreshFailure(
            id,
            `Refresh failed: ${msg}`,
          );
        } catch {
          // The store exposes its save error; keep the last successfully saved content.
        }
      }
      return false;
    } finally {
      this.refreshing.delete(id);
    }
  }
}
