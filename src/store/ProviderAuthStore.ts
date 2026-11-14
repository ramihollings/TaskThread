/**
 * ProviderAuthStore — OAuth ("plan") connections for ChatGPT and Grok.
 *
 * Non-secret state (status, account label, expiry, ChatGPT's issued
 * client_id + host id) persists via AsyncStorage/makePersistable like
 * the other stores. Secrets — access token, refresh token, ID token —
 * live ONLY in react-native-keychain under the
 * `taskthread-provider-auth-<provider>` service, mirroring ServerStore's
 * per-server key storage. The token bundle is stored as one JSON
 * password so a refresh replaces access + rotating refresh token
 * atomically (OpenAI's token reference requires replacing them
 * together).
 *
 * Feature flags live in src/api/providerConnect/config.ts: while a
 * provider is not enabled its status reports `unavailable` and connect
 * methods refuse with a plain-language reason instead of starting a
 * flow that cannot succeed.
 */

import {makeAutoObservable, runInAction} from 'mobx';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {makePersistable} from 'mobx-persist-store';
import * as Keychain from 'react-native-keychain';
import {v4 as uuidv4} from 'uuid';
import 'react-native-get-random-values';

import {
  PlanProviderId,
  ProviderConnectionStatus,
  chatgptOssLoopbackEnabled,
  chatgptPlanEnabled,
  grokPlanEnabled,
} from '../api/providerConnect/config';
import {
  OAuthTokens,
  connectChatGPT,
  connectGrok,
  refreshChatGPTTokens,
  refreshGrokTokens,
} from '../api/providerConnect/oauth';
import type {GrokDeviceCode} from '../api/providerConnect/oauth';

const KEYCHAIN_SERVICE_PREFIX = 'taskthread-provider-auth-';
/** Refresh when the access token has less than this left. */
const REFRESH_SKEW_MS = 60_000;

export interface ProviderAuthState {
  status: ProviderConnectionStatus;
  accountLabel?: string;
  /** Unix ms access-token expiry (non-secret). */
  expiresAt?: number;
  /** Plain-language error to show the user, when status === 'error'. */
  error?: string;
  /** ChatGPT: issued `oaiapp_...` client_id from dynamic registration. */
  issuedClientId?: string;
  /**
   * True when the account connected via the sideload-only OSS
   * loopback test. Absent (undefined) on older persisted states
   * means the commercial path — the OSS refresh branch only runs
   * when this is exactly true.
   */
  viaOssLoopback?: boolean;
  /** Grok device-code flow: code the user must enter, while connecting. */
  pendingUserCode?: string;
  pendingVerificationUrl?: string;
}

interface StoredTokenBundle {
  accessToken: string;
  refreshToken?: string;
  idToken?: string;
  expiresAt: number;
  grantedScopes?: string;
  /**
   * True when the bundle came from the sideload-only OSS loopback
   * flow. Absent on older persisted bundles means the commercial
   * path (undefined = false).
   */
  viaOssLoopback?: boolean;
}

const disconnectedState = (): ProviderAuthState => ({status: 'disconnected'});

class ProviderAuthStore {
  chatgpt: ProviderAuthState = disconnectedState();
  grok: ProviderAuthState = disconnectedState();
  /** ChatGPT SIWC: stable per-install host id (`urn:uuid:...`). */
  chatgptHostId: string | undefined = undefined;

  constructor() {
    makeAutoObservable(this);
    makePersistable(this, {
      name: 'ProviderAuthStore',
      properties: ['chatgpt', 'grok', 'chatgptHostId'],
      storage: AsyncStorage,
    }).then(() => {
      runInAction(() => {
        // A persisted 'connecting' means the app died mid-flow; the
        // flow cannot resume, so it reads as disconnected.
        for (const id of ['chatgpt', 'grok'] as PlanProviderId[]) {
          if (this[id].status === 'connecting') {
            this[id] = disconnectedState();
          }
          if (this[id].status === 'connected' && !this.isEnabled(id)) {
            // Connected under a registration that is no longer shipped
            // (flag turned off): keep the label, surface honestly.
            this[id] = {...this[id], status: 'unavailable'};
          }
        }
      });
    });
  }

  isEnabled(provider: PlanProviderId): boolean {
    // ChatGPT is enabled by the commercial flag OR by the
    // sideload-only OSS loopback test flag; Grok has no OSS path.
    return provider === 'chatgpt'
      ? chatgptPlanEnabled || (__PHONE_AGENT__ && chatgptOssLoopbackEnabled)
      : grokPlanEnabled;
  }

  stateFor(provider: PlanProviderId): ProviderAuthState {
    const state = provider === 'chatgpt' ? this.chatgpt : this.grok;
    if (!this.isEnabled(provider) && state.status === 'disconnected') {
      return {...state, status: 'unavailable'};
    }
    return state;
  }

  private setState(provider: PlanProviderId, state: ProviderAuthState): void {
    if (provider === 'chatgpt') {
      this.chatgpt = state;
    } else {
      this.grok = state;
    }
  }

  // -- Keychain token storage -------------------------------------------------

  private async saveTokens(
    provider: PlanProviderId,
    tokens: OAuthTokens,
  ): Promise<void> {
    const bundle: StoredTokenBundle = {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      idToken: tokens.idToken,
      expiresAt: tokens.expiresAt,
      grantedScopes: tokens.grantedScopes,
      viaOssLoopback: tokens.viaOssLoopback,
    };
    await Keychain.setGenericPassword(provider, JSON.stringify(bundle), {
      service: `${KEYCHAIN_SERVICE_PREFIX}${provider}`,
    });
  }

  private async loadTokens(
    provider: PlanProviderId,
  ): Promise<StoredTokenBundle | undefined> {
    try {
      const credentials = await Keychain.getGenericPassword({
        service: `${KEYCHAIN_SERVICE_PREFIX}${provider}`,
      });
      if (!credentials) {
        return undefined;
      }
      return JSON.parse(credentials.password) as StoredTokenBundle;
    } catch {
      return undefined;
    }
  }

  private async clearTokens(provider: PlanProviderId): Promise<void> {
    try {
      await Keychain.resetGenericPassword({
        service: `${KEYCHAIN_SERVICE_PREFIX}${provider}`,
      });
    } catch {
      // Already gone — disconnect stays idempotent.
    }
  }

  // -- Connect ----------------------------------------------------------------

  async connectChatGPT(): Promise<void> {
    // Commercial flag first; otherwise the sideload-only OSS
    // loopback test; otherwise the existing unavailable behaviour.
    const useOssLoopback =
      __PHONE_AGENT__ && !chatgptPlanEnabled && chatgptOssLoopbackEnabled;
    if (!chatgptPlanEnabled && !useOssLoopback) {
      runInAction(() => {
        this.chatgpt = {
          status: 'unavailable',
          error:
            'Sign-in with ChatGPT is coming — Task Thread is waiting for OpenAI partner approval.',
        };
      });
      return;
    }
    runInAction(() => {
      this.chatgpt = {...this.chatgpt, status: 'connecting', error: undefined};
      if (!this.chatgptHostId) {
        // SIWC: generate the host id once and persist it for the
        // install's lifetime.
        this.chatgptHostId = `urn:uuid:${uuidv4()}`;
      }
    });
    try {
      // Keep the literal compile-time guard at the require boundary so Metro
      // drops the OSS implementation and its native dependency from prod.
      const tokens =
        __PHONE_AGENT__ && useOssLoopback
          ? await require('../api/providerConnect/ossLoopback').connectChatGPTOssLoopback(
              {
                issuedClientId: this.chatgpt.issuedClientId,
                extAgentHostId: this.chatgptHostId!,
              },
            )
          : await connectChatGPT({
              issuedClientId: this.chatgpt.issuedClientId,
              extAgentHostId: this.chatgptHostId!,
            });
      await this.saveTokens('chatgpt', tokens);
      runInAction(() => {
        this.chatgpt = {
          status: 'connected',
          accountLabel: tokens.accountLabel ?? this.chatgpt.accountLabel,
          expiresAt: tokens.expiresAt,
          issuedClientId: tokens.issuedClientId ?? this.chatgpt.issuedClientId,
          viaOssLoopback: tokens.viaOssLoopback,
        };
      });
    } catch (error: any) {
      const message =
        error?.message || 'Could not connect your ChatGPT account.';
      runInAction(() => {
        this.chatgpt = {
          ...this.chatgpt,
          status: 'error',
          error: useOssLoopback
            ? `${message} (Sideload-only test sign-in.)`
            : message,
        };
      });
    }
  }

  async connectGrok(): Promise<void> {
    if (!grokPlanEnabled) {
      runInAction(() => {
        this.grok = {
          status: 'unavailable',
          error:
            'Grok plan sign-in is not available yet — you can connect Grok with an API key below instead.',
        };
      });
      return;
    }
    runInAction(() => {
      this.grok = {...this.grok, status: 'connecting', error: undefined};
    });
    try {
      const tokens = await connectGrok((device: GrokDeviceCode) => {
        runInAction(() => {
          this.grok = {
            ...this.grok,
            pendingUserCode: device.userCode,
            pendingVerificationUrl: device.verificationUrl,
          };
        });
      });
      await this.saveTokens('grok', tokens);
      runInAction(() => {
        this.grok = {
          status: 'connected',
          accountLabel: tokens.accountLabel,
          expiresAt: tokens.expiresAt,
        };
      });
    } catch (error: any) {
      runInAction(() => {
        this.grok = {
          ...this.grok,
          status: 'error',
          error: error?.message || 'Could not connect your Grok account.',
          pendingUserCode: undefined,
          pendingVerificationUrl: undefined,
        };
      });
    }
  }

  connect(provider: PlanProviderId): Promise<void> {
    return provider === 'chatgpt' ? this.connectChatGPT() : this.connectGrok();
  }

  async disconnect(provider: PlanProviderId): Promise<void> {
    await this.clearTokens(provider);
    runInAction(() => {
      this.setState(provider, disconnectedState());
    });
  }

  // -- Token access -------------------------------------------------------------

  /**
   * A currently-valid access token for the provider, refreshing first
   * when the stored token is expired (or inside the refresh skew).
   * Returns undefined when not connected. On refresh failure the
   * connection is marked `error` and the stored tokens are cleared —
   * the refresh token is dead (revoked/rotated away), so keeping it
   * would loop the same failure on every chat.
   */
  async getValidAccessToken(
    provider: PlanProviderId,
  ): Promise<string | undefined> {
    const bundle = await this.loadTokens(provider);
    if (!bundle) {
      return undefined;
    }
    if (bundle.expiresAt - Date.now() > REFRESH_SKEW_MS) {
      return bundle.accessToken;
    }
    if (!bundle.refreshToken) {
      runInAction(() => {
        this.setState(provider, {
          ...this.stateFor(provider),
          status: 'error',
          error: 'Your sign-in has expired. Please connect again.',
        });
      });
      await this.clearTokens(provider);
      return undefined;
    }
    try {
      // OSS-loopback accounts refresh through the loopback token
      // form; commercial accounts through app-auth. The marker
      // comes from the stored bundle, so it survives restarts;
      // bundles saved before the marker existed default to the
      // commercial path (undefined = false).
      const viaOssLoopback = bundle.viaOssLoopback === true;
      const refreshed =
        provider === 'chatgpt'
          ? __PHONE_AGENT__ && viaOssLoopback
            ? await require('../api/providerConnect/ossLoopback').refreshChatGPTOssTokens(
                {
                  refreshToken: bundle.refreshToken,
                  issuedClientId: this.chatgpt.issuedClientId ?? '',
                },
              )
            : await refreshChatGPTTokens({
                refreshToken: bundle.refreshToken,
                issuedClientId: this.chatgpt.issuedClientId ?? '',
                extAgentHostId: this.chatgptHostId ?? '',
              })
          : await refreshGrokTokens(bundle.refreshToken);
      // Refresh tokens rotate: a response without a new one keeps the
      // old one only when the provider did not rotate (app-auth
      // signals that with refreshToken === undefined).
      const merged: OAuthTokens = {
        ...refreshed,
        refreshToken: refreshed.refreshToken ?? bundle.refreshToken,
        idToken: refreshed.idToken ?? bundle.idToken,
        grantedScopes: refreshed.grantedScopes ?? bundle.grantedScopes,
        viaOssLoopback: refreshed.viaOssLoopback ?? bundle.viaOssLoopback,
      };
      await this.saveTokens(provider, merged);
      runInAction(() => {
        this.setState(provider, {
          ...this.stateFor(provider),
          status: 'connected',
          expiresAt: merged.expiresAt,
          accountLabel:
            merged.accountLabel ?? this.stateFor(provider).accountLabel,
          error: undefined,
          viaOssLoopback:
            merged.viaOssLoopback ?? this.stateFor(provider).viaOssLoopback,
        });
      });
      return merged.accessToken;
    } catch (error: any) {
      await this.clearTokens(provider);
      runInAction(() => {
        this.setState(provider, {
          status: 'error',
          error:
            error?.message ||
            'Your sign-in could not be renewed. Please connect again.',
        });
      });
      return undefined;
    }
  }

  /**
   * Force one refresh after a 401 (the stored token looked valid but
   * the server rejected it). Returns the new token, or undefined when
   * refresh fails — the connection is then in `error` state and the
   * caller surfaces that instead of crashing the chat.
   */
  async forceRefresh(provider: PlanProviderId): Promise<string | undefined> {
    const bundle = await this.loadTokens(provider);
    if (!bundle?.refreshToken) {
      return undefined;
    }
    // Mark the stored bundle expired so getValidAccessToken refreshes.
    await Keychain.setGenericPassword(
      provider,
      JSON.stringify({...bundle, expiresAt: 0}),
      {service: `${KEYCHAIN_SERVICE_PREFIX}${provider}`},
    );
    return this.getValidAccessToken(provider);
  }
}

export const providerAuthStore = new ProviderAuthStore();
