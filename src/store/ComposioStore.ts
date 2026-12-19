import {makeAutoObservable, runInAction} from 'mobx';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {makePersistable} from 'mobx-persist-store';
import * as Keychain from 'react-native-keychain';
import {v4 as uuidv4} from 'uuid';
import 'react-native-get-random-values';

import {
  ComposioClient,
  type ComposioToolkitConnection,
} from '../services/composio/client';

/**
 * ComposioStore — the user's OWN Composio project connection (BYOK).
 *
 * The project API key lives ONLY in the device Keychain (service
 * `taskthread-composio-api-key`); this store persists just the non-secret state:
 * a stable per-install `userId` (the end-user id Composio scopes
 * connected accounts and Tool Router sessions to), a has-key flag, and explicit chat consent.
 *
 * Talent sync (registering `composio_*` engines for the chat agent) is
 * triggered through a lazy require of services/composio/syncTalents —
 * the same deferred-require pattern the talents module uses for stores —
 * so this store never imports the talent registry at module level.
 */

const KEYCHAIN_SERVICE = 'taskthread-composio-api-key';

export type ComposioStatus = 'idle' | 'loading' | 'ready' | 'error';

class ComposioStore {
  userId: string = '';
  hasApiKey = false;
  // Knowledge imports never imply consent to discover or run chat tools.
  chatToolsEnabled = false;
  private generation = 0;
  connections: ComposioToolkitConnection[] = [];
  status: ComposioStatus = 'idle';
  errorMessage: string | null = null;
  sessionId: string | null = null;

  private apiKeyCache: string | null = null;

  constructor() {
    makeAutoObservable(this);
    makePersistable(this, {
      name: 'ComposioStore',
      properties: ['userId', 'hasApiKey', 'chatToolsEnabled'],
      storage: AsyncStorage,
    }).then(() => {
      runInAction(() => {
        if (!this.userId) {
          this.userId = uuidv4();
        }
      });
      if (this.hasApiKey && this.chatToolsEnabled) {
        // Returning user with a saved key: refresh connections and
        // re-register the chat-agent tools for this install.
        void this.refreshConnections();
      }
    });
  }

  private async readKey(): Promise<string | null> {
    if (this.apiKeyCache) {
      return this.apiKeyCache;
    }
    const generation = this.generation;
    const creds = await Keychain.getGenericPassword({
      service: KEYCHAIN_SERVICE,
    });
    if (generation === this.generation && creds && creds.password) {
      this.apiKeyCache = creds.password;
      return creds.password;
    }
    return null;
  }

  /** A client for the user's project, or null when no key is saved. */
  async getClient(): Promise<ComposioClient | null> {
    if (!this.hasApiKey) return null;
    const key = await this.readKey();
    return key ? new ComposioClient(key) : null;
  }

  private notifyCatalogChanged(): void {
    try {
      const {syncComposioTalents} = require('../services/composio/syncTalents');
      void syncComposioTalents();
    } catch (err) {
      console.warn('[composio] talent sync failed:', err);
    }
  }

  /**
   * Validate + save the user's Composio project API key. Throws an
   * Error with a user-readable message on failure (nothing is saved).
   */
  async setApiKey(apiKey: string): Promise<void> {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      throw new Error('Paste your Composio project API key first.');
    }
    if (!this.userId) {
      runInAction(() => {
        this.userId = uuidv4();
      });
    }
    const client = new ComposioClient(trimmed);
    const connections = await client.validateKey(this.userId);
    const stored = await Keychain.setGenericPassword('apiKey', trimmed, {
      service: KEYCHAIN_SERVICE,
    });
    if (stored === false)
      throw new Error('Could not store the key on this device.');
    runInAction(() => {
      this.generation++;
      this.apiKeyCache = trimmed;
      this.sessionId = null;
      this.connections = connections;
      this.status = 'ready';
      this.chatToolsEnabled = false;
      this.hasApiKey = true;
      this.errorMessage = null;
    });
    this.notifyCatalogChanged();
  }

  async clearApiKey(): Promise<void> {
    await Keychain.resetGenericPassword({service: KEYCHAIN_SERVICE});
    runInAction(() => {
      this.generation++;
      this.apiKeyCache = null;
      this.chatToolsEnabled = false;
      this.hasApiKey = false;
      this.connections = [];
      this.sessionId = null;
      this.status = 'idle';
      this.errorMessage = null;
    });
    this.notifyCatalogChanged();
  }

  async setChatToolsEnabled(enabled: boolean) {
    this.chatToolsEnabled = enabled && this.hasApiKey;
    this.generation++;
    this.sessionId = null;
    this.status = 'idle';
    if (this.chatToolsEnabled) await this.refreshConnections();
    else this.notifyCatalogChanged();
  }

  /** Create/reuse the Tool Router session for this install's user id. */
  async ensureSession(): Promise<string | null> {
    if (!this.chatToolsEnabled) return null;
    const generation = this.generation;
    if (this.sessionId) {
      return this.sessionId;
    }
    const client = await this.getClient();
    if (!client) {
      return null;
    }
    if (generation !== this.generation) return null;
    const {sessionId} = await client.createToolRouterSession(this.userId);
    if (generation !== this.generation) return null;
    runInAction(() => {
      this.sessionId = sessionId;
    });
    return sessionId;
  }

  async refreshConnections(): Promise<void> {
    const generation = ++this.generation;
    this.status = 'loading';
    try {
      const client = await this.getClient();
      if (generation !== this.generation) return;
      if (!client) throw new Error('Check your Composio key.');
      const [, connections] = await Promise.all([
        this.chatToolsEnabled ? this.ensureSession() : null,
        client.listConnectedAccounts(this.userId),
      ]);
      if (generation !== this.generation) return;
      runInAction(() => {
        this.connections = connections;
        this.status = 'ready';
        this.errorMessage = null;
      });
    } catch (err) {
      if (generation !== this.generation) return;
      runInAction(() => {
        this.connections = [];
        this.status = 'error';
        this.errorMessage = err instanceof Error ? err.message : String(err);
      });
    }
    this.notifyCatalogChanged();
  }

  connectionFor(toolkitSlug: string): ComposioToolkitConnection | undefined {
    return this.connections.find(c => c.toolkitSlug === toolkitSlug);
  }

  /**
   * Start Composio's hosted sign-in for a toolkit; returns the URL the
   * UI opens in the browser. Throws user-readable errors (including the
   * "no auth config yet" dashboard guidance from the client).
   */
  async connectApp(toolkitSlug: string, toolkitLabel: string): Promise<string> {
    const client = await this.getClient();
    if (!client) {
      throw new Error('Add your Composio API key first.');
    }
    return client.createConnectLink(this.userId, toolkitSlug, toolkitLabel);
  }

  async disconnectApp(connectedAccountId: string): Promise<void> {
    const client = await this.getClient();
    if (!client) {
      return;
    }
    await client.deleteConnectedAccount(connectedAccountId);
    await this.refreshConnections();
  }
}

export const composioStore = new ComposioStore();
