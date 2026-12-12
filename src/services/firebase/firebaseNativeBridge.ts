/**
 * Safe JS Wrapper for `NativeFirebaseBridge` (`FirebaseBridgeModule.kt`).
 *
 * Bridges Task Thread's React Native layer directly to the official native
 * Firebase Android SDKs (`firebase-bom:34.2.0`):
 * - Firebase Authentication
 * - Cloud Firestore
 * - Firebase AI Logic (Gemini 4)
 * - Firebase Remote Config
 * - Firebase Crashlytics
 * - Google Analytics for Firebase
 * - Firebase App Check (Play Integrity / Debug)
 *
 * PRIVACY INVARIANT:
 * Telemetry and cloud requests strictly honor `isContentNetworkAllowed()` from
 * `src/services/privacy/contentPolicy.ts`. When "Stay on this device" is active,
 * Crashlytics and Analytics collection are disabled natively and in JS.
 */

import type {Spec as NativeFirebaseBridgeSpec} from '../../specs/NativeFirebaseBridge';
import {
  assertContentNetworkAllowed,
  isContentNetworkAllowed,
} from '../privacy/contentPolicy';
import type {FirebaseAuthProviderId, FirebaseAuthUser} from './auth';

export interface FirebaseRemoteConfigValues {
  activated: boolean;
  gemini_primary_model: string;
  gemini_fast_model: string;
  hybrid_cloud_ai_enabled: boolean;
  featured_hub_pack_id: string;
  recommended_local_gguf: string;
}

export const DEFAULT_REMOTE_CONFIG_VALUES: FirebaseRemoteConfigValues = {
  activated: false,
  gemini_primary_model: 'gemini-4-hydrogen',
  gemini_fast_model: 'gemini-3.5-flash-lite',
  hybrid_cloud_ai_enabled: true,
  featured_hub_pack_id: 'dlc_mcp_github_shiproom',
  recommended_local_gguf: 'Qwen_Qwen3-0.6B-Q4_K_M',
};

export interface FirebaseBridgeStatus {
  available: boolean;
  initialized: boolean;
  telemetryEnabled: boolean;
  appCheckMode: 'debug' | 'play_integrity' | 'js_fallback';
  projectId: string;
  applicationId?: string;
  currentUser: FirebaseAuthUser | null;
}

export interface NativeGeminiResult {
  text: string;
  model: string;
  source: 'firebase-ai-logic-native';
}

/**
 * Enforces current Gemini 4 / 3.5 model IDs and upgrades any legacy deprecated
 * 1.5 / 2.0 / 2.5 model identifiers automatically.
 */
export function sanitizeGeminiModelId(
  rawModel: string | undefined | null,
  fast = false,
): string {
  const fallback = fast ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
  if (!rawModel || typeof rawModel !== 'string') {
    return fallback;
  }
  const trimmed = rawModel.trim();
  if (!trimmed || /^gemini-(1\.5|2\.0|2\.5)\b/i.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

function tryResolveTurboModule(): NativeFirebaseBridgeSpec | null {
  try {
    // Lazy require protects Jest test suites that partially mock `react-native`.
    const mod = require('../../specs/NativeFirebaseBridge');
    const resolved = (mod?.default ?? mod) as
      NativeFirebaseBridgeSpec | null | undefined;
    if (resolved && typeof resolved.getStatusJson === 'function') {
      return resolved;
    }
  } catch {
    // Running in Jest or on a platform without FirebaseBridgeModule
  }
  return null;
}

function parseNativeAuthUser(
  json: string,
  fallbackProvider: FirebaseAuthProviderId,
): FirebaseAuthUser {
  const parsed = JSON.parse(json) as Partial<FirebaseAuthUser>;
  if (typeof parsed.uid !== 'string' || !parsed.uid.trim())
    throw new Error('Firebase did not return a user.');
  return {
    uid: parsed.uid,
    email: typeof parsed.email === 'string' ? parsed.email : null,
    phoneNumber:
      typeof parsed.phoneNumber === 'string' ? parsed.phoneNumber : null,
    displayName:
      typeof parsed.displayName === 'string' ? parsed.displayName : null,
    photoURL: typeof parsed.photoURL === 'string' ? parsed.photoURL : null,
    emailVerified: Boolean(parsed.emailVerified),
    provider: (parsed.provider as FirebaseAuthProviderId) || fallbackProvider,
  };
}

export class FirebaseNativeBridgeClient {
  private cachedRemoteConfig: FirebaseRemoteConfigValues = {
    ...DEFAULT_REMOTE_CONFIG_VALUES,
  };
  private discoveredProjectId = '';

  constructor(
    private readonly moduleOverride?: NativeFirebaseBridgeSpec | null,
  ) {}

  private get mod(): NativeFirebaseBridgeSpec | null {
    if (this.moduleOverride !== undefined) {
      return this.moduleOverride;
    }
    return tryResolveTurboModule();
  }

  isNativeAvailable(): boolean {
    return this.mod !== null;
  }

  getDiscoveredProjectId(): string {
    return this.discoveredProjectId;
  }

  getCachedRemoteConfig(): FirebaseRemoteConfigValues {
    return {...this.cachedRemoteConfig};
  }

  async getStatus(): Promise<FirebaseBridgeStatus> {
    const mod = this.mod;
    if (!mod) {
      return {
        available: false,
        initialized: false,
        telemetryEnabled: false,
        appCheckMode: 'js_fallback',
        projectId: '',
        currentUser: null,
      };
    }
    try {
      const raw = JSON.parse(await mod.getStatusJson());
      const projectId =
        typeof raw.projectId === 'string' ? raw.projectId.trim() : '';
      if (projectId) {
        this.discoveredProjectId = projectId;
      }
      return {
        available: Boolean(raw.available),
        initialized: Boolean(raw.initialized),
        telemetryEnabled: Boolean(raw.telemetryEnabled),
        appCheckMode:
          raw.appCheckMode === 'debug' || raw.appCheckMode === 'play_integrity'
            ? raw.appCheckMode
            : 'js_fallback',
        projectId,
        applicationId:
          typeof raw.applicationId === 'string' ? raw.applicationId : undefined,
        currentUser:
          raw.currentUser && typeof raw.currentUser === 'object'
            ? parseNativeAuthUser(JSON.stringify(raw.currentUser), 'anonymous')
            : null,
      };
    } catch {
      return {
        available: false,
        initialized: false,
        telemetryEnabled: false,
        appCheckMode: 'js_fallback',
        projectId: '',
        currentUser: null,
      };
    }
  }

  async hasCrashReports(): Promise<boolean> {
    try {
      return (await this.mod?.hasCrashReports()) === true;
    } catch {
      return false;
    }
  }

  async handleCrashReports(send: boolean): Promise<boolean> {
    if (send) assertContentNetworkAllowed('Sharing crash reports');
    return (await this.mod?.handleCrashReports(send)) === true;
  }

  async setTelemetryEnabled(enabled: boolean): Promise<boolean> {
    const mod = this.mod;
    const effective = Boolean(enabled && isContentNetworkAllowed());
    if (!mod) {
      return effective;
    }
    try {
      return await mod.setTelemetryEnabled(effective);
    } catch {
      return false;
    }
  }

  async signInAnonymously(): Promise<FirebaseAuthUser | null> {
    assertContentNetworkAllowed('Signing in anonymously to Firebase');
    const mod = this.mod;
    if (!mod) {
      return null;
    }
    const raw = await mod.signInAnonymously();
    return parseNativeAuthUser(raw, 'anonymous');
  }

  async signUpWithEmail(
    email: string,
    password: string,
    displayName = '',
  ): Promise<FirebaseAuthUser | null> {
    assertContentNetworkAllowed('Signing up with Email & Password');
    const mod = this.mod;
    if (!mod) {
      return null;
    }
    const raw = await mod.signUpWithEmail(email, password, displayName);
    return parseNativeAuthUser(raw, 'password');
  }

  async signInWithEmail(
    email: string,
    password: string,
  ): Promise<FirebaseAuthUser | null> {
    assertContentNetworkAllowed('Signing in with Email & Password');
    const mod = this.mod;
    if (!mod) {
      return null;
    }
    const raw = await mod.signInWithEmail(email, password);
    return parseNativeAuthUser(raw, 'password');
  }

  async signInWithGoogleIdToken(
    idToken: string,
  ): Promise<FirebaseAuthUser | null> {
    assertContentNetworkAllowed('Signing in with Google');
    const mod = this.mod;
    if (!mod) {
      return null;
    }
    const raw = await mod.signInWithGoogleIdToken(idToken);
    return parseNativeAuthUser(raw, 'google');
  }

  async sendPasswordReset(email: string): Promise<boolean> {
    assertContentNetworkAllowed('Sending Firebase password reset email');
    const mod = this.mod;
    if (!mod) {
      return false;
    }
    return mod.sendPasswordReset(email);
  }

  async getIdToken(forceRefresh = false): Promise<string | null> {
    if (!isContentNetworkAllowed()) {
      return null;
    }
    const mod = this.mod;
    if (!mod) {
      return null;
    }
    try {
      return await mod.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  }

  async getAppCheckToken(forceRefresh = false): Promise<string | null> {
    if (!isContentNetworkAllowed()) {
      return null;
    }
    const mod = this.mod;
    if (!mod || typeof mod.getAppCheckToken !== 'function') {
      return null;
    }
    try {
      return await mod.getAppCheckToken(forceRefresh);
    } catch {
      return null;
    }
  }

  async signOut(): Promise<boolean> {
    const mod = this.mod;
    if (!mod) {
      return true;
    }
    try {
      return await mod.signOut();
    } catch {
      return false;
    }
  }

  async firestoreSetDoc(
    collectionPath: string,
    docId: string,
    payload: Record<string, unknown>,
  ): Promise<boolean> {
    assertContentNetworkAllowed(
      `Writing ${collectionPath}/${docId} to Firestore`,
    );
    const mod = this.mod;
    if (!mod) {
      return false;
    }
    return mod.firestoreSetDoc(collectionPath, docId, JSON.stringify(payload));
  }

  async firestoreGetDoc<T = Record<string, unknown>>(
    collectionPath: string,
    docId: string,
  ): Promise<T | null> {
    assertContentNetworkAllowed(
      `Reading ${collectionPath}/${docId} from Firestore`,
    );
    const mod = this.mod;
    if (!mod) {
      return null;
    }
    const raw = await mod.firestoreGetDoc(collectionPath, docId);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as T;
  }

  async firestoreDeleteDoc(
    collectionPath: string,
    docId: string,
  ): Promise<boolean> {
    assertContentNetworkAllowed(
      `Deleting ${collectionPath}/${docId} from Firestore`,
    );
    const mod = this.mod;
    if (!mod) {
      return false;
    }
    return mod.firestoreDeleteDoc(collectionPath, docId);
  }

  async fetchRemoteConfig(): Promise<FirebaseRemoteConfigValues> {
    if (!isContentNetworkAllowed()) {
      return this.getCachedRemoteConfig();
    }
    const mod = this.mod;
    if (!mod) {
      return this.getCachedRemoteConfig();
    }
    try {
      const parsed = JSON.parse(
        await mod.fetchRemoteConfig(),
      ) as Partial<FirebaseRemoteConfigValues>;
      this.cachedRemoteConfig = {
        activated: Boolean(parsed.activated),
        gemini_primary_model: sanitizeGeminiModelId(
          parsed.gemini_primary_model,
          false,
        ),
        gemini_fast_model: sanitizeGeminiModelId(
          parsed.gemini_fast_model,
          true,
        ),
        hybrid_cloud_ai_enabled:
          typeof parsed.hybrid_cloud_ai_enabled === 'boolean'
            ? parsed.hybrid_cloud_ai_enabled
            : true,
        featured_hub_pack_id:
          typeof parsed.featured_hub_pack_id === 'string' &&
          parsed.featured_hub_pack_id.trim()
            ? parsed.featured_hub_pack_id.trim()
            : DEFAULT_REMOTE_CONFIG_VALUES.featured_hub_pack_id,
        recommended_local_gguf:
          typeof parsed.recommended_local_gguf === 'string' &&
          parsed.recommended_local_gguf.trim()
            ? parsed.recommended_local_gguf.trim()
            : DEFAULT_REMOTE_CONFIG_VALUES.recommended_local_gguf,
      };
    } catch {
      // Keep cached/default values when offline or unconfigured
    }
    return this.getCachedRemoteConfig();
  }

  async generateGeminiContent(input: {
    modelName?: string;
    systemInstruction?: string;
    prompt: string;
    fast?: boolean;
  }): Promise<NativeGeminiResult | null> {
    assertContentNetworkAllowed('Generating with Firebase AI Logic');
    const mod = this.mod;
    if (!mod) {
      return null;
    }
    const rc = this.cachedRemoteConfig;
    const modelName = sanitizeGeminiModelId(
      input.modelName ||
        (input.fast ? rc.gemini_fast_model : rc.gemini_primary_model),
      Boolean(input.fast),
    );
    const raw = await mod.generateGeminiContent(
      modelName,
      input.systemInstruction || '',
      input.prompt,
    );
    const parsed = JSON.parse(raw) as {text?: string; model?: string};
    return {
      text: typeof parsed.text === 'string' ? parsed.text : '',
      model: sanitizeGeminiModelId(
        parsed.model || modelName,
        Boolean(input.fast),
      ),
      source: 'firebase-ai-logic-native',
    };
  }

  logAnalyticsEvent(
    name: string,
    params: Record<string, string | number | boolean> = {},
  ): void {
    if (!isContentNetworkAllowed()) {
      return;
    }
    const mod = this.mod;
    if (!mod) {
      return;
    }
    try {
      mod.logAnalyticsEvent(name, JSON.stringify(params));
    } catch {
      // Analytics must never interrupt UI work
    }
  }

  logScreenView(screenName: string): void {
    if (!isContentNetworkAllowed() || !screenName.trim()) {
      return;
    }
    const mod = this.mod;
    if (!mod) {
      return;
    }
    try {
      mod.logScreenView(screenName.trim());
    } catch {
      // Screen view logging must never interrupt navigation
    }
  }

  recordNonFatalError(stage: string, message: string, stack = ''): void {
    if (!isContentNetworkAllowed()) {
      return;
    }
    const mod = this.mod;
    if (!mod) {
      return;
    }
    try {
      mod.recordNonFatalError(stage || 'unknown', message || 'Error', stack);
    } catch {
      // Crashlytics logging must never throw inside an ErrorBoundary
    }
  }

  setStartupStage(stage: string): void {
    if (!isContentNetworkAllowed()) {
      return;
    }
    const mod = this.mod;
    if (!mod) {
      return;
    }
    try {
      mod.setStartupStage(stage);
    } catch {
      // Breadcrumb recording must never throw
    }
  }
}

export const firebaseNativeBridge = new FirebaseNativeBridgeClient();
