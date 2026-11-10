/**
 * Persistence for agent memories, on the existing WatermelonDB layer.
 *
 * `MemoryBackend` is the seam the store programs against. Production
 * uses `WatermelonMemoryBackend` (the `memories` table); tests use
 * `InMemoryMemoryBackend`, which has identical semantics without a
 * native database. No new storage mechanism is invented here.
 */

import {database, Memory} from '../../database';
import type {MemoryInput, MemoryPatch, MemoryRecord} from './types';

export interface MemoryBackend {
  list(): Promise<MemoryRecord[]>;
  create(input: MemoryInput): Promise<MemoryRecord>;
  update(id: string, patch: MemoryPatch): Promise<MemoryRecord>;
  delete(id: string): Promise<void>;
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
    let created: Memory | undefined;
    await database.write(async () => {
      created = await this.collection().create((record: any) => {
        record.kind = input.kind;
        record.title = input.title;
        record.content = input.content;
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
    const record = await this.collection().find(id);
    await database.write(async () => {
      await record.update((draft: any) => {
        if (patch.kind !== undefined) {
          draft.kind = patch.kind;
        }
        if (patch.title !== undefined) {
          draft.title = patch.title;
        }
        if (patch.content !== undefined) {
          draft.content = patch.content;
        }
        if (patch.links !== undefined) {
          draft.links = JSON.stringify(patch.links);
        }
        if (patch.pinnedToIndex !== undefined) {
          draft.pinnedToIndex = patch.pinnedToIndex;
        }
      });
    });
    return record.toMemoryRecord();
  }

  async delete(id: string): Promise<void> {
    const record = await this.collection().find(id);
    await database.write(async () => {
      await record.destroyPermanently();
    });
  }
}

/** Same semantics as the WatermelonDB backend, held in memory. */
export class InMemoryMemoryBackend implements MemoryBackend {
  private records = new Map<string, MemoryRecord>();
  private counter = 0;

  constructor(seed: MemoryRecord[] = []) {
    for (const record of seed) {
      this.records.set(record.id, {...record, links: [...record.links]});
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
      links: patch.links ? [...patch.links] : [...existing.links],
      updatedAt: Date.now(),
    };
    this.records.set(id, updated);
    return {...updated, links: [...updated.links]};
  }

  async delete(id: string): Promise<void> {
    this.records.delete(id);
  }
}
