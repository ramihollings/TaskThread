/**
 * MemoryStore — persistent agent memory (Play-safe, prod lane).
 *
 * Owns the on-device notes store (facts, preferences, decisions,
 * wiki-style pages), the always-loaded index injected into new chat
 * sessions, and the idle consolidation pass.
 *
 * Defaults (do not change silently):
 * - Consolidation runs ON-DEVICE ONLY, using the local model, when
 *   the app is idle. Cloud consolidation stays OFF unless the user
 *   explicitly enables it in Settings.
 * - Remote chat and cloud consolidation each require separate opt-ins.
 * - The always-loaded index is capped at 200 lines / 25 KB.
 *
 * The store never imports the chat hook or the router; `useChatSession`
 * reads `memoryIndexText` from here, and the idle scheduler polls the
 * runtime (chat/model stores) through `runtimeDeps`, never the reverse.
 */

import {makeAutoObservable, runInAction} from 'mobx';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {makePersistable} from 'mobx-persist-store';

import {isDatabaseDegraded} from '../database/setupHealth';
import {buildMemoryIndex} from '../services/memory/memoryIndex';
import {
  retrieveMemoryContext,
  type MemoryTokenCache,
} from '../services/memory/retrieval';
import {
  applyConsolidationOps,
  type ConsolidationOp,
} from '../services/memory/consolidation';
import {
  runConsolidationIfIdle,
  type ConsolidationOutcome,
} from '../services/memory/consolidationScheduler';
import {
  defaultMemoryRuntime,
  type MemoryRuntime,
} from '../services/memory/runtimeDeps';
import {
  InMemoryMemoryBackend,
  WatermelonMemoryBackend,
  type MemoryBackend,
  type MemoryChange,
} from '../services/memory/MemoryRepository';
import {
  isGlobalMemoryScope,
  validateMemoryScope,
  type MemoryInput,
  type MemoryPatch,
  type MemoryRecord,
} from '../services/memory/types';

/** Idle for this long with no chat turn running before consolidating. */
export const MEMORY_IDLE_MS = 5 * 60 * 1000;
/** At most one consolidation pass per hour. */
export const MEMORY_CONSOLIDATION_COOLDOWN_MS = 60 * 60 * 1000;
/** How often the idle scheduler checks. */
export const MEMORY_IDLE_CHECK_MS = 60 * 1000;

export type PortableMemory = Omit<MemoryRecord, 'createdAt' | 'updatedAt'>;
function portableMemories(notes: MemoryRecord[]): PortableMemory[] {
  return notes
    .map(
      ({
        id,
        kind,
        title,
        content,
        links,
        pinnedToIndex,
        sourceSessionId,
        scope,
      }) => ({
        id,
        kind,
        title,
        content,
        links,
        pinnedToIndex,
        sourceSessionId,
        scope: validateMemoryScope(scope),
      }),
    )
    .sort((a, b) => a.id.localeCompare(b.id));
}

export class MemoryStore {
  memories: MemoryRecord[] = [];
  loaded = false;
  /** On-device consolidation. Default ON — it never leaves the device. */
  consolidationEnabled: boolean = true;
  /** Cloud consolidation. Default OFF — memory stays on-device. */
  cloudConsolidationEnabled: boolean = false;
  /** Ordinary remote chat access, independent of consolidation consent. */
  cloudChatMemoryEnabled: boolean = false;
  lastConsolidationAt: number | null = null;
  /** Plain-language note about the last consolidation attempt. */
  lastConsolidationNote: string | null = null;
  isConsolidating = false;

  private backend: MemoryBackend;
  private runtime: MemoryRuntime;
  private idleTimer: ReturnType<typeof setInterval> | null = null;
  private lastBusyAt = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private loadError: string | null = null;
  private tokenCache: MemoryTokenCache = new Map();

  constructor(
    backend: MemoryBackend = new WatermelonMemoryBackend(),
    runtime: MemoryRuntime = defaultMemoryRuntime,
  ) {
    this.backend = backend;
    this.runtime = runtime;
    makeAutoObservable<this, 'queue' | 'tokenCache'>(this, {
      queue: false,
      tokenCache: false,
    });
    makePersistable(this, {
      name: 'MemoryStore',
      properties: [
        'consolidationEnabled',
        'cloudConsolidationEnabled',
        'cloudChatMemoryEnabled',
        'lastConsolidationAt',
        'lastConsolidationNote',
      ],
      storage: AsyncStorage,
    });
    void this.loadMemories();
  }

  /** The always-loaded index, capped at 200 lines / 25 KB. */
  get memoryIndexText(): string {
    return buildMemoryIndex(
      this.memories.filter(memory => isGlobalMemoryScope(memory.scope)),
    );
  }

  memoryIndexForChat(isRemote: boolean): string {
    return !isRemote || this.cloudChatMemoryEnabled ? this.memoryIndexText : '';
  }

  memoryContextForChat(
    query: string,
    isRemote: boolean,
    eligibleIds?: string[],
    similarities?: ReadonlyMap<string, number>,
  ) {
    if (isRemote && !this.cloudChatMemoryEnabled) {
      return {text: '', sources: []};
    }
    const memories =
      eligibleIds === undefined
        ? this.memories.filter(memory => isGlobalMemoryScope(memory.scope))
        : this.memories;
    return retrieveMemoryContext(memories, query, {
      eligibleIds,
      tokenCache: this.tokenCache,
      similarities: isRemote ? undefined : similarities,
    });
  }

  private pruneTokenCache(memories: MemoryRecord[]): void {
    if (this.tokenCache.size === 0) {
      return;
    }
    const activeIds = new Set(memories.map(memory => memory.id));
    for (const id of this.tokenCache.keys()) {
      if (!activeIds.has(id)) {
        this.tokenCache.delete(id);
      }
    }
  }

  setCloudChatMemoryEnabled(value: boolean): void {
    this.cloudChatMemoryEnabled = value;
  }

  /** Plain-language readiness note for Settings. */
  get localModelNote(): string {
    if (!this.runtime.hasDownloadedLocalModel()) {
      return (
        'No local model is downloaded, so consolidation is paused. ' +
        'Download a local model to turn it on.'
      );
    }
    if (!this.runtime.hasLoadedLocalModel()) {
      return 'A local model is downloaded but not loaded right now. Consolidation runs when a local model is active.';
    }
    return 'On-device consolidation is ready.';
  }

  private exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation);
    this.queue = result.catch(() => undefined);
    return result;
  }

  loadMemories(): Promise<void> {
    return this.exclusive(() => this.readMemories());
  }

  private async readMemories(): Promise<void> {
    if (isDatabaseDegraded()) {
      // DB setup/migration failed and no fresh DB could be created:
      // memory degrades to off (empty, loaded) rather than retrying a
      // dead database on every load. The app keeps working without it.
      runInAction(() => {
        this.memories = [];
        this.loaded = true;
      });
      this.tokenCache.clear();
      return;
    }
    try {
      const memories = await this.backend.list();
      this.pruneTokenCache(memories);
      runInAction(() => {
        this.memories = memories;
        this.loaded = true;
        this.loadError = null;
      });
    } catch (error) {
      runInAction(() => {
        this.loadError = error instanceof Error ? error.message : String(error);
      });
      console.error('Failed to load memories:', error);
    }
  }

  private async ensureLoaded(): Promise<void> {
    if (!this.loaded) {
      await this.readMemories();
    }
    if (!this.loaded || this.loadError) {
      throw new Error(
        this.loadError ??
          'Memories could not be loaded. Existing data has been preserved.',
      );
    }
    if (isDatabaseDegraded()) {
      throw new Error(
        'Memory storage is unavailable. Your note has not been saved.',
      );
    }
  }

  syncSnapshot() {
    return this.exclusive(async () => {
      await this.ensureLoaded();
      return portableMemories(this.memories);
    });
  }
  applySync(expected: string, next: PortableMemory[], current: () => void) {
    return this.exclusive(async () => {
      await this.ensureLoaded();
      current();
      const local = portableMemories(this.memories);
      if (JSON.stringify(local) !== expected)
        throw new Error('Memories changed during sync');
      const existing = new Map(local.map(m => [m.id, m]));
      const changes: import('../services/memory/MemoryRepository').MemoryChange[] =
        [];
      for (const note of next) {
        const before = existing.get(note.id);
        existing.delete(note.id);
        if (!before)
          changes.push({op: 'create', input: note, syncedId: note.id});
        else if (JSON.stringify(before) !== JSON.stringify(note))
          changes.push({op: 'update', id: note.id, patch: note});
      }
      for (const id of existing.keys()) changes.push({op: 'delete', id});
      if (changes.length) {
        await this.backend.applyChanges(changes);
        await this.readMemories();
        await this.ensureLoaded();
      }
    });
  }

  addMemory(input: MemoryInput): Promise<MemoryRecord> {
    const frozen = {
      ...input,
      links: input.links ? [...input.links] : undefined,
    };
    return this.exclusive(async () => {
      await this.ensureLoaded();
      const title = frozen.title.trim();
      const content = frozen.content.trim();
      if (!title || !content) {
        throw new Error('A memory needs both a title and text.');
      }
      const scope = validateMemoryScope(
        frozen.scope ??
          (frozen.sourceSessionId
            ? await (
                this.runtime.resolveSourceScope ??
                defaultMemoryRuntime.resolveSourceScope!
              )(frozen.sourceSessionId)
            : 'global'),
      );
      const created = await this.backend.create({
        ...frozen,
        title,
        content,
        scope,
      });
      runInAction(() => {
        this.memories = [...this.memories, created];
      });
      return created;
    });
  }

  updateMemory(id: string, patch: MemoryPatch): Promise<MemoryRecord> {
    const frozen = {
      ...patch,
      ...(patch.links ? {links: [...patch.links]} : {}),
    };
    return this.exclusive(async () => {
      await this.ensureLoaded();
      const title = frozen.title?.trim();
      const content = frozen.content?.trim();
      if (title !== undefined && !title.length) {
        throw new Error('A memory needs a title.');
      }
      if (content !== undefined && !content.length) {
        throw new Error('A memory needs text.');
      }
      const updated = await this.backend.update(id, {
        ...frozen,
        ...(title !== undefined ? {title} : {}),
        ...(content !== undefined ? {content} : {}),
        ...(frozen.scope !== undefined
          ? {scope: validateMemoryScope(frozen.scope)}
          : {}),
      });
      runInAction(() => {
        this.memories = this.memories.map(memory =>
          memory.id === id ? updated : memory,
        );
      });
      return updated;
    });
  }

  deleteMemory(id: string): Promise<void> {
    return this.exclusive(async () => {
      await this.ensureLoaded();
      await this.backend.delete(id);
      this.tokenCache.delete(id);
      runInAction(() => {
        this.memories = this.memories.filter(memory => memory.id !== id);
      });
    });
  }

  setConsolidationEnabled(value: boolean): void {
    runInAction(() => {
      this.consolidationEnabled = value;
    });
  }

  setCloudConsolidationEnabled(value: boolean): void {
    runInAction(() => {
      this.cloudConsolidationEnabled = value;
    });
  }

  /**
   * Run one consolidation pass now (also used by the idle scheduler
   * and the Settings "Consolidate now" button). Still respects the
   * idle gate — a run requested mid-turn is skipped, never queued
   * behind the turn.
   */
  async runConsolidationNow(): Promise<ConsolidationOutcome> {
    if (this.isConsolidating) {
      return {
        status: 'skipped',
        reason: 'busy',
        note: 'Consolidation is already running.',
      };
    }
    runInAction(() => {
      this.isConsolidating = true;
    });
    try {
      await this.loadMemories();
      await this.ensureLoaded();
      await this.runtime.prepareForConsolidation?.();
      const outcome = await runConsolidationIfIdle({
        consolidationEnabled: this.consolidationEnabled,
        cloudConsolidationEnabled: this.cloudConsolidationEnabled,
        isBusy: this.runtime.isBusy,
        hasDownloadedLocalModel: this.runtime.hasDownloadedLocalModel,
        hasLoadedLocalModel: this.runtime.hasLoadedLocalModel,
        resolveLocalRunner: this.runtime.resolveLocalRunner,
        resolveCloudRunner: this.runtime.resolveCloudRunner,
        getRecentLogs: this.runtime.getRecentLogs,
        getMemories: () => [...this.memories],
        lastConsolidationAt: this.lastConsolidationAt,
        applyOps: ops => this.applyOpsPersisted(ops),
      });
      runInAction(() => {
        this.lastConsolidationNote = outcome.note;
        if (outcome.status === 'ran') {
          this.lastConsolidationAt = Date.now();
        }
      });
      return outcome;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      runInAction(() => {
        this.lastConsolidationNote = `Consolidation failed: ${message}`;
      });
      return {
        status: 'failed',
        error: message,
        note: `Consolidation failed: ${message}`,
      };
    } finally {
      runInAction(() => {
        this.isConsolidating = false;
      });
    }
  }

  /**
   * Persist consolidation ops. The op transform itself lives in
   * `applyConsolidationOps` (single source of truth); this method
   * diffs its result against the current list and writes the diff
   * through the backend, then re-reads as the source of truth.
   */
  private async applyOpsPersisted(ops: ConsolidationOp[]): Promise<{
    applied: number;
    skipped: Array<{op: ConsolidationOp; reason: string}>;
  }> {
    return this.exclusive(async () => {
      await this.ensureLoaded();
      const before = this.memories;
      const result = applyConsolidationOps(before, ops);
      const beforeById = new Map(before.map(m => [m.id, m]));
      const afterById = new Map(result.memories.map(m => [m.id, m]));

      const changes: MemoryChange[] = [];
      for (const memory of result.memories) {
        const previous = beforeById.get(memory.id);
        if (!previous) {
          changes.push({
            op: 'create',
            input: {
              kind: memory.kind,
              title: memory.title,
              content: memory.content,
              links: memory.links,
              pinnedToIndex: memory.pinnedToIndex,
              sourceSessionId: memory.sourceSessionId,
              scope: memory.scope ?? 'global',
            },
          });
        } else if (
          previous.title !== memory.title ||
          previous.content !== memory.content ||
          previous.kind !== memory.kind ||
          previous.pinnedToIndex !== memory.pinnedToIndex ||
          JSON.stringify(previous.links) !== JSON.stringify(memory.links)
        ) {
          changes.push({
            op: 'update',
            id: memory.id,
            patch: {
              kind: memory.kind,
              title: memory.title,
              content: memory.content,
              links: memory.links,
              pinnedToIndex: memory.pinnedToIndex,
            },
          });
        }
      }
      for (const memory of before) {
        if (!afterById.has(memory.id)) {
          changes.push({op: 'delete', id: memory.id});
        }
      }

      await this.backend.applyChanges(changes);
      const fresh = await this.backend.list();
      this.pruneTokenCache(fresh);
      runInAction(() => {
        this.memories = fresh;
      });
      return {applied: result.applied, skipped: result.skipped};
    });
  }

  /** Start the idle scheduler. Called once from App startup. */
  startIdleScheduler(): void {
    if (this.idleTimer !== null) {
      return;
    }
    this.idleTimer = setInterval(() => {
      void this.checkIdleAndConsolidate();
    }, MEMORY_IDLE_CHECK_MS);
  }

  stopIdleScheduler(): void {
    if (this.idleTimer !== null) {
      clearInterval(this.idleTimer);
      this.idleTimer = null;
    }
  }

  /**
   * One scheduler tick: consolidate only when the app has been idle
   * (no chat turn running) for MEMORY_IDLE_MS and the cooldown since
   * the last run has passed.
   */
  async checkIdleAndConsolidate(now: number = Date.now()): Promise<void> {
    if (this.isConsolidating) {
      return;
    }
    if (this.runtime.isBusy()) {
      this.lastBusyAt = now;
      return;
    }
    if (now - this.lastBusyAt < MEMORY_IDLE_MS) {
      return;
    }
    if (
      this.lastConsolidationAt !== null &&
      now - this.lastConsolidationAt < MEMORY_CONSOLIDATION_COOLDOWN_MS
    ) {
      return;
    }
    await this.runConsolidationNow();
  }
}

export const memoryStore = new MemoryStore();

// Re-exported for tests that need a fresh store without a native DB.
export {InMemoryMemoryBackend};
