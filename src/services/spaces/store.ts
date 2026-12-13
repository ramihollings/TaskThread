/** Serialized, atomic key/value persistence. New state becomes visible only after a successful save. */
import {makeAutoObservable, runInAction} from 'mobx';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {v4 as uuidv4} from 'uuid';
import 'react-native-get-random-values';
import type {
  Space,
  SpaceDataRow,
  SpaceKind,
  SpaceRevision,
  SpaceSnapshot,
  SpaceSource,
} from './types';
import {
  MAX_SPACE_ROWS,
  SPACES_STORAGE_KEY,
  normalizeRefreshMinutes,
  validateSpace,
} from './types';
import {utf8Size} from '../skills/types';

export interface SpaceStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
export const inMemorySpaceStorage = (): SpaceStorage & {
  map: Map<string, string>;
} => {
  const map = new Map<string, string>();
  return {
    map,
    getItem: async key => map.get(key) ?? null,
    setItem: async (key, value) => {
      map.set(key, value);
    },
    removeItem: async key => {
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
export const MAX_SPACE_REVISIONS = 10;
const MAX_HISTORY_BYTES = 256 * 1024;
const MAX_STORED_SPACES_BYTES = 1536 * 1024;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}
function snapshot(space: Space): SpaceSnapshot {
  return clone({
    name: space.name,
    kind: space.kind,
    description: space.description,
    data: space.data,
  });
}
function boundedText(value: unknown, max: number, label: string): string {
  if (typeof value !== 'string' || value.length > max) {
    throw new Error(`${label} must be text no longer than ${max} characters.`);
  }
  return value;
}
function normalizeRows(rows: SpaceDataRow[]): SpaceDataRow[] {
  if (!Array.isArray(rows)) {
    throw new Error('Space rows must be a list.');
  }
  return rows.slice(0, MAX_SPACE_ROWS).map(row => ({
    title: boundedText(row?.title, 500, 'Item title'),
    ...(row.detail !== undefined
      ? {detail: boundedText(row.detail, 2000, 'Item details')}
      : {}),
    ...(row.status !== undefined
      ? {status: boundedText(row.status, 200, 'Item status')}
      : {}),
  }));
}
function recordRevision(space: Space, reason: string, previous?: Space): void {
  const current = snapshot(space);
  if (
    previous &&
    JSON.stringify(current) === JSON.stringify(snapshot(previous))
  ) {
    return;
  }
  const history = [...(space.revisions || [])];
  if (previous && !history.length) {
    history.push({
      id: uuidv4(),
      savedAt: previous.updatedAt || previous.createdAt,
      reason: 'Before first edit',
      snapshot: snapshot(previous),
    });
  }
  history.unshift({
    id: uuidv4(),
    savedAt: Date.now(),
    reason,
    snapshot: current,
  });
  history.splice(MAX_SPACE_REVISIONS);
  while (
    history.length > 1 &&
    utf8Size(JSON.stringify(history)) > MAX_HISTORY_BYTES
  ) {
    history.pop();
  }
  space.revisions = history;
}
export function parseStored(raw: string | null): Space[] {
  if (!raw) {
    return [];
  }
  if (utf8Size(raw) > 8 * 1024 * 1024) {
    throw new Error(
      'Saved Spaces exceed the readable storage limit. Existing data has been preserved.',
    );
  }
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error('Saved Spaces are not a readable list.');
  }
  const ids = new Set<string>();
  for (const value of parsed) {
    const error = validateSpace(value);
    if (error || ids.has(value.id)) {
      throw new Error(
        'Saved Spaces contain an invalid or duplicate record. Existing data has been preserved.',
      );
    }
    ids.add(value.id);
    if (
      value.revisions !== undefined &&
      (!Array.isArray(value.revisions) ||
        value.revisions.some(
          (revision: SpaceRevision) =>
            !revision ||
            typeof revision.id !== 'string' ||
            !Number.isFinite(revision.savedAt) ||
            typeof revision.reason !== 'string' ||
            !revision.snapshot ||
            validateSpace({
              ...value,
              ...revision.snapshot,
              revisions: undefined,
            }) !== null,
        ))
    ) {
      throw new Error(
        'A Space has unreadable history. Existing data has been preserved.',
      );
    }
  }
  return parsed;
}

export function portableSpaces(spaces: Space[]) {
  return spaces.map(space => ({
    ...space,
    refreshMinutes: 0,
    source: {...space.source, connected: false},
  }));
}
export class SpaceStore {
  spaces: Space[] = [];
  loaded = false;
  error: string | null = null;
  private loadError: string | null = null;
  private readonly storage: SpaceStorage;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(storage: SpaceStorage = AsyncStorage) {
    this.storage = storage;
    makeAutoObservable<this, 'storage' | 'queue'>(
      this,
      {storage: false, queue: false},
      {autoBind: true},
    );
    void this.load();
  }
  private async read(): Promise<void> {
    try {
      const stored = parseStored(
        await this.storage.getItem(SPACES_STORAGE_KEY),
      );
      runInAction(() => {
        this.spaces = stored;
        this.loaded = true;
        this.loadError = null;
        this.error = null;
      });
    } catch (error) {
      runInAction(() => {
        this.loaded = true;
        this.loadError = error instanceof Error ? error.message : String(error);
        this.error = this.loadError;
      });
    }
  }
  load(): Promise<void> {
    const result = this.queue.then(() => this.read());
    this.queue = result.catch(() => undefined);
    return result;
  }
  async syncSnapshot() {
    if (!this.loaded) await this.load();
    if (this.loadError) throw Error(this.loadError);
    return portableSpaces(this.spaces);
  }
  applySync(expected: string, next: Space[], current: () => void) {
    return this.mutate(local => {
      current();
      if (JSON.stringify(portableSpaces(local)) !== expected)
        throw Error('Spaces changed');
      const spaces = next.map(space => {
        const before = local.find(s => s.id === space.id);
        if (!before || before.source.toolkitSlug !== space.source.toolkitSlug)
          return space;
        return {
          ...space,
          refreshMinutes: before.refreshMinutes,
          source: {...space.source, connected: before.source.connected},
        };
      });
      return {spaces, result: undefined};
    });
  }
  private mutate<T>(
    operation: (spaces: Space[]) => {spaces: Space[]; result: T},
  ): Promise<T> {
    const result = this.queue.then(async () => {
      if (!this.loaded) {
        await this.read();
      }
      if (this.loadError) {
        throw new Error(this.loadError);
      }
      const changed = operation(clone(this.spaces));
      const raw = JSON.stringify(changed.spaces);
      if (utf8Size(raw) > MAX_STORED_SPACES_BYTES) {
        throw new Error(
          'Spaces storage is full. Export and remove an older Space before adding more. Your last saved version is safe.',
        );
      }
      await this.storage.setItem(SPACES_STORAGE_KEY, raw);
      runInAction(() => {
        this.spaces = changed.spaces;
        this.error = null;
      });
      return changed.result;
    });
    this.queue = result.catch(error => {
      runInAction(() => {
        this.error = error instanceof Error ? error.message : String(error);
      });
    });
    return result;
  }
  get pinnedSpaces(): Space[] {
    return this.spaces.filter(space => space.pinned);
  }
  getById(id: string): Space | undefined {
    return this.spaces.find(space => space.id === id);
  }
  getRevisions(id: string): SpaceRevision[] {
    return this.getById(id)?.revisions || [];
  }

  create(input: CreateSpaceInput): Promise<Space> {
    return this.mutate(spaces => {
      if (spaces.length >= 100) {
        throw new Error('You can keep up to 100 Spaces.');
      }
      const now = Date.now();
      const space: Space = {
        id: uuidv4(),
        name: boundedText(input.name.trim() || 'My Space', 120, 'Space name'),
        kind: input.kind,
        description: boundedText(input.description, 4000, 'Description'),
        source: clone(input.source),
        refreshMinutes: normalizeRefreshMinutes(input.refreshMinutes),
        pinned: input.pinned ?? true,
        createdAt: now,
        updatedAt: now,
        lastRefreshedAt: null,
        lastRefreshNote: null,
        data: normalizeRows(input.data || []),
      };
      const validation = validateSpace(space);
      if (validation) {
        throw new Error(validation);
      }
      recordRevision(space, 'Created');
      return {spaces: [space, ...spaces], result: space};
    });
  }
  private update(
    id: string,
    reason: string | null,
    edit: (space: Space) => void,
  ): Promise<Space | null> {
    return this.mutate(spaces => {
      const space = spaces.find(item => item.id === id);
      if (!space) {
        return {spaces, result: null};
      }
      const previous = clone(space);
      edit(space);
      space.updatedAt = Date.now();
      if (reason) {
        recordRevision(space, reason, previous);
      }
      return {spaces, result: space};
    });
  }
  rename(id: string, name: string): Promise<Space | null> {
    if (!name.trim()) {
      return Promise.resolve(null);
    }
    return this.update(id, 'Renamed', space => {
      space.name = boundedText(name.trim(), 120, 'Space name');
    });
  }
  setPinned(id: string, pinned: boolean): Promise<Space | null> {
    return this.update(id, null, space => {
      space.pinned = pinned;
    });
  }
  setRefreshMinutes(id: string, minutes: number): Promise<Space | null> {
    return this.update(id, null, space => {
      space.refreshMinutes = normalizeRefreshMinutes(minutes);
    });
  }
  applyRefresh(
    id: string,
    rows: SpaceDataRow[],
    note: string | null,
    refreshedAt = Date.now(),
    expectedData?: string,
  ): Promise<Space | null> {
    return this.update(id, 'Refreshed data', space => {
      if (
        expectedData !== undefined &&
        JSON.stringify(space.data) !== expectedData
      ) {
        space.lastRefreshNote =
          'Refresh skipped because you edited this Space while it was loading. Your edits are saved; refresh again when ready.';
        return;
      }
      space.data = normalizeRows(rows);
      space.lastRefreshedAt = refreshedAt;
      space.lastRefreshNote = note?.slice(0, 2000) ?? null;
    });
  }
  recordRefreshFailure(id: string, note: string): Promise<Space | null> {
    return this.update(id, null, space => {
      space.lastRefreshNote = note.slice(0, 2000);
    });
  }
  addRow(id: string, row: SpaceDataRow): Promise<Space | null> {
    if (!row.title.trim()) {
      return Promise.resolve(null);
    }
    return this.update(id, 'Added an item', space => {
      space.data = normalizeRows([row, ...space.data]);
    });
  }
  restoreRevision(id: string, revisionId: string): Promise<Space | null> {
    return this.update(id, 'Restored a version', space => {
      const revision = space.revisions?.find(item => item.id === revisionId);
      if (!revision) {
        throw new Error('This version is no longer in the local history.');
      }
      const restored = clone(revision.snapshot);
      space.name = restored.name;
      space.kind = restored.kind;
      space.description = restored.description;
      space.data = restored.data;
      // Restoring content deliberately keeps current pinning, source connection and refresh settings.
    });
  }
  delete(id: string): Promise<boolean> {
    return this.mutate(spaces => ({
      spaces: spaces.filter(space => space.id !== id),
      result: spaces.some(space => space.id === id),
    }));
  }
}
export const spaceStore = new SpaceStore();
