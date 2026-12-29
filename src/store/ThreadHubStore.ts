import {avatarPresence} from '../services/avatarPresence';
/**
 * ThreadHubStore — Plan 3 Community Marketplace & Cloud Sync Store
 *
 * Powers:
 * - Pillar B: Optional progressive Firebase Auth identity (`anonymous` -> `google` / `github`)
 *   and cross-device Cloud Sync status.
 * - Pillar C: Thread Hub Marketplace for browsing, installing, rating, and publishing
 *   community Threads (`Pal`), reusable `/skills` (`SKILL.md`), Patterns, and Space Templates.
 * - Pillar D: Live Publishable & Collaborative Spaces registry (`publishedSpaces`).
 * - Pillar E: Multiplayer Shared Projects registry (`sharedProjects`).
 *
 * Respects `privacyStore.localOnly` ("Stay on this device") via `firebaseCloudClient`.
 */

import {isContentNetworkAllowed} from '../services/privacy/contentPolicy';
import {wakePreference} from '../services/firebase/alwaysOnAssistant';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {makeAutoObservable, runInAction} from 'mobx';
import 'react-native-get-random-values';
import {v4 as uuidv4} from 'uuid';

import {
  buildConnectedThoughtDot,
  buildTodayPulse,
  checkToolPolicy,
  computeDeterministicArgsHash,
  consolidateDailyNotesIntoMemory,
  DEFAULT_ASSISTANT_POLICY,
  DEFAULT_CORE_MEMORY_DOCS,
  DEFAULT_PROACTIVE_WAKES,
  DEFAULT_REMOTE_CONFIG_VALUES,
  firebaseAuthService,
  firebaseCloudClient,
  firebaseNativeBridge,
  firestoreDatabaseService,
  formatCoreDocsPrompt,
  hybridGeminiService,
  OFFICIAL_MCP_DLC_PACKS,
  PENDING_ACTION_TTL_MS,
  type AssistantPolicyConfig,
  type AuditLogEntry,
  type CoreDocKind,
  type CoreMemoryDocs,
  type DailyNoteRecord,
  type FirebaseAuthProviderId,
  type FirebaseAuthService,
  type FirebaseAuthUser,
  type FirebaseBridgeStatus,
  type FirebaseCloudClient,
  type FirebaseNativeBridgeClient,
  type FirebaseRemoteConfigValues,
  type FirestoreDatabaseService,
  type HubItem,
  type HubItemKind,
  type HybridGeminiResponse,
  type HybridGeminiService,
  type McpPluginPack,
  type PendingActionRecord,
  type PolicyVerdict,
  type ProactiveWakeSchedule,
  type PublishedSpaceRecord,
  type SharedProjectEnvelope,
  type SpaceVisibility,
  type ThoughtDot,
  type TodayPulseSummary,
} from '../services/firebase';
import type {Space} from '../services/spaces/types';
import type {
  WorkspaceProject,
  WorkspaceResource,
  WorkspaceTask,
} from '../services/workspace/types';

export const THREAD_HUB_STORAGE_KEY = 'TaskThread.FirebaseHub.v1';

export type AuthProviderKind = FirebaseAuthProviderId;

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  handle: string;
  email?: string | null;
  phoneNumber?: string | null;
  provider: AuthProviderKind;
  linkedAt: number;
}

export const CURATED_HUB_ITEMS: HubItem[] = [
  {
    id: 'hub_thread_arch_reviewer',
    kind: 'thread',
    title: 'Systems Architect & Spec Critic',
    description:
      'Turns rough product ideas into concrete API contracts, threat models, and milestone checklists.',
    creatorId: 'taskthread_official',
    creatorName: 'Task Thread Studio',
    tags: ['architecture', 'engineering', 'planning'],
    requiredTalents: ['calculate', 'run_javascript'],
    installsCount: 1420,
    averageRating: 4.9,
    moderationStatus: 'approved',
    payload: {
      name: 'Systems Architect',
      systemPrompt:
        'You are a principal systems architect. Break every proposal into data models, failure modes, security boundaries, and phased milestones.',
      color: ['#FFE5B4', '#1E2430'],
    },
    createdAt: 1731000000000,
    updatedAt: 1731000000000,
  },
  {
    id: 'hub_skill_meeting_brief',
    kind: 'skill',
    title: '/standup-brief — Executive Decision Brief',
    description:
      'Distills a meeting transcript or chaotic thread into Decisions Made, Open Risks, and Owner-Assigned Tasks.',
    creatorId: 'taskthread_official',
    creatorName: 'Task Thread Studio',
    tags: ['meetings', 'productivity', 'skill'],
    requiredTalents: [],
    installsCount: 980,
    averageRating: 4.8,
    moderationStatus: 'approved',
    payload: {
      command: 'standup-brief',
      name: 'Executive Decision Brief',
      description: 'Summarize notes into decisions, risks, and owner tasks.',
      instructions:
        'Structure the response into three sections: 1) Confirmed Decisions, 2) Unresolved Blockers, 3) Next Actions with clear owners and dates.',
    },
    createdAt: 1731000000000,
    updatedAt: 1731000000000,
  },
  {
    id: 'hub_space_sprint_radar',
    kind: 'space_template',
    title: 'Collaborative Sprint & Release Radar',
    description:
      'A multiplayer release board ready to publish to Firebase Hosting so your whole team can track blockers live.',
    creatorId: 'taskthread_official',
    creatorName: 'Task Thread Studio',
    tags: ['space', 'board', 'teamwork'],
    requiredTalents: ['create_space'],
    installsCount: 760,
    averageRating: 4.9,
    moderationStatus: 'approved',
    payload: {
      name: 'Sprint & Release Radar',
      kind: 'board',
      description:
        'Live collaborative board for weekly ship targets and QA checks.',
      data: [
        {
          title: '16 KB page-size native verification',
          detail: 'Verify ELF LOAD alignment on Android 15/16 target',
          status: 'Doing',
        },
        {
          title: 'Firebase Cloud Functions report receiver',
          detail: 'HTTPS /v1/reports endpoint with App Check attestation',
          status: 'Done',
        },
        {
          title: 'Publish collaborative Space to *.web.app',
          detail: 'Enable live web link for stakeholders',
          status: 'To do',
        },
      ],
    },
    createdAt: 1731000000000,
    updatedAt: 1731000000000,
  },
];

type StorageLike = Pick<typeof AsyncStorage, 'getItem' | 'setItem'>;

const fallbackMemoryMap = new Map<string, string>();
const safeDefaultStorage: StorageLike = {
  getItem: async (key: string) => {
    if (AsyncStorage && typeof AsyncStorage.getItem === 'function') {
      return AsyncStorage.getItem(key);
    }
    return fallbackMemoryMap.get(key) ?? null;
  },
  setItem: async (key: string, value: string) => {
    if (AsyncStorage && typeof AsyncStorage.setItem === 'function') {
      await AsyncStorage.setItem(key, value);
      return;
    }
    fallbackMemoryMap.set(key, value);
  },
};

interface PersistedHubState {
  version: 1;
  user: CloudUserProfile;
  items: HubItem[];
  installedIds: string[];
  publishedSpaces: Record<string, PublishedSpaceRecord>;
  sharedProjects: Record<string, SharedProjectEnvelope>;
  coreDocs?: CoreMemoryDocs;
  dailyNotes?: Record<string, DailyNoteRecord>;
  policy?: AssistantPolicyConfig;
  pendingActions?: PendingActionRecord[];
  auditLog?: AuditLogEntry[];
  wakes?: ProactiveWakeSchedule[];
  installedMcpPackIds?: string[];
  cloudMcpEntitlement?: boolean;
  dots?: ThoughtDot[];
  lastSyncedAt: number | null;
}

function defaultUser(): CloudUserProfile {
  return {
    uid: `anon_${uuidv4().slice(0, 8)}`,
    displayName: 'Local Creator',
    handle: '@local.thread',
    provider: 'anonymous',
    linkedAt: Date.now(),
  };
}

export class ThreadHubStore {
  user: CloudUserProfile = defaultUser();
  items: HubItem[] = CURATED_HUB_ITEMS;
  installedIds: string[] = [];
  publishedSpaces: Record<string, PublishedSpaceRecord> = {};
  sharedProjects: Record<string, SharedProjectEnvelope> = {};
  coreDocs: CoreMemoryDocs = {...DEFAULT_CORE_MEMORY_DOCS};
  dailyNotes: Record<string, DailyNoteRecord> = {};
  policy: AssistantPolicyConfig = {
    ...DEFAULT_ASSISTANT_POLICY,
    allowed: [...DEFAULT_ASSISTANT_POLICY.allowed],
    blocked: [...DEFAULT_ASSISTANT_POLICY.blocked],
    rules: [...DEFAULT_ASSISTANT_POLICY.rules],
  };
  pendingActions: PendingActionRecord[] = [];
  auditLog: AuditLogEntry[] = [];
  syncingWakes = false;
  wakeNotice = '';
  overnightReview = '';
  wakes: ProactiveWakeSchedule[] = DEFAULT_PROACTIVE_WAKES.map(w => ({...w}));
  mcpCatalog: McpPluginPack[] = OFFICIAL_MCP_DLC_PACKS.map(p => ({...p}));
  installedMcpPackIds: string[] = [];
  cloudMcpEntitlement = false;
  dots: ThoughtDot[] = [];
  lastSyncedAt: number | null = null;
  loaded = false;
  loadFailed = false;
  busy = false;
  error: string | null = null;

  pendingPhoneVerificationId: string | null = null;
  pendingPhoneNumber: string | null = null;

  bridgeStatus: FirebaseBridgeStatus = {
    available: false,
    initialized: false,
    telemetryEnabled: false,
    appCheckMode: 'js_fallback',
    projectId: '',
    currentUser: null,
  };
  remoteConfig: FirebaseRemoteConfigValues = {
    ...DEFAULT_REMOTE_CONFIG_VALUES,
  };
  lastHybridBrief: HybridGeminiResponse | null = null;

  constructor(
    private readonly storage: StorageLike = safeDefaultStorage,
    private readonly client: FirebaseCloudClient = firebaseCloudClient,
    private readonly authService: FirebaseAuthService = firebaseAuthService,
    private readonly firestoreService: FirestoreDatabaseService = firestoreDatabaseService,
    private readonly nativeBridge: FirebaseNativeBridgeClient = firebaseNativeBridge,
    private readonly hybridAi: HybridGeminiService = hybridGeminiService,
  ) {
    makeAutoObservable<
      this,
      | 'storage'
      | 'client'
      | 'authService'
      | 'firestoreService'
      | 'nativeBridge'
      | 'hybridAi'
    >(
      this,
      {
        storage: false,
        client: false,
        authService: false,
        firestoreService: false,
        nativeBridge: false,
        hybridAi: false,
      },
      {autoBind: true},
    );
  }

  get thoughtDots(): ThoughtDot[] {
    return this.dots;
  }

  async load(): Promise<void> {
    if (this.loaded) {
      return;
    }
    try {
      const raw = await this.storage?.getItem?.(THREAD_HUB_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedHubState>;
        runInAction(() => {
          if (parsed.user && typeof parsed.user.uid === 'string') {
            this.user = parsed.user;
          }
          if (Array.isArray(parsed.items) && parsed.items.length > 0) {
            this.items = parsed.items;
          }
          if (Array.isArray(parsed.installedIds)) {
            this.installedIds = parsed.installedIds;
          }
          if (
            parsed.publishedSpaces &&
            typeof parsed.publishedSpaces === 'object'
          ) {
            this.publishedSpaces = parsed.publishedSpaces;
          }
          if (
            parsed.sharedProjects &&
            typeof parsed.sharedProjects === 'object'
          ) {
            this.sharedProjects = parsed.sharedProjects;
          }
          if (parsed.coreDocs && typeof parsed.coreDocs === 'object') {
            this.coreDocs = {...DEFAULT_CORE_MEMORY_DOCS, ...parsed.coreDocs};
          }
          if (parsed.dailyNotes && typeof parsed.dailyNotes === 'object') {
            this.dailyNotes = parsed.dailyNotes;
          }
          if (parsed.policy && typeof parsed.policy === 'object') {
            this.policy = {...DEFAULT_ASSISTANT_POLICY, ...parsed.policy};
          }
          if (Array.isArray(parsed.pendingActions)) {
            this.pendingActions = parsed.pendingActions;
          }
          if (Array.isArray(parsed.auditLog)) {
            this.auditLog = parsed.auditLog;
          }
          // Previous builds shipped enabled demo entries. These were never consent.
          if (Array.isArray(parsed.wakes)) {
            this.wakes = DEFAULT_PROACTIVE_WAKES.map(base => {
              const saved = parsed.wakes?.find(
                w => w.id === base.id && w.version === 2,
              );
              return saved
                ? {
                    ...saved,
                    title: base.title,
                    prompt: base.prompt,
                    schedule: base.schedule,
                    hour: base.hour,
                  }
                : {...base};
            });
          }
          if (Array.isArray(parsed.installedMcpPackIds)) {
            this.installedMcpPackIds = parsed.installedMcpPackIds;
          }
          if (typeof parsed.cloudMcpEntitlement === 'boolean') {
            this.cloudMcpEntitlement = parsed.cloudMcpEntitlement;
          }
          if (Array.isArray(parsed.dots)) {
            this.dots = parsed.dots;
          }
          if (typeof parsed.lastSyncedAt === 'number') {
            this.lastSyncedAt = parsed.lastSyncedAt;
          }
        });
      }
      runInAction(() => {
        this.loaded = true;
        this.error = null;
      });
    } catch (error) {
      runInAction(() => {
        this.loaded = true;
        this.loadFailed = true;
        this.error =
          error instanceof Error
            ? error.message
            : 'Could not load Thread Hub state.';
      });
    }
  }

  private async persist(): Promise<void> {
    const state: PersistedHubState = {
      version: 1,
      user: this.user,
      items: this.items,
      installedIds: this.installedIds,
      publishedSpaces: this.publishedSpaces,
      sharedProjects: this.sharedProjects,
      coreDocs: this.coreDocs,
      dailyNotes: this.dailyNotes,
      policy: this.policy,
      pendingActions: this.pendingActions,
      auditLog: this.auditLog,
      wakes: this.wakes,
      installedMcpPackIds: this.installedMcpPackIds,
      cloudMcpEntitlement: this.cloudMcpEntitlement,
      dots: this.dots,
      lastSyncedAt: this.lastSyncedAt,
    };
    await this.storage?.setItem?.(
      THREAD_HUB_STORAGE_KEY,
      JSON.stringify(state),
    );
  }

  /**
   * Link anonymous Firebase Auth identity to Google or GitHub for cross-device sync & publishing.
   */
  async linkAccount(
    provider: AuthProviderKind,
    displayName?: string,
  ): Promise<CloudUserProfile> {
    await this.load();
    const cleanName =
      displayName?.trim() ||
      (provider === 'google'
        ? 'Google Workspace Creator'
        : provider === 'github'
          ? 'GitHub Builder'
          : 'Local Creator');
    const handle = `@${cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.|\.$/g, '')}`;

    runInAction(() => {
      this.resetWakes();
      this.user = {
        uid:
          provider === 'anonymous'
            ? `anon_${uuidv4().slice(0, 8)}`
            : `${provider}_${uuidv4().slice(0, 8)}`,
        displayName: cleanName,
        handle,
        provider,
        linkedAt: Date.now(),
      };
      this.error = null;
    });
    await this.persist();
    return this.user;
  }

  private async applyAuthUser(
    authUser: FirebaseAuthUser,
  ): Promise<CloudUserProfile> {
    const baseName =
      authUser.displayName?.trim() ||
      authUser.email?.split('@')[0] ||
      authUser.phoneNumber ||
      'Task Thread User';
    const handle = `@${
      baseName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '.')
        .replace(/^\.|\.$/g, '') || 'creator'
    }`;
    const now = Date.now();
    const profile: CloudUserProfile = {
      uid: authUser.uid,
      displayName: baseName,
      handle,
      email: authUser.email,
      phoneNumber: authUser.phoneNumber,
      provider: authUser.provider,
      linkedAt: now,
    };

    runInAction(() => {
      this.resetWakes();
      this.user = profile;
      this.pendingPhoneVerificationId = null;
      this.pendingPhoneNumber = null;
      this.lastSyncedAt = null;
      this.error = null;
    });

    await this.persist();
    await this.firestoreService
      .saveUserProfile({
        uid: profile.uid,
        displayName: profile.displayName,
        handle: profile.handle,
        provider: profile.provider,
        email: profile.email ?? null,
        phoneNumber: profile.phoneNumber ?? null,
        updatedAt: now,
      })
      .then(() =>
        runInAction(() => {
          if (this.user.uid === profile.uid) this.lastSyncedAt = now;
        }),
      )
      .catch(() =>
        runInAction(() => {
          if (this.user.uid === profile.uid)
            this.error =
              'Signed in, but the profile could not be saved to Firebase.';
        }),
      );

    // Pull settings from an existing account even when Home stayed mounted.
    if (isContentNetworkAllowed()) void this.syncWakes();
    return profile;
  }

  async signUpWithEmail(
    email: string,
    password: string,
    displayName?: string,
  ): Promise<CloudUserProfile> {
    await this.load();
    const user = await this.authService.signUpWithEmail(
      email,
      password,
      displayName,
    );
    return this.applyAuthUser(user);
  }

  async signInWithEmail(
    email: string,
    password: string,
  ): Promise<CloudUserProfile> {
    await this.load();
    const user = await this.authService.signInWithEmail(email, password);
    return this.applyAuthUser(user);
  }

  async signInWithGoogle(options?: {
    idToken?: string;
    displayName?: string;
    email?: string;
  }): Promise<CloudUserProfile> {
    await this.load();
    const user = await this.authService.signInWithGoogle(options);
    return this.applyAuthUser(user);
  }

  async startPhoneAuth(phoneNumber: string): Promise<string> {
    await this.load();
    const session = await this.authService.startPhoneVerification(phoneNumber);
    runInAction(() => {
      this.pendingPhoneVerificationId = session.verificationId;
      this.pendingPhoneNumber = session.phoneNumber;
      this.error = null;
    });
    return session.verificationId;
  }

  async confirmPhoneAuth(
    code: string,
    verificationId?: string,
  ): Promise<CloudUserProfile> {
    await this.load();
    const targetId = verificationId ?? this.pendingPhoneVerificationId;
    if (!targetId) {
      throw new Error('Request an SMS verification code first.');
    }
    const user = await this.authService.confirmPhoneCode(targetId, code);
    return this.applyAuthUser(user);
  }

  async signOutAccount(): Promise<void> {
    await this.load();
    await this.authService.signOut();
    runInAction(() => {
      this.resetWakes();
      this.user = defaultUser();
      this.pendingPhoneVerificationId = null;
      this.pendingPhoneNumber = null;
      this.error = null;
    });
    await this.persist();
  }

  /**
   * Filter marketplace items by kind or search query.
   */
  filterItems(kind: HubItemKind | 'all', query = ''): HubItem[] {
    const q = query.trim().toLowerCase();
    return this.items.filter(item => {
      if (kind !== 'all' && item.kind !== kind) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.tags.some(t => t.toLowerCase().includes(q))
      );
    });
  }

  isInstalled(itemId: string): boolean {
    return this.installedIds.includes(itemId);
  }

  /**
   * Mark a Thread Hub item as installed into the local workspace and increment install count.
   */
  async markInstalled(itemId: string): Promise<HubItem | null> {
    await this.load();
    const target = this.items.find(i => i.id === itemId);
    if (!target) {
      return null;
    }
    runInAction(() => {
      if (!this.installedIds.includes(itemId)) {
        this.installedIds = [itemId, ...this.installedIds];
        target.installsCount += 1;
      }
      this.error = null;
    });
    await this.persist();
    return target;
  }

  /**
   * Publish a custom Thread, Skill, Pattern, or Space template to Thread Hub.
   */
  async publishToHub(input: {
    kind: HubItemKind;
    title: string;
    description: string;
    tags?: string[];
    requiredTalents?: string[];
    payload: Record<string, unknown>;
  }): Promise<HubItem> {
    await this.load();
    runInAction(() => {
      this.busy = true;
      this.error = null;
    });
    try {
      const created = await this.client.publishHubItem({
        id: `hub_${uuidv4().slice(0, 10)}`,
        kind: input.kind,
        title: input.title.trim(),
        description: input.description.trim(),
        creatorId: this.user.uid,
        creatorName: this.user.displayName,
        tags: input.tags ?? [input.kind],
        requiredTalents: input.requiredTalents ?? [],
        payload: input.payload,
      });
      runInAction(() => {
        this.items = [created, ...this.items.filter(i => i.id !== created.id)];
        this.installedIds = [
          created.id,
          ...this.installedIds.filter(id => id !== created.id),
        ];
        this.lastSyncedAt = Date.now();
        this.busy = false;
      });
      await this.persist();
      return created;
    } catch (error) {
      runInAction(() => {
        this.busy = false;
        this.error = error instanceof Error ? error.message : String(error);
      });
      throw error;
    }
  }

  /**
   * Publish or update a live Space on Firebase Hosting (`/s/:spaceId`).
   */
  async publishSpace(
    space: Space,
    visibility: SpaceVisibility,
    memberIds: string[] = [],
  ): Promise<PublishedSpaceRecord> {
    await this.load();
    runInAction(() => {
      this.busy = true;
      this.error = null;
    });
    try {
      const record = await this.client.publishSpace(space, {
        visibility,
        ownerId: this.user.uid,
        memberIds,
      });
      runInAction(() => {
        this.publishedSpaces = {
          ...this.publishedSpaces,
          [space.id]: record,
        };
        this.lastSyncedAt = Date.now();
        this.busy = false;
      });
      await this.persist();
      return record;
    } catch (error) {
      runInAction(() => {
        this.busy = false;
        this.error = error instanceof Error ? error.message : String(error);
      });
      throw error;
    }
  }

  /**
   * Unpublish a live Space from Firebase Hosting.
   */
  async unpublishSpace(spaceId: string): Promise<void> {
    await this.load();
    runInAction(() => {
      const next = {...this.publishedSpaces};
      delete next[spaceId];
      this.publishedSpaces = next;
    });
    await this.persist();
  }

  /**
   * Pull collaborative rows added on the Firebase Hosting web board (`/s/:spaceId`).
   */
  async pullCollaborativeSpace(spaceId: string) {
    await this.load();
    return this.client.pullCollaborativeSpaceRows(spaceId);
  }

  getPublishedSpace(spaceId: string): PublishedSpaceRecord | undefined {
    return this.publishedSpaces[spaceId];
  }

  /**
   * Share a Project with teammates on Firebase Firestore for multiplayer collaboration.
   */
  async shareProject(input: {
    project: WorkspaceProject;
    tasks: WorkspaceTask[];
    resources: WorkspaceResource[];
    collaboratorHandle?: string;
    collaboratorUid?: string;
  }): Promise<SharedProjectEnvelope> {
    await this.load();
    runInAction(() => {
      this.busy = true;
      this.error = null;
    });
    try {
      if (this.user.provider === 'anonymous') {
        throw new Error(
          'Sign in under Settings → Data & privacy → Account & sync before sharing a project.',
        );
      }
      if (input.collaboratorUid?.trim().startsWith('@')) {
        throw new Error('Use a Firebase user ID instead of an @handle.');
      }
      const existing = this.getSharedProject(input.project.id);
      const existingUids = (existing?.memberIds ?? []).filter(
        id =>
          typeof id === 'string' &&
          id.trim().length > 0 &&
          !id.trim().startsWith('@'),
      );
      const existingHandles = [
        ...(existing?.memberHandles ?? []),
        ...(existing?.memberIds ?? []).filter(
          id => typeof id === 'string' && id.trim().startsWith('@'),
        ),
      ];
      const memberIds = Array.from(
        new Set([
          this.user.uid,
          ...existingUids,
          ...(input.collaboratorUid?.trim()
            ? [input.collaboratorUid.trim()]
            : []),
        ]),
      );
      const memberHandles = Array.from(
        new Set([
          this.user.handle,
          ...existingHandles,
          ...(input.collaboratorHandle?.trim()
            ? [
                input.collaboratorHandle.trim().startsWith('@')
                  ? input.collaboratorHandle.trim()
                  : `@${input.collaboratorHandle.trim()}`,
              ]
            : []),
        ]),
      );
      const envelope = await this.client.syncSharedProject({
        ownerId: this.user.uid,
        memberIds,
        memberHandles,
        project: input.project,
        tasks: input.tasks,
        resources: input.resources,
      });
      runInAction(() => {
        this.sharedProjects = {
          ...this.sharedProjects,
          [input.project.id]: envelope,
        };
        this.lastSyncedAt = Date.now();
        this.busy = false;
      });
      await this.persist();
      return envelope;
    } catch (error) {
      runInAction(() => {
        this.busy = false;
        this.error = error instanceof Error ? error.message : String(error);
      });
      throw error;
    }
  }

  getSharedProject(projectId: string): SharedProjectEnvelope | undefined {
    const shared = this.sharedProjects[projectId];
    return shared?.ownerId === this.user.uid ? shared : undefined;
  }

  // ===============================================================
  // Always-On Assistant Methods (OpenClaw Memory, Policy Gate, Approvals, Wakes)
  // ===============================================================

  get formattedCoreContext(): string {
    return formatCoreDocsPrompt(this.coreDocs);
  }

  get activePendingActions(): PendingActionRecord[] {
    return this.pendingActions.filter(a => a.status === 'pending');
  }

  async updateCoreDoc(kind: CoreDocKind, content: string): Promise<void> {
    await this.load();
    const cleaned = content.slice(0, 4000);
    runInAction(() => {
      this.coreDocs = {
        ...this.coreDocs,
        [kind]: cleaned,
        updatedAt: Date.now(),
      };
    });
    await this.persist();
  }

  async appendDailyNote(
    userText: string,
    assistantText: string,
    dateKey = new Date().toISOString().slice(0, 10),
  ): Promise<DailyNoteRecord> {
    await this.load();
    const existing = this.dailyNotes[dateKey] ?? {
      date: dateKey,
      lines: [],
      updatedAt: Date.now(),
    };
    const line = `User: ${userText.trim().slice(0, 300)} → Thread: ${assistantText.trim().slice(0, 300)}`;
    const updated: DailyNoteRecord = {
      date: dateKey,
      lines: [...existing.lines, line],
      updatedAt: Date.now(),
    };
    runInAction(() => {
      this.dailyNotes = {
        ...this.dailyNotes,
        [dateKey]: updated,
      };
    });
    await this.persist();
    return updated;
  }

  /**
   * 3 AM "Dream" job: reads the daily note log for `dateKey` and consolidates
   * durable facts into `coreDocs.memory`.
   */
  async runNightlyDream(
    dateKey = new Date().toISOString().slice(0, 10),
  ): Promise<{updatedMemoryDoc: string; extractedFacts: string[]}> {
    await this.load();
    const note = this.dailyNotes[dateKey];
    if (!note || note.lines.length === 0) {
      return {updatedMemoryDoc: this.coreDocs.memory, extractedFacts: []};
    }
    const result = consolidateDailyNotesIntoMemory(this.coreDocs.memory, note);
    runInAction(() => {
      this.coreDocs = {
        ...this.coreDocs,
        memory: result.updatedMemoryDoc,
        updatedAt: Date.now(),
      };
    });
    await this.persist();
    return result;
  }

  /**
   * Add a plain-English rule or update blocked/allowed tool slugs in `users/{uid}/settings/policy`.
   */
  async addPolicyRule(ruleText: string): Promise<void> {
    await this.load();
    const trimmed = ruleText.trim();
    if (!trimmed) {
      return;
    }
    runInAction(() => {
      if (!this.policy.rules.includes(trimmed)) {
        this.policy = {
          ...this.policy,
          rules: [...this.policy.rules, trimmed],
          updatedAt: Date.now(),
        };
      }
    });
    await this.persist();
  }

  /**
   * Evaluate a tool call against the user's policy. If `confirm`, parks the turn
   * in `pendingActions` with a deterministic SHA-256-equivalent `argsHash` and 15-min expiry.
   */
  async evaluateAndParkToolCall(input: {
    threadId: string;
    tool: string;
    args: Record<string, unknown>;
    summary?: string;
    isDeviceTool?: boolean;
  }): Promise<{
    verdict: PolicyVerdict;
    pendingAction?: PendingActionRecord;
  }> {
    await this.load();
    const verdict = checkToolPolicy(this.policy, input.tool, input.args);
    if (verdict === 'block') {
      return {verdict: 'block'};
    }
    if (verdict === 'allow' && !input.isDeviceTool) {
      return {verdict: 'allow'};
    }

    const now = Date.now();
    const argsHash = computeDeterministicArgsHash(input.tool, input.args);
    const pending: PendingActionRecord = {
      id: `pend_${uuidv4().slice(0, 8)}`,
      threadId: input.threadId,
      tool: input.tool,
      args: input.args,
      argsHash,
      summary:
        input.summary ||
        `${input.tool}(${JSON.stringify(input.args).slice(0, 140)})`,
      status: 'pending',
      isDeviceTool: Boolean(input.isDeviceTool),
      createdAt: now,
      expiresAt: now + PENDING_ACTION_TTL_MS,
    };

    runInAction(() => {
      this.pendingActions = [pending, ...this.pendingActions];
    });
    await this.persist();
    avatarPresence.signal('FOCUS');
    return {verdict: 'confirm', pendingAction: pending};
  }

  /**
   * Verify `status === 'pending'`, 15-minute expiry, and `argsHash` before
   * approving or declining a parked tool call and writing an immutable audit entry.
   */
  async resolvePendingAction(
    pendingId: string,
    decision: 'approved' | 'declined',
    expectedArgsHash?: string,
  ): Promise<PendingActionRecord> {
    await this.load();
    const target = this.pendingActions.find(a => a.id === pendingId);
    if (!target) {
      throw new Error('Pending action not found.');
    }
    if (target.status !== 'pending') {
      throw new Error('Pending action was already resolved.');
    }
    const now = Date.now();
    if (now > target.expiresAt) {
      runInAction(() => {
        target.status = 'expired';
        target.resolvedAt = now;
      });
      await this.persist();
      throw new Error('Pending action expired (15-minute limit).');
    }
    if (expectedArgsHash && expectedArgsHash !== target.argsHash) {
      throw new Error(
        'Argument hash mismatch: tool arguments changed after approval was requested.',
      );
    }

    runInAction(() => {
      target.status = decision;
      target.resolvedAt = now;
      if (decision === 'approved') {
        const entry: AuditLogEntry = {
          id: `aud_${uuidv4().slice(0, 8)}`,
          tool: target.tool,
          args: target.args,
          argsHash: target.argsHash,
          summary: target.summary,
          executedAt: now,
        };
        this.auditLog = [entry, ...this.auditLog];
      }
    });
    await this.persist();
    return target;
  }

  private resetWakes() {
    this.wakes = DEFAULT_PROACTIVE_WAKES.map(w => ({...w}));
    this.overnightReview = '';
    this.wakeNotice = '';
  }

  async toggleWake(wakeId: string, enabled?: boolean) {
    await this.load();
    const wake = this.wakes.find(w => w.id === wakeId);
    if (!wake) return;
    await this.syncWakes({id: wake.id, enabled: enabled ?? !wake.enabled});
  }

  async syncWakes(change?: {id: string; enabled: boolean}) {
    await this.load();
    if (this.syncingWakes) return;
    if (!isContentNetworkAllowed() || this.user.provider === 'anonymous') {
      runInAction(() => {
        this.wakeNotice = 'Sign in and allow cloud access to sync schedules.';
      });
      return;
    }
    const uid = this.user.uid;
    const path = 'users/' + uid + '/wakes';
    const current = () => this.user.uid === uid && isContentNetworkAllowed();
    runInAction(() => {
      this.syncingWakes = true;
      this.wakeNotice = '';
    });
    try {
      const status = await this.nativeBridge.getStatus();
      if (!current()) return;
      if (
        !status.initialized ||
        status.currentUser?.uid !== uid ||
        uid.includes('/')
      ) {
        runInAction(() => {
          this.wakeNotice =
            'Sign in to Firebase on this device to manage schedules.';
        });
        return;
      }
      if (change) {
        if (!DEFAULT_PROACTIVE_WAKES.some(w => w.id === change.id)) return;
        const preference = wakePreference(change.id, change.enabled);
        if (
          !(await this.nativeBridge.firestoreSetDoc(
            path,
            change.id,
            preference,
          ))
        )
          throw new Error();
        if (!current()) return;
        runInAction(() => {
          this.wakes = this.wakes.map(w =>
            w.id === change.id ? {...w, ...preference, lastRunAt: null} : w,
          );
          if (!change.enabled && change.id === 'wake_3am_dream')
            this.overnightReview = '';
        });
        await this.persist();
      }
      if (!current()) return;
      const rows = await Promise.all(
        DEFAULT_PROACTIVE_WAKES.map(async base => {
          const doc =
            await this.nativeBridge.firestoreGetDoc<ProactiveWakeSchedule>(
              path,
              base.id,
            );
          if (
            doc?.version !== 2 ||
            doc.id !== base.id ||
            !Number.isFinite(doc.nextRunAt)
          )
            return {...base};
          return {
            ...base,
            version: 2,
            enabled: doc.enabled === true,
            timeZone: doc.timeZone,
            nextRunAt: doc.nextRunAt,
            lastRunAt: doc.lastRunAt ?? null,
            updatedAt: doc.updatedAt,
          };
        }),
      );
      if (!current()) return;
      const night = rows.find(w => w.id === 'wake_3am_dream');
      const result =
        night?.enabled && night.lastRunAt
          ? await this.nativeBridge.firestoreGetDoc<{
              createdAt: number;
              status: string;
              text?: string;
            }>('users/' + uid + '/wakeResults', night.id)
          : null;
      if (!current()) return;
      runInAction(() => {
        if (
          rows.some(
            w =>
              w.enabled &&
              w.lastRunAt &&
              w.lastRunAt >
                (this.wakes.find(previous => previous.id === w.id)?.lastRunAt ??
                  0),
          )
        ) {
          avatarPresence.signal('FOCUS');
        }
        this.wakes = rows;
        this.overnightReview =
          result && result.createdAt === night?.lastRunAt
            ? result.status === 'ready'
              ? (result.text ?? '')
              : result.status === 'no-notes'
                ? 'No cloud notes to review.'
                : 'Overnight review needs a configured Gemini service.'
            : '';
      });
      await this.persist();
    } catch {
      if (current())
        runInAction(() => {
          this.wakeNotice =
            'Schedule changes are unconfirmed. Reconnect and refresh to check.';
        });
    } finally {
      runInAction(() => {
        this.syncingWakes = false;
      });
    }
  }

  // ===============================================================
  // MCP DLC Plugin Packs + Dots / Tag Agent / Spatial Canvas
  // ===============================================================

  isMcpPackInstalled(packId: string): boolean {
    return this.installedMcpPackIds.includes(packId);
  }

  /**
   * Sync the user's Play Billing MCP Add-on entitlement (`taskthread_mcp_addon`)
   * with Firebase so their DLC plugin unlocks carry across phones.
   */
  async syncMcpEntitlement(hasAddon: boolean): Promise<boolean> {
    await this.load();
    const merged = Boolean(hasAddon || this.cloudMcpEntitlement);
    runInAction(() => {
      this.cloudMcpEntitlement = merged;
      this.lastSyncedAt = Date.now();
    });
    await this.persist();
    return merged;
  }

  async markMcpPackInstalled(packId: string): Promise<McpPluginPack | null> {
    await this.load();
    const pack = this.mcpCatalog.find(p => p.id === packId);
    if (!pack) {
      return null;
    }
    runInAction(() => {
      if (!this.installedMcpPackIds.includes(packId)) {
        this.installedMcpPackIds = [packId, ...this.installedMcpPackIds];
      }
      this.lastSyncedAt = Date.now();
    });
    await this.persist();
    return pack;
  }

  /**
   * Capture a quick thought, `#tag` note, or `@person` commitment and
   * automatically connect it to matching Dots on the 2D Spatial Canvas.
   */
  async captureThoughtDot(rawText: string): Promise<ThoughtDot> {
    await this.load();
    const trimmed = rawText.trim();
    if (!trimmed) {
      throw new Error('Write a thought or #tag first.');
    }
    const dot = buildConnectedThoughtDot(
      `dot_${uuidv4().slice(0, 8)}`,
      trimmed,
      this.dots,
    );
    runInAction(() => {
      // Back-link existing connected Dots so the graph is bidirectional
      const updatedExisting = this.dots.map(existing =>
        dot.linkedDotIds.includes(existing.id) &&
        !existing.linkedDotIds.includes(dot.id)
          ? {...existing, linkedDotIds: [dot.id, ...existing.linkedDotIds]}
          : existing,
      );
      this.dots = [dot, ...updatedExisting].slice(0, 500);
    });
    await this.persist();
    avatarPresence.signal('SUCCESS');
    return dot;
  }

  async applySyncedDots(
    expected: string,
    next: ThoughtDot[],
    current: () => void,
  ) {
    current();
    if (JSON.stringify(this.dots) !== expected)
      throw new Error('Dots changed during sync');
    const previous = this.dots;
    this.dots = next;
    try {
      await this.persist();
    } catch (error) {
      runInAction(() => {
        if (JSON.stringify(this.dots) === JSON.stringify(next))
          this.dots = previous;
      });
      throw error;
    }
  }

  searchThoughtDots(queryOrTag = ''): ThoughtDot[] {
    const q = queryOrTag.trim().toLowerCase().replace(/^[#@]/, '');
    if (!q) {
      return this.dots;
    }
    return this.dots.filter(
      dot =>
        dot.tags.some(t => t.includes(q)) ||
        dot.mentions.some(m => m.slice(1).includes(q)) ||
        dot.text.toLowerCase().includes(q) ||
        dot.canvasPosition.cluster.toLowerCase().includes(q),
    );
  }

  /**
   * Group Dots into spatial clusters by primary `#tag`.
   */
  get canvasClusters(): Array<{cluster: string; dots: ThoughtDot[]}> {
    const map = new Map<string, ThoughtDot[]>();
    for (const dot of this.dots) {
      const key = dot.canvasPosition.cluster;
      const bucket = map.get(key) ?? [];
      bucket.push(dot);
      map.set(key, bucket);
    }
    return Array.from(map.entries()).map(([cluster, dots]) => ({
      cluster,
      dots,
    }));
  }

  getTodayPulse(openTaskTitles: string[] = []): TodayPulseSummary {
    return buildTodayPulse({
      openTaskTitles,
      dots: this.dots,
      pendingApprovalsCount: this.activePendingActions.length,
      installedDlcCount: this.installedMcpPackIds.length,
    });
  }

  /**
   * Inspects Native Firebase SDK status (`FirebaseBridgeModule`) and activates
   * Remote Config (`gemini-4-hydrogen` / `gemini-3.5-flash-lite`) when cloud is allowed.
   */
  async refreshFirebaseBridge(): Promise<FirebaseBridgeStatus> {
    await this.load();
    const [status, rc] = await Promise.all([
      this.nativeBridge.getStatus(),
      this.nativeBridge.fetchRemoteConfig(),
    ]);
    runInAction(() => {
      this.bridgeStatus = status;
      this.remoteConfig = rc;
    });
    return status;
  }

  /**
   * Generates a Gemini 4 Hybrid executive pulse across `#Dots`, open tasks, and `MEMORY.md`
   * using Native Firebase AI Logic (Android) or Cloud Functions (`/v1/ai/generate`).
   */
  async runHybridGeminiBrief(
    openTaskTitles: string[] = [],
    fast = false,
  ): Promise<HybridGeminiResponse> {
    await this.load();
    runInAction(() => {
      this.busy = true;
      this.error = null;
    });
    try {
      const response = await this.hybridAi.synthesizeWorkspacePulse({
        dots: this.dots,
        openTaskTitles,
        memoryDoc: this.coreDocs.memory,
        fast,
      });
      runInAction(() => {
        this.lastHybridBrief = response;
        this.lastSyncedAt = Date.now();
        this.busy = false;
      });
      return response;
    } catch (error) {
      runInAction(() => {
        this.busy = false;
        this.error = error instanceof Error ? error.message : String(error);
      });
      throw error;
    }
  }
}

export const threadHubStore = new ThreadHubStore();
