import type {Spec as NativeFirebaseBridgeSpec} from '../../specs/NativeFirebaseBridge';
import {
  applyContentPolicy,
  ContentNetworkBlockedError,
} from '../privacy/contentPolicy';
import {
  DEFAULT_REMOTE_CONFIG_VALUES,
  FirebaseAuthService,
  FirebaseCloudClient,
  FirebaseNativeBridgeClient,
  FirebaseUnconfiguredError,
  FirestoreDatabaseService,
  HybridGeminiService,
  sanitizeGeminiModelId,
  type FirebaseEnvironmentConfig,
} from '../firebase';
import {ThreadHubStore} from '../../store/ThreadHubStore';

const TEST_FIREBASE_CONFIG: FirebaseEnvironmentConfig = {
  projectId: 'example-taskthread',
  hostingOrigin: 'https://example-taskthread.web.app',
  functionsBaseUrl: 'https://example-taskthread.web.app/v1',
};

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: async (key: string) => map.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

function createMockNativeSpec(
  overrides: Partial<NativeFirebaseBridgeSpec> = {},
): NativeFirebaseBridgeSpec {
  return {
    getStatusJson: jest.fn(async () =>
      JSON.stringify({
        available: true,
        initialized: true,
        telemetryEnabled: true,
        appCheckMode: 'play_integrity',
        projectId: TEST_FIREBASE_CONFIG.projectId,
        applicationId: 'com.taskthread.app',
        currentUser: null,
      }),
    ),
    pickAgreementTime: jest.fn(async () => 0),
    scheduleAgreementReminder: jest.fn(async () => true),
    cancelAgreementReminder: jest.fn(async () => true),
    hasCrashReports: jest.fn(async () => true),
    handleCrashReports: jest.fn(async () => true),
    setTelemetryEnabled: jest.fn(async (enabled: boolean) => enabled),
    signInAnonymously: jest.fn(async () =>
      JSON.stringify({
        uid: 'native_anon_1',
        email: null,
        phoneNumber: null,
        displayName: 'Native Local',
        photoURL: null,
        emailVerified: false,
        provider: 'anonymous',
      }),
    ),
    signUpWithEmail: jest.fn(
      async (email: string, _pw: string, displayName: string) =>
        JSON.stringify({
          uid: 'native_email_1',
          email,
          phoneNumber: null,
          displayName: displayName || 'Native Creator',
          photoURL: null,
          emailVerified: false,
          provider: 'password',
        }),
    ),
    signInWithEmail: jest.fn(async (email: string) =>
      JSON.stringify({
        uid: 'native_email_1',
        email,
        phoneNumber: null,
        displayName: 'Native Creator',
        photoURL: null,
        emailVerified: true,
        provider: 'password',
      }),
    ),
    signInWithGoogleIdToken: jest.fn(async () =>
      JSON.stringify({
        uid: 'native_google_1',
        email: 'creator@gmail.com',
        phoneNumber: null,
        displayName: 'Google Native',
        photoURL: null,
        emailVerified: true,
        provider: 'google',
      }),
    ),
    sendPasswordReset: jest.fn(async () => true),
    getIdToken: jest.fn(async () => 'jwt_id_token_native_123'),
    getAppCheckToken: jest.fn(async () => 'appcheck_tok_123'),
    signOut: jest.fn(async () => true),
    firestoreSetDoc: jest.fn(async () => true),
    firestoreGetDoc: jest.fn(async () =>
      JSON.stringify({
        uid: 'native_email_1',
        displayName: 'Native Creator',
        handle: '@native.creator',
        provider: 'password',
        email: 'rami@taskthread.app',
        phoneNumber: null,
        updatedAt: 1731000000000,
      }),
    ),
    firestoreDeleteDoc: jest.fn(async () => true),
    fetchRemoteConfig: jest.fn(async () =>
      JSON.stringify({
        activated: true,
        gemini_primary_model: 'gemini-4-hydrogen',
        gemini_fast_model: 'gemini-3.5-flash-lite',
        hybrid_cloud_ai_enabled: true,
        featured_hub_pack_id: 'dlc_mcp_github_shiproom',
        recommended_local_gguf: 'Qwen_Qwen3-0.6B-Q4_K_M',
      }),
    ),
    generateGeminiContent: jest.fn(async (modelName: string) =>
      JSON.stringify({
        text: '• Priority: Ship v0.40.1\n• Connection: #release + #firebase\n• Next: Verify APK',
        model: modelName,
        source: 'firebase-ai-logic-native',
      }),
    ),
    logAnalyticsEvent: jest.fn(),
    logScreenView: jest.fn(),
    recordNonFatalError: jest.fn(),
    setStartupStage: jest.fn(),
    ...overrides,
  };
}

describe('Native Firebase Bridge + Gemini 4 Hybrid Router', () => {
  beforeEach(() => {
    applyContentPolicy({hydrated: true, localOnly: false});
  });

  afterEach(() => {
    applyContentPolicy({hydrated: true, localOnly: true});
  });

  it('requires content permission to send a saved report, allows deletion locally and never enables analytics', async () => {
    const spec = createMockNativeSpec();
    const bridge = new FirebaseNativeBridgeClient(spec);
    expect(await bridge.hasCrashReports()).toBe(true);
    applyContentPolicy({hydrated: true, localOnly: true});
    await expect(bridge.handleCrashReports(true)).rejects.toBeInstanceOf(
      ContentNetworkBlockedError,
    );
    await bridge.handleCrashReports(false);
    expect(spec.handleCrashReports).toHaveBeenCalledTimes(1);
    expect(spec.handleCrashReports).toHaveBeenCalledWith(false);
    expect(spec.setTelemetryEnabled).not.toHaveBeenCalled();
  });

  it('sends only schedule metadata, pulls execution markers, and clears them on sign out', async () => {
    const records = new Map<string, any>();
    const spec = createMockNativeSpec({
      getStatusJson: async () =>
        JSON.stringify({
          initialized: true,
          currentUser: {uid: 'person', provider: 'password'},
        }),
      firestoreSetDoc: jest.fn(async (path, id, value) => {
        records.set(id, JSON.parse(value));
        return true;
      }),
      firestoreGetDoc: jest.fn(async (path, id) =>
        records.has(id) ? JSON.stringify(records.get(id)) : null,
      ),
    });
    const bridge = new FirebaseNativeBridgeClient(spec);
    const store = new ThreadHubStore(
      createMemoryStorage(),
      undefined,
      new FirebaseAuthService(bridge),
      undefined,
      bridge,
    );
    await store.load();
    store.user = {...store.user, uid: 'person', provider: 'password'};
    expect(store.wakes.some(w => w.enabled)).toBe(false);
    const id = 'wake_morning_brief';
    await store.toggleWake(id);
    expect(spec.firestoreSetDoc).toHaveBeenCalledWith(
      'users/person/wakes',
      id,
      expect.any(String),
    );
    expect(Object.keys(records.get(id)).sort()).toEqual([
      'enabled',
      'id',
      'nextRunAt',
      'timeZone',
      'updatedAt',
      'version',
    ]);
    expect(records.get(id).nextRunAt).toBeGreaterThan(Date.now());
    expect(new Date(records.get(id).nextRunAt).getHours()).toBe(8);
    records.get(id).lastRunAt = 123;
    await store.syncWakes();
    expect(store.wakes[0].lastRunAt).toBe(123);
    await store.signOutAccount();
    expect(store.wakes[0].enabled).toBe(false);
  });

  it('does not report success for a pending schedule update and reconciles on refresh', async () => {
    const id = 'wake_morning_brief';
    const spec = createMockNativeSpec({
      getStatusJson: async () =>
        JSON.stringify({
          initialized: true,
          currentUser: {uid: 'owner', provider: 'password'},
        }),
      firestoreSetDoc: jest.fn().mockRejectedValue(new Error('offline')),
      firestoreGetDoc: async (_, key) =>
        key === id
          ? JSON.stringify({
              id,
              enabled: true,
              version: 2,
              nextRunAt: Date.now() + 1000,
            })
          : null,
    });
    const store = new ThreadHubStore(
      createMemoryStorage(),
      undefined,
      undefined,
      undefined,
      new FirebaseNativeBridgeClient(spec),
    );
    await store.load();
    store.user = {...store.user, uid: 'owner', provider: 'password'};
    await store.toggleWake(id);
    expect(store.wakeNotice).toMatch(/unconfirmed/);
    expect(store.wakes[0].enabled).toBe(false);
    await store.syncWakes();
    expect(store.wakeNotice).toBe('');
    expect(store.wakes[0].enabled).toBe(true);
  });

  it('does not silently enable old demo schedules, send mismatched account data or bypass local-only mode', async () => {
    const spec = createMockNativeSpec();
    const bridge = new FirebaseNativeBridgeClient(spec);
    const storage = createMemoryStorage();
    storage.getItem = async () =>
      JSON.stringify({
        user: {provider: 'password', uid: 'old-user'},
        wakes: [{id: 'wake_morning_brief', enabled: true}],
      });
    const store = new ThreadHubStore(
      storage,
      undefined,
      undefined,
      undefined,
      bridge,
    );
    await store.toggleWake('wake_morning_brief');
    expect(store.wakes[0].enabled).toBe(false);
    applyContentPolicy({hydrated: true, localOnly: true});
    await store.toggleWake('wake_morning_brief');
    expect(spec.getStatusJson).toHaveBeenCalledTimes(1);
    expect(spec.firestoreSetDoc).not.toHaveBeenCalled();
  });

  it('upgrades deprecated Gemini 1.5 / 2.0 / 2.5 model IDs to Gemini 4 / 3.5 defaults', () => {
    expect(sanitizeGeminiModelId('gemini-1.5-pro')).toBe('gemini-4-hydrogen');
    expect(sanitizeGeminiModelId('gemini-2.0-flash')).toBe('gemini-4-hydrogen');
    expect(sanitizeGeminiModelId('gemini-2.5-flash', true)).toBe(
      'gemini-3.5-flash-lite',
    );
    expect(sanitizeGeminiModelId('gemini-4-hydrogen')).toBe(
      'gemini-4-hydrogen',
    );
    expect(sanitizeGeminiModelId('gemini-4-neon')).toBe('gemini-4-neon');
  });

  it('delegates Auth, Firestore, Remote Config, App Check, and Telemetry to FirebaseBridgeModule when available', async () => {
    const spec = createMockNativeSpec();
    const bridge = new FirebaseNativeBridgeClient(spec);
    const auth = new FirebaseAuthService(bridge);
    const firestore = new FirestoreDatabaseService(bridge);

    const status = await bridge.getStatus();
    expect(status.initialized).toBe(true);
    expect(status.appCheckMode).toBe('play_integrity');
    expect(bridge.getDiscoveredProjectId()).toBe(
      TEST_FIREBASE_CONFIG.projectId,
    );
    expect(await bridge.getAppCheckToken(false)).toBe('appcheck_tok_123');

    const rc = await bridge.fetchRemoteConfig();
    expect(rc).toEqual({
      ...DEFAULT_REMOTE_CONFIG_VALUES,
      activated: true,
    });

    const user = await auth.signUpWithEmail(
      'rami@taskthread.app',
      'secret123',
      'Native Creator',
    );
    expect(user.uid).toBe('native_email_1');
    expect(spec.signUpWithEmail).toHaveBeenCalledWith(
      'rami@taskthread.app',
      'secret123',
      'Native Creator',
    );

    await firestore.saveUserProfile({
      uid: user.uid,
      displayName: user.displayName || 'Native Creator',
      handle: '@native.creator',
      provider: user.provider,
      email: user.email,
      phoneNumber: null,
      updatedAt: 1731000000000,
    });
    expect(spec.firestoreSetDoc).toHaveBeenCalled();

    const loaded = await firestore.getUserProfile(user.uid);
    expect(loaded?.handle).toBe('@native.creator');
  });

  it('strictly blocks Telemetry, Native AI Logic, and Cloud Functions when PrivacyStore localOnly is true', async () => {
    applyContentPolicy({hydrated: true, localOnly: true});
    const spec = createMockNativeSpec();
    const bridge = new FirebaseNativeBridgeClient(spec);
    const hybrid = new HybridGeminiService(bridge, TEST_FIREBASE_CONFIG);

    // Telemetry must be suppressed when "Stay on this device" is active
    bridge.logScreenView('ThreadHome');
    bridge.logAnalyticsEvent('test_event', {foo: 'bar'});
    bridge.recordNonFatalError('stores-init', 'boom', 'stack');
    expect(spec.logScreenView).not.toHaveBeenCalled();
    expect(spec.logAnalyticsEvent).not.toHaveBeenCalled();
    expect(spec.recordNonFatalError).not.toHaveBeenCalled();

    await expect(
      hybrid.generate({prompt: 'Summarize my private notes'}),
    ).rejects.toThrow(ContentNetworkBlockedError);
    expect(spec.generateGeminiContent).not.toHaveBeenCalled();
  });

  it('uses Native Firebase AI Logic first and falls back to Cloud Functions /v1/ai/generate with Bearer and App Check headers', async () => {
    const spec = createMockNativeSpec();
    const bridge = new FirebaseNativeBridgeClient(spec);
    const cloudCalls: Array<{
      url: string;
      auth?: string;
      appCheck?: string;
    }> = [];
    const fetcher = jest.fn(async (url: string, init: RequestInit) => {
      const hdrs = init.headers as Record<string, string>;
      cloudCalls.push({
        url,
        auth: hdrs?.Authorization,
        appCheck: hdrs?.['X-Firebase-AppCheck'],
      });
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            text: '• Cloud fallback pulse',
            model: 'gemini-4-hydrogen',
          }),
      };
    });

    const hybrid = new HybridGeminiService(
      bridge,
      TEST_FIREBASE_CONFIG,
      fetcher,
    );

    // Tier 1: Native Firebase AI Logic succeeds
    const res1 = await hybrid.generate({prompt: 'Synthesize #release dots'});
    expect(res1.source).toBe('firebase-ai-logic-native');
    expect(res1.model).toBe('gemini-4-hydrogen');
    expect(fetcher).not.toHaveBeenCalled();

    // Tier 2: Native Firebase AI Logic throws -> falls back to Cloud Functions with Bearer ID + App Check tokens
    (spec.generateGeminiContent as jest.Mock).mockRejectedValueOnce(
      new Error('AI Logic unavailable on emulator'),
    );
    const res2 = await hybrid.generate({prompt: 'Synthesize #release dots'});
    expect(res2.source).toBe('firebase-cloud-functions');
    expect(res2.text).toContain('Cloud fallback pulse');
    expect(cloudCalls).toHaveLength(1);
    expect(cloudCalls[0].url).toBe(
      'https://example-taskthread.web.app/v1/ai/generate',
    );
    expect(cloudCalls[0].auth).toBe('Bearer jwt_id_token_native_123');
    expect(cloudCalls[0].appCheck).toBe('appcheck_tok_123');
  });

  it('throws FirebaseUnconfiguredError on OSS builds without backend config while still enforcing ContentNetworkBlockedError first', async () => {
    const unconfiguredClient = new FirebaseCloudClient(
      undefined,
      jest.fn(),
      new FirebaseNativeBridgeClient(null),
    );
    const unconfiguredHybrid = new HybridGeminiService(
      new FirebaseNativeBridgeClient(null),
    );

    // Offline privacy gate takes precedence when localOnly is true
    applyContentPolicy({hydrated: true, localOnly: true});
    await expect(
      unconfiguredClient.pullCollaborativeSpaceRows('space-1'),
    ).rejects.toThrow(ContentNetworkBlockedError);
    await expect(
      unconfiguredHybrid.generate({prompt: 'Test offline guard'}),
    ).rejects.toThrow(ContentNetworkBlockedError);

    // When localOnly is off and no project config exists, refuse network egress cleanly
    applyContentPolicy({hydrated: true, localOnly: false});
    await expect(
      unconfiguredClient.pullCollaborativeSpaceRows('space-1'),
    ).rejects.toThrow(FirebaseUnconfiguredError);
    await expect(
      unconfiguredHybrid.generate({prompt: 'Test OSS guard'}),
    ).rejects.toThrow(FirebaseUnconfiguredError);
  });

  it('integrates ThreadHubStore.refreshFirebaseBridge and runHybridGeminiBrief end-to-end', async () => {
    const spec = createMockNativeSpec();
    const bridge = new FirebaseNativeBridgeClient(spec);
    const auth = new FirebaseAuthService(bridge);
    const firestore = new FirestoreDatabaseService(bridge);
    const client = new FirebaseCloudClient(TEST_FIREBASE_CONFIG, fetch, bridge);
    const hybrid = new HybridGeminiService(bridge, TEST_FIREBASE_CONFIG);

    const store = new ThreadHubStore(
      createMemoryStorage(),
      client,
      auth,
      firestore,
      bridge,
      hybrid,
    );

    await store.captureThoughtDot(
      '#release Ship Task Thread v0.40.1 with @rami',
    );
    const status = await store.refreshFirebaseBridge();
    expect(status.initialized).toBe(true);
    expect(status.projectId).toBe(TEST_FIREBASE_CONFIG.projectId);
    expect(store.remoteConfig.gemini_primary_model).toBe('gemini-4-hydrogen');

    const pulse = await store.runHybridGeminiBrief(['Verify Play APK']);
    expect(pulse.model).toBe('gemini-4-hydrogen');
    expect(store.lastHybridBrief?.text).toContain('Priority');
  });
});
