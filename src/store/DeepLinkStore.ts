import {makeAutoObservable, runInAction} from 'mobx';

import type {HubRunRequest} from '../services/hubRunLink';

/**
 * DeepLinkStore
 *
 * Manages deep link state in a React-friendly way using MobX.
 * Replaces module-level state to avoid issues with Fast Refresh and module reloading.
 */
class DeepLinkStore {
  pendingMessage: string | null = null;
  pendingMessageMode: 'replace' | 'prepend' = 'replace';
  pendingHubRun: HubRunRequest | null = null;

  constructor() {
    makeAutoObservable(this);
  }

  setPendingMessage(
    message: string | null,
    mode: 'replace' | 'prepend' = 'replace',
  ) {
    runInAction(() => {
      this.pendingMessage = message;
      this.pendingMessageMode = mode;
    });
  }

  clearPendingMessage() {
    runInAction(() => {
      this.pendingMessage = null;
    });
  }

  setPendingHubRun(request: HubRunRequest | null) {
    runInAction(() => {
      this.pendingHubRun = request;
    });
  }

  clearPendingHubRun() {
    runInAction(() => {
      this.pendingHubRun = null;
    });
  }
}

export const deepLinkStore = new DeepLinkStore();
