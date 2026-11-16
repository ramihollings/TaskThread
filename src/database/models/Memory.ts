import {Model} from '@nozbe/watermelondb';
import {field, readonly, date, text} from '@nozbe/watermelondb/decorators';

import type {MemoryKind, MemoryRecord} from '../../services/memory/types';

/**
 * One durable agent-memory note, stored on-device in the `memories`
 * table. Plain fields only; JSON columns are parsed by the helpers
 * below so the rest of the app deals in `MemoryRecord` values.
 */
export default class Memory extends Model {
  static table = 'memories';

  @text('kind') kind!: string;
  @text('title') title!: string;
  @text('content') content!: string;
  @field('links') links!: string; // JSON stringified string[]
  @field('pinned_to_index') pinnedToIndex!: boolean;
  @text('source_session_id') sourceSessionId?: string;
  @text('scope') scope?: string;
  @readonly @date('created_at') createdAt!: Date;
  @readonly @date('updated_at') updatedAt!: Date;

  get linksArray(): string[] {
    try {
      const parsed = JSON.parse(this.links || '[]');
      return Array.isArray(parsed)
        ? parsed.filter(x => typeof x === 'string')
        : [];
    } catch {
      return [];
    }
  }

  toMemoryRecord(): MemoryRecord {
    return {
      id: this.id,
      kind: (this.kind as MemoryKind) || 'fact',
      title: this.title,
      content: this.content,
      links: this.linksArray,
      pinnedToIndex: this.pinnedToIndex,
      sourceSessionId: this.sourceSessionId || undefined,
      scope:
        this.scope === undefined || this.scope === null || this.scope === ''
          ? 'global'
          : this.scope,
      createdAt: this.createdAt?.getTime?.() ?? 0,
      updatedAt: this.updatedAt?.getTime?.() ?? 0,
    };
  }
}
