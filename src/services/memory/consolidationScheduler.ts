/**
 * Idle-only consolidation scheduling.
 *
 * Rules, in order — each failure returns a plain-language note for
 * Settings instead of failing silently or crashing:
 *
 * 1. Consolidation must never run during an active chat turn and must
 *    not block sending. It runs only when idle (`isBusy()` false).
 * 2. Consolidation runs ON-DEVICE ONLY by default, using the local
 *    model. The cloud path is used only when the user explicitly
 *    enabled cloud consolidation in Settings — memory never leaves
 *    the device otherwise.
 * 3. If no local model is downloaded, consolidation is skipped with a
 *    plain note (no silent failure, no crash). If a local model is
 *    downloaded but not currently loaded, it is skipped the same way
 *    rather than disturbing the active model.
 * 4. Nothing to do → skip: no recent chat since the last run.
 *
 * The scheduler never calls a model itself; it resolves a
 * `ConsolidationRunner` from the injected factories. The store wires
 * those factories to the real engines; tests inject fakes.
 */

import type {CompletionEngine} from '../../utils/completionTypes';
import {
  applyConsolidationOps,
  buildConsolidationPrompt,
  parseConsolidationResponse,
  CONSOLIDATION_MAX_MEMORIES_IN_PROMPT,
  type ConsolidationOp,
  type SessionLogEntry,
} from './consolidation';
import {isGlobalMemoryScope, type MemoryRecord} from './types';

export interface ConsolidationRunner {
  kind: 'local' | 'cloud';
  complete(prompt: string): Promise<string>;
}

/**
 * Adapt any completion engine (local llama.rn or cloud OpenAI-style)
 * to the single-shot completion consolidation needs. Low temperature,
 * short output: the answer is a JSON ops list, not prose.
 */
export function createEngineRunner(
  engine: CompletionEngine,
  kind: 'local' | 'cloud',
): ConsolidationRunner {
  return {
    kind,
    async complete(prompt: string): Promise<string> {
      const result = await engine.completion({
        messages: [{role: 'user', content: prompt}],
        temperature: 0.2,
        n_predict: 2048,
      });
      return result.text;
    },
  };
}

export type ConsolidationSkipReason =
  | 'disabled'
  | 'busy'
  | 'no-recent-chat'
  | 'no-new-activity'
  | 'no-local-model-downloaded'
  | 'local-model-not-loaded';

export type ConsolidationOutcome =
  | {
      status: 'ran';
      applied: number;
      skipped: number;
      usedCloud: boolean;
      note: string;
    }
  | {status: 'skipped'; reason: ConsolidationSkipReason; note: string}
  | {status: 'failed'; error: string; note: string};

export interface ConsolidationRunDeps {
  consolidationEnabled: boolean;
  cloudConsolidationEnabled: boolean;
  isBusy: () => boolean;
  hasDownloadedLocalModel: () => boolean;
  hasLoadedLocalModel: () => boolean;
  resolveLocalRunner: () => ConsolidationRunner | undefined;
  resolveCloudRunner: () => ConsolidationRunner | undefined;
  getRecentLogs: () => SessionLogEntry[];
  getMemories: () => MemoryRecord[];
  lastConsolidationAt: number | null;
  applyOps: (ops: ConsolidationOp[]) => Promise<{
    applied: number;
    skipped: Array<{op: ConsolidationOp; reason: string}>;
  }>;
}

export async function runConsolidationIfIdle(
  deps: ConsolidationRunDeps,
): Promise<ConsolidationOutcome> {
  if (!deps.consolidationEnabled) {
    return {
      status: 'skipped',
      reason: 'disabled',
      note: 'Memory consolidation is turned off.',
    };
  }
  if (deps.isBusy()) {
    return {
      status: 'skipped',
      reason: 'busy',
      note: 'Skipped: a chat was in progress.',
    };
  }

  const logs = deps
    .getRecentLogs()
    .filter(entry => isGlobalMemoryScope(entry.scope));
  if (logs.length === 0) {
    return {
      status: 'skipped',
      reason: 'no-recent-chat',
      note: 'Skipped: no recent chat to learn from.',
    };
  }
  const lastConsolidationAt = deps.lastConsolidationAt;
  if (
    lastConsolidationAt !== null &&
    !logs.some(entry => entry.createdAt > lastConsolidationAt)
  ) {
    return {
      status: 'skipped',
      reason: 'no-new-activity',
      note: 'Skipped: nothing new since the last consolidation.',
    };
  }

  // Runner resolution: local first, always. The cloud runner is
  // reachable only through the explicit opt-in, and only as a
  // fallback when no local model is loaded — memory never leaves the
  // device unless the user asked for that.
  let runner = deps.hasLoadedLocalModel()
    ? deps.resolveLocalRunner()
    : undefined;
  let usedCloud = false;
  if (!runner && deps.cloudConsolidationEnabled) {
    runner = deps.resolveCloudRunner();
    usedCloud = runner !== undefined;
  }
  if (!runner) {
    if (!deps.hasDownloadedLocalModel()) {
      return {
        status: 'skipped',
        reason: 'no-local-model-downloaded',
        note:
          'Skipped: no local model is downloaded, so consolidation ' +
          'has nothing to run on. Download a local model to turn it on.',
      };
    }
    return {
      status: 'skipped',
      reason: 'local-model-not-loaded',
      note:
        'Skipped: the local model is not loaded right now. ' +
        'Consolidation runs when a local model is active.',
    };
  }

  const memories = deps
    .getMemories()
    .filter(memory => isGlobalMemoryScope(memory.scope))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, CONSOLIDATION_MAX_MEMORIES_IN_PROMPT);
  const allowedIds = new Set(memories.map(memory => memory.id));
  const prompt = buildConsolidationPrompt({recentLogs: logs, memories});

  let response: string;
  try {
    response = await runner.complete(prompt);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      status: 'failed',
      error: message,
      note: `Consolidation failed: ${message}`,
    };
  }

  const parsed = parseConsolidationResponse(response);
  if (parsed.error) {
    return {
      status: 'failed',
      error: parsed.error,
      note: `Consolidation failed: ${parsed.error}`,
    };
  }
  if (parsed.ops.length === 0) {
    return {
      status: 'ran',
      applied: 0,
      skipped: 0,
      usedCloud,
      note: usedCloud
        ? 'Consolidated with the cloud model (cloud consolidation is on): nothing durable to save.'
        : 'Consolidated on-device: nothing durable to save.',
    };
  }

  let appliedResult;
  try {
    const allowedOps = parsed.ops.filter(
      op =>
        op.op === 'add' ||
        (op.op === 'merge'
          ? op.ids.every(id => allowedIds.has(id))
          : allowedIds.has(op.id)),
    );
    appliedResult = await deps.applyOps(allowedOps);
    const rejected = parsed.ops.filter(op => !allowedOps.includes(op));
    appliedResult.skipped = [
      ...appliedResult.skipped,
      ...rejected.map(op => ({
        op,
        reason: 'Memory is outside this consolidation scope.',
      })),
    ];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      status: 'failed',
      error: message,
      note: `Consolidation failed while saving: ${message}`,
    };
  }

  return {
    status: 'ran',
    applied: appliedResult.applied,
    skipped: appliedResult.skipped.length,
    usedCloud,
    note:
      `Consolidated on-device: ${appliedResult.applied} change(s) saved` +
      (appliedResult.skipped.length > 0
        ? `, ${appliedResult.skipped.length} skipped`
        : '') +
      '.' +
      (usedCloud
        ? ' (Cloud consolidation is on — this run used the cloud model.)'
        : ''),
  };
}

/**
 * Pure helper for the scheduler's "apply" step: given the current
 * memories, return the new list after applying ops. The store wraps
 * this with persistence.
 */
export function applyOpsToMemories(
  memories: MemoryRecord[],
  ops: ConsolidationOp[],
  now: number = Date.now(),
): {memories: MemoryRecord[]; applied: number; skipped: number} {
  const result = applyConsolidationOps(memories, ops, now);
  return {
    memories: result.memories,
    applied: result.applied,
    skipped: result.skipped.length,
  };
}
