/**
 * Offline consolidation, in the style of Anthropic's Nov 6 2026
 * "The components of agent memory" post: when the app is idle,
 * re-read recent session logs, correct notes that turned out wrong,
 * merge duplicates, build short linked wiki-style pages, and decide
 * which few notes belong in the always-loaded index.
 *
 * This module is pure logic over plain data — it never touches the
 * database, the network, or a model directly. The model is invoked
 * through a `ConsolidationRunner` (see consolidationScheduler.ts);
 * the store applies the returned ops. Keeping the transform pure is
 * what makes it unit-testable without a device.
 */

import {isGlobalMemoryScope, type MemoryKind, type MemoryRecord} from './types';

/** One turn of recent session history, as consolidation sees it. */
export interface SessionLogEntry {
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  sourceSessionId?: string;
  scope?: string;
}

export type ConsolidationOp =
  | {
      op: 'add';
      kind: MemoryKind;
      title: string;
      content: string;
      links?: string[];
      pinnedToIndex?: boolean;
    }
  | {op: 'correct'; id: string; title?: string; content?: string}
  | {op: 'merge'; ids: string[]; title: string; content: string}
  | {op: 'delete'; id: string}
  | {op: 'pin'; id: string}
  | {op: 'unpin'; id: string};

export interface ConsolidationParseResult {
  ops: ConsolidationOp[];
  /** Set when the model output could not be understood at all. */
  error?: string;
}

/** Normalise text for duplicate comparison. */
export function normalizeForComparison(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deterministic duplicate hints: groups of memories whose normalised
 * title matches, or whose normalised content is identical. The model
 * still makes the merge call — this only points it at candidates.
 */
export function findDuplicateGroups(
  memories: MemoryRecord[],
): MemoryRecord[][] {
  const byTitle = new Map<string, MemoryRecord[]>();
  const byContent = new Map<string, MemoryRecord[]>();
  for (const memory of memories) {
    const titleKey = normalizeForComparison(memory.title);
    const contentKey = normalizeForComparison(memory.content);
    if (titleKey) {
      byTitle.set(titleKey, [...(byTitle.get(titleKey) ?? []), memory]);
    }
    if (contentKey) {
      byContent.set(contentKey, [...(byContent.get(contentKey) ?? []), memory]);
    }
  }
  const groups: MemoryRecord[][] = [];
  const seen = new Set<string>();
  for (const bucket of [...byTitle.values(), ...byContent.values()]) {
    if (bucket.length < 2) {
      continue;
    }
    const key = bucket
      .map(m => m.id)
      .sort()
      .join('+');
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    groups.push(bucket);
  }
  return groups;
}

/** Cap on how much recent history the consolidation prompt carries. */
export const CONSOLIDATION_MAX_LOG_CHARS = 12_000;
export const CONSOLIDATION_MAX_MEMORIES_IN_PROMPT = 100;

function renderMemoryForPrompt(memory: MemoryRecord): string {
  return (
    `- [${memory.id}] (${memory.kind}) ${memory.title}: ${memory.content}` +
    (memory.pinnedToIndex ? ' [in always-loaded index]' : '')
  );
}

/**
 * Build the prompt the (local, by default) model consolidates with.
 * The model must answer with JSON only: `{"ops": [...]}`.
 */
export function buildConsolidationPrompt(input: {
  recentLogs: SessionLogEntry[];
  memories: MemoryRecord[];
}): string {
  const logs = input.recentLogs
    .filter(entry => isGlobalMemoryScope(entry.scope))
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(-40);
  let logChars = 0;
  const logLines: string[] = [];
  for (const entry of logs) {
    const line = `${entry.role}: ${entry.text.trim()}`;
    if (logChars + line.length > CONSOLIDATION_MAX_LOG_CHARS) {
      break;
    }
    logLines.push(line);
    logChars += line.length + 1;
  }

  const memories = input.memories
    .filter(memory => isGlobalMemoryScope(memory.scope))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, CONSOLIDATION_MAX_MEMORIES_IN_PROMPT);
  const duplicates = findDuplicateGroups(memories);

  return [
    "You maintain the user's durable notes. Review the recent chat below against the existing notes and decide what to change.",
    '',
    'Rules:',
    '- Correct a note when the chat contradicts it; never keep a note you now know is wrong.',
    '- Merge notes that say the same thing into one; delete the rest.',
    '- Add a note only for something durable: a fact, preference, or decision the user would want remembered next week. Skip small talk and one-off details.',
    '- Build at most one short wiki-style page per topic (kind "page") that links related notes by title.',
    '- Pin to the always-loaded index only the few notes that matter in almost every chat. Most notes stay unpinned.',
    '- If nothing durable happened, return an empty ops list.',
    '',
    'Recent chat:',
    logLines.length > 0 ? logLines.join('\n') : '(no recent chat)',
    '',
    'Existing notes:',
    memories.length > 0
      ? memories.map(renderMemoryForPrompt).join('\n')
      : '(no notes yet)',
    duplicates.length > 0
      ? '\nPossible duplicates (same title or same text):\n' +
        duplicates
          .map(group => group.map(m => `[${m.id}] ${m.title}`).join(' = '))
          .join('\n')
      : '',
    '',
    'Answer with JSON only, no other text:',
    '{"ops": [{"op": "add", "kind": "fact", "title": "...", "content": "...", "pinnedToIndex": false}, {"op": "correct", "id": "...", "content": "..."}, {"op": "merge", "ids": ["...", "..."], "title": "...", "content": "..."}, {"op": "delete", "id": "..."}, {"op": "pin", "id": "..."}, {"op": "unpin", "id": "..."}]}',
  ].join('\n');
}

/**
 * Parse a consolidation response. Tolerant of surrounding prose or
 * markdown fences; strict about the ops themselves — an op that
 * references nothing, or has the wrong shape, is dropped rather than
 * applied. A response with no usable JSON at all yields an error and
 * no ops, so a confused model can never wipe the store.
 */
export function parseConsolidationResponse(
  text: string,
): ConsolidationParseResult {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    return {ops: [], error: 'No JSON object found in consolidation response.'};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    return {ops: [], error: 'Consolidation response was not valid JSON.'};
  }
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray((parsed as any).ops)
  ) {
    return {ops: [], error: 'Consolidation response has no ops array.'};
  }
  const ops: ConsolidationOp[] = [];
  for (const raw of (parsed as any).ops) {
    const op = parseOp(raw);
    if (op) {
      ops.push(op);
    }
  }
  return {ops};
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isMemoryKind(value: unknown): value is MemoryKind {
  return (
    value === 'fact' ||
    value === 'preference' ||
    value === 'decision' ||
    value === 'page'
  );
}

function parseOp(raw: unknown): ConsolidationOp | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const r = raw as Record<string, unknown>;
  switch (r.op) {
    case 'add':
      if (
        !isMemoryKind(r.kind) ||
        !isNonEmptyString(r.title) ||
        !isNonEmptyString(r.content)
      ) {
        return null;
      }
      return {
        op: 'add',
        kind: r.kind,
        title: r.title.trim(),
        content: r.content.trim(),
        links: Array.isArray(r.links)
          ? r.links.filter(isNonEmptyString)
          : undefined,
        pinnedToIndex: r.pinnedToIndex === true,
      };
    case 'correct':
      if (!isNonEmptyString(r.id)) {
        return null;
      }
      if (!isNonEmptyString(r.title) && !isNonEmptyString(r.content)) {
        return null;
      }
      return {
        op: 'correct',
        id: r.id,
        title: isNonEmptyString(r.title) ? r.title.trim() : undefined,
        content: isNonEmptyString(r.content) ? r.content.trim() : undefined,
      };
    case 'merge': {
      if (
        !Array.isArray(r.ids) ||
        r.ids.filter(isNonEmptyString).length < 2 ||
        !isNonEmptyString(r.title) ||
        !isNonEmptyString(r.content)
      ) {
        return null;
      }
      return {
        op: 'merge',
        ids: (r.ids as string[]).filter(isNonEmptyString),
        title: (r.title as string).trim(),
        content: (r.content as string).trim(),
      };
    }
    case 'delete':
      return isNonEmptyString(r.id) ? {op: 'delete', id: r.id} : null;
    case 'pin':
      return isNonEmptyString(r.id) ? {op: 'pin', id: r.id} : null;
    case 'unpin':
      return isNonEmptyString(r.id) ? {op: 'unpin', id: r.id} : null;
    default:
      return null;
  }
}

export interface AppliedOpsResult {
  memories: MemoryRecord[];
  applied: number;
  skipped: Array<{op: ConsolidationOp; reason: string}>;
}

/**
 * Apply validated ops to an in-memory copy of the store. Unknown ids
 * are skipped with a reason, never fatal. Merge keeps the oldest
 * record's id (stable links) and deletes the rest; a delete of a
 * missing id is a skip, not an error.
 */
export function applyConsolidationOps(
  memories: MemoryRecord[],
  ops: ConsolidationOp[],
  now: number = Date.now(),
  generateId: () => string = () =>
    `mem-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
): AppliedOpsResult {
  const next = memories.map(m => ({...m, links: [...m.links]}));
  const byId = new Map(next.map(m => [m.id, m]));
  const skipped: AppliedOpsResult['skipped'] = [];
  let applied = 0;

  for (const op of ops) {
    const targetIds =
      op.op === 'add' ? [] : op.op === 'merge' ? op.ids : [op.id];
    if (
      targetIds.some(
        id => byId.has(id) && !isGlobalMemoryScope(byId.get(id)?.scope),
      )
    ) {
      skipped.push({
        op,
        reason: 'Memory is outside this global consolidation scope.',
      });
      continue;
    }
    switch (op.op) {
      case 'add': {
        const record: MemoryRecord = {
          id: generateId(),
          kind: op.kind,
          title: op.title,
          content: op.content,
          links: op.links ?? [],
          pinnedToIndex: op.pinnedToIndex ?? false,
          scope: 'global',
          createdAt: now,
          updatedAt: now,
        };
        next.push(record);
        byId.set(record.id, record);
        applied++;
        break;
      }
      case 'correct': {
        const target = byId.get(op.id);
        if (!target) {
          skipped.push({op, reason: `unknown memory id ${op.id}`});
          break;
        }
        if (op.title !== undefined) {
          target.title = op.title;
        }
        if (op.content !== undefined) {
          target.content = op.content;
        }
        target.updatedAt = now;
        applied++;
        break;
      }
      case 'merge': {
        const targets = op.ids
          .map(id => byId.get(id))
          .filter((m): m is MemoryRecord => m !== undefined);
        if (targets.length < 2) {
          skipped.push({
            op,
            reason: `merge needs 2 known memories, found ${targets.length}`,
          });
          break;
        }
        const keep = [...targets].sort((a, b) => a.createdAt - b.createdAt)[0];
        keep.title = op.title;
        keep.content = op.content;
        keep.updatedAt = now;
        for (const other of targets) {
          if (other.id === keep.id) {
            continue;
          }
          const index = next.findIndex(m => m.id === other.id);
          if (index !== -1) {
            next.splice(index, 1);
          }
          byId.delete(other.id);
        }
        applied++;
        break;
      }
      case 'delete': {
        const index = next.findIndex(m => m.id === op.id);
        if (index === -1) {
          skipped.push({op, reason: `unknown memory id ${op.id}`});
          break;
        }
        next.splice(index, 1);
        byId.delete(op.id);
        applied++;
        break;
      }
      case 'pin': {
        const target = byId.get(op.id);
        if (!target) {
          skipped.push({op, reason: `unknown memory id ${op.id}`});
          break;
        }
        target.pinnedToIndex = true;
        target.updatedAt = now;
        applied++;
        break;
      }
      case 'unpin': {
        const target = byId.get(op.id);
        if (!target) {
          skipped.push({op, reason: `unknown memory id ${op.id}`});
          break;
        }
        target.pinnedToIndex = false;
        target.updatedAt = now;
        applied++;
        break;
      }
    }
  }

  return {memories: next, applied, skipped};
}
