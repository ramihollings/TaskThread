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
} from '../services/memory/MemoryRepository';
import type {
  MemoryInput,
  MemoryPatch,
  MemoryRecord,
} from '../services/memory/types';

/** Idle for this long with no chat turn running before consolidating. */
export const MEMORY_IDLE_MS = 5 * 60 * 1000;
/** At most one consolidation pass per hour. */
export const MEMORY_CONSOLIDATION_COOLDOWN_MS = 60 * 60 * 1000;
/** How often the idle scheduler checks. */
export const MEMORY_IDLE_CHECK_MS = 60 * 1000;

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

  constructor(
    backend: MemoryBackend = new WatermelonMemoryBackend(),
    runtime: MemoryRuntime = defaultMemoryRuntime,
  ) {
    this.backend = backend;
    this.runtime = runtime;
    makeAutoObservable(this);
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
    return buildMemoryIndex(this.memories);
  }

  memoryIndexForChat(isRemote: boolean): string {
    return !isRemote || this.cloudChatMemoryEnabled ? this.memoryIndexText : '';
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

  async loadMemories(): Promise<void> {
    if (isDatabaseDegraded()) {
      // DB setup/migration failed and no fresh DB could be created:
      // memory degrades to off (empty, loaded) rather than retrying a
      // dead database on every load. The app keeps working without it.
      runInAction(() => {
        this.memories = [];
        this.loaded = true;
      });
      return;
    }
    try {
      const memories = await this.backend.list();
      runInAction(() => {
        this.memories = memories;
        this.loaded = true;
      });
    } catch (error) {
      console.error('Failed to load memories:', error);
    }
  }

  async addMemory(input: MemoryInput): Promise<MemoryRecord> {
    const title = input.title.trim();
    const content = input.content.trim();
    if (!title || !content) {
      throw new Error('A memory needs both a title and text.');
    }
    const created = await this.backend.create({...input, title, content});
    runInAction(() => {
      this.memories = [...this.memories, created];
    });
    return created;
  }

  async updateMemory(id: string, patch: MemoryPatch): Promise<MemoryRecord> {
    const title = patch.title?.trim();
    const content = patch.content?.trim();
    if (title !== undefined && title.length === 0) {
      throw new Error('A memory needs a title.');
    }
    if (content !== undefined && content.length === 0) {
      throw new Error('A memory needs text.');
    }
    const updated = await this.backend.update(id, {
      ...patch,
      ...(title !== undefined ? {title} : {}),
      ...(content !== undefined ? {content} : {}),
    });
    runInAction(() => {
      this.memories = this.memories.map(m => (m.id === id ? updated : m));
    });
    return updated;
  }

  async deleteMemory(id: string): Promise<void> {
    await this.backend.delete(id);
    runInAction(() => {
      this.memories = this.memories.filter(m => m.id !== id);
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
    const before = this.memories;
    const result = applyConsolidationOps(before, ops);
    const beforeById = new Map(before.map(m => [m.id, m]));
    const afterById = new Map(result.memories.map(m => [m.id, m]));

    for (const memory of result.memories) {
      const previous = beforeById.get(memory.id);
      if (!previous) {
        await this.backend.create({
          kind: memory.kind,
          title: memory.title,
          content: memory.content,
          links: memory.links,
          pinnedToIndex: memory.pinnedToIndex,
          sourceSessionId: memory.sourceSessionId,
        });
      } else if (
        previous.title !== memory.title ||
        previous.content !== memory.content ||
        previous.kind !== memory.kind ||
        previous.pinnedToIndex !== memory.pinnedToIndex ||
        JSON.stringify(previous.links) !== JSON.stringify(memory.links)
      ) {
        await this.backend.update(memory.id, {
          kind: memory.kind,
          title: memory.title,
          content: memory.content,
          links: memory.links,
          pinnedToIndex: memory.pinnedToIndex,
        });
      }
    }
    for (const memory of before) {
      if (!afterById.has(memory.id)) {
        await this.backend.delete(memory.id);
      }
    }

    const fresh = await this.backend.list();
    runInAction(() => {
      this.memories = fresh;
    });
    return {applied: result.applied, skipped: result.skipped};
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
