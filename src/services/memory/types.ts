/**
 * Persistent agent memory — shared types.
 *
 * The agent keeps durable notes about the user (facts, preferences,
 * decisions) plus short linked wiki-style pages, all stored on-device
 * in the app database (see `src/database/models/Memory.ts`). Memories
 * are user-visible and user-editable; a wrong or stale memory must be
 * correctable by consolidation and deletable by the user — a bad memory
 * carried into every session is the failure mode this layer exists to
 * avoid.
 *
 * Privacy: memories NEVER leave the device except through the explicit
 * cloud-consolidation opt-in in Settings (off by default). See
 * `consolidationScheduler.ts`.
 */

/** What kind of note this is. `page` is a short wiki-style page. */
export type MemoryKind = 'fact' | 'preference' | 'decision' | 'page';

/** One durable note about the user. Plain data — no DB dependency. */
export interface MemoryRecord {
  id: string;
  kind: MemoryKind;
  title: string;
  content: string;
  /** Ids (or titles) of linked memories — the wiki-style links. */
  links: string[];
  /** True when this note belongs in the always-loaded index. */
  pinnedToIndex: boolean;
  /** Chat session this note was distilled from, if any. */
  sourceSessionId?: string;
  /** Durable privacy boundary. Missing legacy values mean global; links never broaden it. */
  scope?: string;
  createdAt: number;
  updatedAt: number;
}

export interface MemoryInput {
  kind: MemoryKind;
  title: string;
  content: string;
  links?: string[];
  pinnedToIndex?: boolean;
  sourceSessionId?: string;
  /** Durable privacy boundary. Missing legacy values mean global; links never broaden it. */
  scope?: string;
}

export type MemoryPatch = Partial<
  Pick<
    MemoryRecord,
    'kind' | 'title' | 'content' | 'links' | 'pinnedToIndex' | 'scope'
  >
>;

/**
 * Ceiling for the always-loaded memory index, copied from Anthropic's
 * Nov 6 2026 "The components of agent memory" post: the first 200
 * lines / 25 KB. The index injected into new chat sessions must stay
 * small — it is paid for on every turn.
 */
export const MEMORY_INDEX_MAX_LINES = 200;
export const MEMORY_INDEX_MAX_BYTES = 25 * 1024;

/** Outcome of the most recent consolidation attempt, for Settings. */
export type ConsolidationStatus = 'never-run' | 'ran' | 'skipped' | 'failed';

/** Empty/null are the v9 database migration's legacy representation only. */
export function isGlobalMemoryScope(scope: unknown): boolean {
  return (
    scope === undefined || scope === null || scope === '' || scope === 'global'
  );
}

export function validateMemoryScope(scope: unknown): string {
  if (scope === undefined || scope === null) {
    return 'global';
  }
  if (
    scope === 'global' ||
    (typeof scope === 'string' &&
      // eslint-disable-next-line no-control-regex -- Project scope identifiers must reject control characters as well as whitespace.
      /^project:[^\s\u0000-\u001f]{1,200}$/u.test(scope))
  ) {
    return scope as string;
  }
  throw new Error('Choose a valid memory scope: global or a project.');
}
