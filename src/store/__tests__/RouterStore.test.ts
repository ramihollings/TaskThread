import {runInAction} from 'mobx';

jest.mock('mobx-persist-store', () => ({
  makePersistable: jest.fn().mockReturnValue(Promise.resolve()),
}));

import {routerStore} from '../RouterStore';

describe('RouterStore', () => {
  beforeEach(() => {
    runInAction(() => {
      routerStore.newChatRouterMode = 'auto';
      routerStore.sessionModes = {};
      routerStore.lastDecision = undefined;
    });
  });

  describe('new chats default to Auto ON', () => {
    it('defaults newChatRouterMode to auto', () => {
      expect(routerStore.newChatRouterMode).toBe('auto');
    });

    it('reports auto for the new-chat context (no session id)', () => {
      expect(routerStore.routerModeFor(undefined)).toBe('auto');
    });

    it('seeds a new session with the new-chat default', () => {
      routerStore.seedSessionFromNewChat('session-1');
      expect(routerStore.routerModeFor('session-1')).toBe('auto');
    });

    it('seeds manual when the user turned Auto off for new chats', () => {
      routerStore.setRouterMode(undefined, 'manual');
      routerStore.seedSessionFromNewChat('session-2');
      expect(routerStore.routerModeFor('session-2')).toBe('manual');
    });
  });

  describe('existing chats keep their manual pick', () => {
    it('reports manual for a session with no recorded mode', () => {
      expect(routerStore.routerModeFor('old-session')).toBe('manual');
    });

    it('does not change existing sessions when the new-chat default changes', () => {
      routerStore.seedSessionFromNewChat('session-1');
      routerStore.setRouterMode(undefined, 'manual');
      expect(routerStore.routerModeFor('session-1')).toBe('auto');
      expect(routerStore.routerModeFor('other-session')).toBe('manual');
    });

    it('records an explicit per-session choice without touching others', () => {
      routerStore.setRouterMode('session-1', 'auto');
      expect(routerStore.routerModeFor('session-1')).toBe('auto');
      expect(routerStore.routerModeFor('session-2')).toBe('manual');
      routerStore.setRouterMode('session-1', 'manual');
      expect(routerStore.routerModeFor('session-1')).toBe('manual');
    });
  });

  describe('lastDecision', () => {
    it('stores the most recent decision for the UI to read', () => {
      const decision: any = {
        tier: 'cloud',
        score: 6,
        reasons: ['Long-form writing'],
        cloudUnavailable: false,
      };
      routerStore.setLastDecision(decision);
      expect(routerStore.lastDecision).toEqual(decision);
    });
  });
});
