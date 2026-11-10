/**
 * RouterStore — Auto mode state for the local-first router.
 *
 * Mode is per chat, not global:
 * - New chats default to Auto ON (`newChatRouterMode`, default 'auto').
 *   When a session is created it inherits that value, so a user who
 *   turned Auto off for new chats gets manual new chats too.
 * - Existing chats keep their manual pick: a session with no recorded
 *   mode reads as 'manual' — Auto is never silently switched on for a
 *   chat the user was already using with a hand-picked model. The user
 *   can turn Auto on for an existing chat from the model picker, and
 *   that choice is recorded per session.
 * - `lastDecision` is runtime-only (never persisted): the tier
 *   indicator on each finished turn is the durable record, carried on
 *   the turn's metadata.
 */

import {makeAutoObservable, runInAction} from 'mobx';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {makePersistable} from 'mobx-persist-store';

import type {RouterMode, RoutingDecision} from '../services/router/types';

class RouterStore {
  /** Default mode inherited by newly created chats. Default ON. */
  newChatRouterMode: RouterMode = 'auto';
  /** Per-session override. Absent = 'manual' (existing chats stay manual). */
  sessionModes: Record<string, RouterMode> = {};
  /** Most recent routing decision (runtime only, not persisted). */
  lastDecision: RoutingDecision | undefined = undefined;

  constructor() {
    makeAutoObservable(this);
    makePersistable(this, {
      name: 'RouterStore',
      properties: ['newChatRouterMode', 'sessionModes'],
      storage: AsyncStorage,
    });
  }

  /**
   * Effective mode for a chat. No session id = the new-chat context
   * (before the first message creates a session).
   */
  routerModeFor(sessionId?: string): RouterMode {
    if (!sessionId) {
      return this.newChatRouterMode;
    }
    return this.sessionModes[sessionId] ?? 'manual';
  }

  /** Set the mode for the new-chat context or one session. */
  setRouterMode(sessionId: string | undefined, mode: RouterMode): void {
    runInAction(() => {
      if (!sessionId) {
        this.newChatRouterMode = mode;
        return;
      }
      this.sessionModes = {...this.sessionModes, [sessionId]: mode};
    });
  }

  /** Seed a freshly created session with the new-chat default. */
  seedSessionFromNewChat(sessionId: string): void {
    runInAction(() => {
      this.sessionModes = {
        ...this.sessionModes,
        [sessionId]: this.newChatRouterMode,
      };
    });
  }

  setLastDecision(decision: RoutingDecision | undefined): void {
    runInAction(() => {
      this.lastDecision = decision;
    });
  }
}

export const routerStore = new RouterStore();
