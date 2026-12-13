/**
 * Persistence for agent memories, on the existing WatermelonDB layer.
 *
 * `MemoryBackend` is the seam the store programs against. Production
 * uses `WatermelonMemoryBackend` (the `memories` table); tests use
 * `InMemoryMemoryBackend`, which has identical semantics without a
 * native database. No new storage mechanism is invented here.
 */

import {database, Memory} from '../../database';
import {
  validateMemoryScope,
  type MemoryInput,
  type MemoryPatch,
  type MemoryRecord,
} from './types';

export type MemoryChange =
  | {op: 'create'; input: MemoryInput; syncedId?: string}
  | {op: 'update'; id: string; patch: MemoryPatch}
  | {op: 'delete'; id: string};

function assignInput(record: Memory, input: MemoryInput): void {
  record.kind = input.kind;
  record.title = input.title;
  record.content = input.content;
  record.scope = validateMemoryScope(input.scope);
  record.links = JSON.stringify(input.links ?? []);
  record.pinnedToIndex = input.pinnedToIndex ?? false;
  if (input.sourceSessionId) {
    record.sourceSessionId = input.sourceSessionId;
  }
}
function assignPatch(record: Memory, patch: MemoryPatch): void {
  if (patch.scope !== undefined) {
    record.scope = validateMemoryScope(patch.scope);
  }
  if (patch.kind !== undefined) {
    record.kind = patch.kind;
  }
  if (patch.title !== undefined) {
    record.title = patch.title;
  }
  if (patch.content !== undefined) {
    record.content = patch.content;
  }
  if (patch.links !== undefined) {
    record.links = JSON.stringify(patch.links);
  }
  if (patch.pinnedToIndex !== undefined) {
    record.pinnedToIndex = patch.pinnedToIndex;
  }
}

export interface MemoryBackend {
  list(): Promise<MemoryRecord[]>;
  create(input: MemoryInput): Promise<MemoryRecord>;
  update(id: string, patch: MemoryPatch): Promise<MemoryRecord>;
  delete(id: string): Promise<void>;
  applyChanges(changes: MemoryChange[]): Promise<void>;
}

export class WatermelonMemoryBackend implements MemoryBackend {
  private collection() {
    return database.collections.get<Memory>('memories');
  }

  async list(): Promise<MemoryRecord[]> {
    const records = await this.collection().query().fetch();
    return records.map(record => record.toMemoryRecord());
  }

  async create(input: MemoryInput): Promise<MemoryRecord> {
    const scope = validateMemoryScope(input.scope);
    let created: Memory | undefined;
    await database.write(async () => {
      created = await this.collection().create((record: any) => {
        record.kind = input.kind;
        record.title = input.title;
        record.content = input.content;
        record.scope = scope;
        record.links = JSON.stringify(input.links ?? []);
        record.pinnedToIndex = input.pinnedToIndex ?? false;
        if (input.sourceSessionId) {
          record.sourceSessionId = input.sourceSessionId;
        }
      });
    });
    if (!created) {
      throw new Error('Failed to create memory.');
    }
    return created.toMemoryRecord();
  }

  async update(id: string, patch: MemoryPatch): Promise<MemoryRecord> {
    await this.applyChanges([{op: 'update', id, patch}]);
    return (await this.collection().find(id)).toMemoryRecord();
  }

  async delete(id: string): Promise<void> {
    await this.applyChanges([{op: 'delete', id}]);
  }

  async applyChanges(changes: MemoryChange[]): Promise<void> {
    // Validate before preparing any records; Watermelon commits one adapter batch.
    for (const change of changes) {
      if (change.op === 'create') {
        validateMemoryScope(change.input.scope);
      }
      if (change.op === 'update' && change.patch.scope !== undefined) {
        validateMemoryScope(change.patch.scope);
      }
    }
    if (!changes.length) {
      return;
    }
    await database.write(async () => {
      const records = new Map<string, Memory>();
      for (const change of changes) {
        if (change.op !== 'create') {
          if (records.has(change.id)) {
            throw new Error(
              'A memory can only be changed once per transaction.',
            );
          }
          records.set(change.id, await this.collection().find(change.id));
        }
      }
      const rawBefore = new Map(
        [...records].map(([id, record]) => [id, {...record._raw}]),
      );
      try {
        const batch = changes.map(change => {
          if (change.op === 'create') {
            return this.collection().prepareCreate(record => {
              if (change.syncedId) record._raw.id = change.syncedId;
              assignInput(record, change.input);
            });
          }
          const record = records.get(change.id)!;
          return change.op === 'update'
            ? record.prepareUpdate(draft => assignPatch(draft, change.patch))
            : record.prepareDestroyPermanently();
        });
        await database.batch(...batch);
      } catch (error) {
        // Watermelon 0.28 mutates _raw during prepareUpdate but does not roll
        // cached records back after a rejected adapter batch. Restore them
        // before a later list() can expose an uncommitted scope/content edit.
        for (const [id, record] of records) {
          record._raw = rawBefore.get(id)!;
          record._isEditing = false;
          record._preparedState = null;
        }
        throw error;
      }
    });
  }
}

/** Same semantics as the WatermelonDB backend, held in memory. */
export class InMemoryMemoryBackend implements MemoryBackend {
  private records = new Map<string, MemoryRecord>();
  private counter = 0;

  constructor(seed: MemoryRecord[] = []) {
    for (const record of seed) {
      this.records.set(record.id, {
        ...record,
        scope: record.scope ?? 'global',
        links: [...record.links],
      });
    }
  }

  async list(): Promise<MemoryRecord[]> {
    return [...this.records.values()].map(m => ({...m, links: [...m.links]}));
  }

  async create(input: MemoryInput): Promise<MemoryRecord> {
    const now = Date.now();
    const record: MemoryRecord = {
      id: `mem-${now.toString(36)}-${++this.counter}`,
      kind: input.kind,
      title: input.title,
      content: input.content,
      links: [...(input.links ?? [])],
      pinnedToIndex: input.pinnedToIndex ?? false,
      sourceSessionId: input.sourceSessionId,
      scope: validateMemoryScope(input.scope),
      createdAt: now,
      updatedAt: now,
    };
    this.records.set(record.id, record);
    return {...record, links: [...record.links]};
  }

  async update(id: string, patch: MemoryPatch): Promise<MemoryRecord> {
    const existing = this.records.get(id);
    if (!existing) {
      throw new Error(`Memory ${id} not found.`);
    }
    const updated: MemoryRecord = {
      ...existing,
      ...patch,
      scope:
        patch.scope === undefined
          ? (existing.scope ?? 'global')
          : validateMemoryScope(patch.scope),
      links: patch.links ? [...patch.links] : [...existing.links],
      updatedAt: Date.now(),
    };
    this.records.set(id, updated);
    return {...updated, links: [...updated.links]};
  }

  async delete(id: string): Promise<void> {
    this.records.delete(id);
  }
  async applyChanges(changes: MemoryChange[]): Promise<void> {
    const draft = new InMemoryMemoryBackend(await this.list());
    draft.counter = this.counter;
    for (const change of changes) {
      if (change.op === 'create') {
        const note = await draft.create(change.input);
        if (change.syncedId) {
          draft.records.delete(note.id);
          draft.records.set(change.syncedId, {...note, id: change.syncedId});
        }
      } else if (change.op === 'update') {
        await draft.update(change.id, change.patch);
      } else {
        await draft.delete(change.id);
      }
    }
    this.records = draft.records;
    this.counter = draft.counter;
  }
}
