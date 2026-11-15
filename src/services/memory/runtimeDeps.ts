/**
 * Default runtime wiring for the memory scheduler: where "idle",
 * "local model available" and the completion runners come from in
 * the real app.
 *
 * Kept in its own module so `MemoryStore` can take fakes in tests
 * without importing the whole chat/model stack, and so the store
 * never imports the scheduler's engine adapters directly.
 *
 * The chat and model stores are resolved LAZILY (require inside the
 * accessors, never a top-level import). This module is imported by
 * MemoryStore, which useChatSession imports — and useChatSession is
 * re-exported by the hooks barrel, which every screen imports. A
 * top-level import of the store graph here would pull ChatSessionStore
 * and ModelStore into every screen's import-time evaluation and open
 * a barrel cycle: ModelStore imports the store barrel (`from '.'`),
 * and the barrel re-enters MemoryStore mid-cycle (the same hazard the
 * barrel's own comments warn about — Babel's export-star copy can
 * miss bindings from a module caught mid-cycle). The stores are only
 * needed when consolidation actually runs, so they resolve on demand.
 *
 * Recent chat for consolidation is read from sessions whose messages
 * are already loaded in memory (the active session, and any session
 * the user has opened). Sessions never opened in this app run are
 * not re-read from disk — consolidation works on what the app has
 * seen, which keeps it cheap and avoids a full-history scan on idle.
 */

import {ModelOrigin} from '../../utils/types';
import {inferenceOwnership} from '../inferenceOwnership';
import type {MessageType} from '../../utils/types';
import type {chatSessionStore} from '../../store/ChatSessionStore';
import type {modelStore} from '../../store/ModelStore';
import {
  createEngineRunner,
  type ConsolidationRunner,
} from './consolidationScheduler';
import type {SessionLogEntry} from './consolidation';

export interface MemoryRuntime {
  isBusy: () => boolean;
  hasDownloadedLocalModel: () => boolean;
  hasLoadedLocalModel: () => boolean;
  resolveLocalRunner: () => ConsolidationRunner | undefined;
  resolveCloudRunner: () => ConsolidationRunner | undefined;
  getRecentLogs: () => SessionLogEntry[];
}

function getChatSessionStore(): typeof chatSessionStore {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../../store/ChatSessionStore').chatSessionStore;
}

function getModelStore(): typeof modelStore {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../../store/ModelStore').modelStore;
}

function isLocalModel(model: {
  isLocal?: boolean;
  origin?: ModelOrigin;
}): boolean {
  return Boolean(model.isLocal) || model.origin === ModelOrigin.LOCAL;
}

/** A local model is loaded when a llama.rn context exists for one. */
export function hasLoadedLocalModel(): boolean {
  const modelStore = getModelStore();
  const active = modelStore.activeModel;
  return (
    modelStore.context !== undefined &&
    active !== undefined &&
    isLocalModel(active)
  );
}

export function hasDownloadedLocalModel(): boolean {
  return getModelStore().models.some(
    model => isLocalModel(model) && model.isDownloaded,
  );
}

function messageText(message: MessageType.Any): string | null {
  if (message.type === 'text') {
    return message.text?.trim() ? message.text : null;
  }
  if (message.type === 'assistant_turn') {
    const parts = (message.steps ?? [])
      .map(step => step?.content ?? '')
      .filter(Boolean);
    const joined = parts.join(' ').trim();
    return joined.length > 0 ? joined : null;
  }
  return null;
}

/** Last 30 turns from sessions already loaded in memory. */
export function getRecentLogs(): SessionLogEntry[] {
  const entries: SessionLogEntry[] = [];
  for (const session of getChatSessionStore().sessions) {
    if (!session.messagesLoaded) {
      continue;
    }
    for (const message of session.messages) {
      const text = messageText(message);
      if (!text) {
        continue;
      }
      entries.push({
        role: message.type === 'text' ? 'user' : 'assistant',
        text: text.slice(0, 2000),
        createdAt: message.createdAt ?? 0,
      });
    }
  }
  return entries.sort((a, b) => a.createdAt - b.createdAt).slice(-30);
}

export const defaultMemoryRuntime: MemoryRuntime = {
  isBusy: () =>
    inferenceOwnership.currentOwner !== null ||
    getChatSessionStore().isGenerating ||
    getModelStore().inferencing,
  hasDownloadedLocalModel,
  hasLoadedLocalModel,
  resolveLocalRunner: () => {
    const modelStore = getModelStore();
    if (!hasLoadedLocalModel() || !modelStore.engine) {
      return undefined;
    }
    return createEngineRunner(modelStore.engine, 'local');
  },
  resolveCloudRunner: () => {
    const modelStore = getModelStore();
    const active = modelStore.activeModel;
    if (!modelStore.engine || !active || isLocalModel(active)) {
      return undefined;
    }
    return createEngineRunner(modelStore.engine, 'cloud');
  },
  getRecentLogs,
};
