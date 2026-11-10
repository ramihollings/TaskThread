/**
 * SpaceStore — persistence for Spaces (pin/unpin/rename/delete/create).
 *
 * Storage is a plain key/value adapter (AsyncStorage by default, injectable
 * in-memory storage in tests) holding ONE JSON array under a versioned key,
 * the same pattern RoutineStore uses for the `global_settings` table —
 * no schema change, no migration. Pinned Spaces persist across restarts
 * because the whole list is re-read on load.
 *
 * Deleting a Space removes it and its schedule: the refresher re-reads the
 * store list on every tick, so a deleted id is never refreshed again.
 */
import {makeAutoObservable, runInAction} from 'mobx';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {v4 as uuidv4} from 'uuid';
import 'react-native-get-random-values';

import type {Space, SpaceDataRow, SpaceKind, SpaceSource} from './types';
import {
  MAX_SPACE_ROWS,
  SPACES_STORAGE_KEY,
  normalizeRefreshMinutes,
  validateSpace,
} from './types';

export interface SpaceStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const inMemorySpaceStorage = (): SpaceStorage & {map: Map<string, string>} => {
  const map = new Map<string, string>();
  return {
    map,
    getItem: async (key: string) => map.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: async (key: string) => {
      map.delete(key);
    },
  };
};

export interface CreateSpaceInput {
  name: string;
  kind: SpaceKind;
  description: string;
  source: SpaceSource;
  refreshMinutes?: number;
  pinned?: boolean;
  data?: SpaceDataRow[];
}

function parseStored(raw: string | null): Space[] {
  if (!raw) {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.filter(
    (item): item is Space => validateSpace(item) === null,
  ) as Space[];
}

export class SpaceStore {
  spaces: Space[] = [];
  loaded = false;

  private readonly storage: SpaceStorage;

  constructor(storage: SpaceStorage = AsyncStorage) {
    this.storage = storage;
    makeAutoObservable(this);
    void this.load();
  }

  async load(): Promise<void> {
    try {
      const stored = parseStored(await this.storage.getItem(SPACES_STORAGE_KEY));
      runInAction(() => {
        if (this.loaded) {
          // Reload from disk (e.g. screen refocus): stored state wins.
          this.spaces = stored;
        } else {
          // First load: merge, don't overwrite — a Space created before
          // this async load settled (a fast create after app start, or
          // in tests) must survive; only stored Spaces not already
          // present are added.
          const known = new Set(this.spaces.map(s => s.id));
          this.spaces = [
            ...this.spaces,
            ...stored.filter(s => !known.has(s.id)),
          ];
        }
        this.loaded = true;
      });
    } catch {
      runInAction(() => {
        this.spaces = [];
        this.loaded = true;
      });
    }
  }

  private async persist(): Promise<void> {
    await this.storage.setItem(
      SPACES_STORAGE_KEY,
      JSON.stringify(this.spaces),
    );
  }

  get pinnedSpaces(): Space[] {
    return this.spaces.filter(s => s.pinned);
  }

  getById(id: string): Space | undefined {
    return this.spaces.find(s => s.id === id);
  }

  async create(input: CreateSpaceInput): Promise<Space> {
    const now = Date.now();
    const space: Space = {
      id: uuidv4(),
      name: input.name.trim() || 'My Space',
      kind: input.kind,
      description: input.description,
      source: input.source,
      refreshMinutes: normalizeRefreshMinutes(input.refreshMinutes),
      pinned: input.pinned ?? true,
      createdAt: now,
      updatedAt: now,
      lastRefreshedAt: null,
      lastRefreshNote: null,
      data: (input.data ?? []).slice(0, MAX_SPACE_ROWS),
    };
    runInAction(() => {
      this.spaces = [space, ...this.spaces];
    });
    await this.persist();
    return space;
  }

  async rename(id: string, name: string): Promise<Space | null> {
    const trimmed = name.trim();
    if (!trimmed) {
      return null;
    }
    const space = this.getById(id);
    if (!space) {
      return null;
    }
    runInAction(() => {
      space.name = trimmed;
      space.updatedAt = Date.now();
    });
    await this.persist();
    return space;
  }

  async setPinned(id: string, pinned: boolean): Promise<Space | null> {
    const space = this.getById(id);
    if (!space) {
      return null;
    }
    runInAction(() => {
      space.pinned = pinned;
      space.updatedAt = Date.now();
    });
    await this.persist();
    return space;
  }

  async setRefreshMinutes(id: string, minutes: number): Promise<Space | null> {
    const space = this.getById(id);
    if (!space) {
      return null;
    }
    runInAction(() => {
      space.refreshMinutes = normalizeRefreshMinutes(minutes);
      space.updatedAt = Date.now();
    });
    await this.persist();
    return space;
  }

  /** Replace a Space's rows after a refresh. Returns null when gone. */
  async applyRefresh(
    id: string,
    rows: SpaceDataRow[],
    note: string | null,
    refreshedAt: number = Date.now(),
  ): Promise<Space | null> {
    const space = this.getById(id);
    if (!space) {
      return null;
    }
    runInAction(() => {
      space.data = rows.slice(0, MAX_SPACE_ROWS);
      space.lastRefreshedAt = refreshedAt;
      space.lastRefreshNote = note;
      space.updatedAt = refreshedAt;
    });
    await this.persist();
    return space;
  }

  /** Add one manual/on-device row (used when no app is connected). */
  async addRow(id: string, row: SpaceDataRow): Promise<Space | null> {
    const space = this.getById(id);
    if (!space || !row.title.trim()) {
      return null;
    }
    runInAction(() => {
      space.data = [row, ...space.data].slice(0, MAX_SPACE_ROWS);
      space.updatedAt = Date.now();
    });
    await this.persist();
    return space;
  }

  /** Delete is total: the Space and its refresh schedule are gone. */
  async delete(id: string): Promise<boolean> {
    if (!this.getById(id)) {
      return false;
    }
    runInAction(() => {
      this.spaces = this.spaces.filter(s => s.id !== id);
    });
    await this.persist();
    return true;
  }
}

/** App singleton (AsyncStorage-backed). Screens and the talent engine share it. */
export const spaceStore = new SpaceStore();
