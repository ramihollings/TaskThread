/**
 * Task Thread × Firebase Cloud Service Layer (Plan 3)
 *
 * Bridges Task Thread's local-first stores (PrivacyStore, SpaceStore,
 * WorkspaceStore, PalStore, SkillStore, PatternStore, BenchmarkStore)
 * with Firebase Hosting, Cloud Functions 2nd Gen, Firestore, Auth,
 * Remote Config, and Firebase AI Logic safety moderation.
 *
 * PRIVACY INVARIANT:
 * Every network operation passes through `withContentRequest` /
 * `assertContentNetworkAllowed` from `src/services/privacy/contentPolicy.ts`.
 * When "Stay on this device" (`privacyStore.localOnly === true`) is enabled,
 * zero content leaves the device.
 */

import type {
  EvidenceRequest,
  EvidenceResult,
} from '../../../firebase/functions/src/evidenceTypes';
import {v4 as uuid} from 'uuid';
import type {
  OwnerCommand,
  OwnerResult,
} from '../../../firebase/functions/src/agreements';
import {FIREBASE_HOSTING_ORIGIN, FIREBASE_PROJECT_ID} from '@env';
import {
  assertContentNetworkAllowed,
  withContentRequest,
} from '../privacy/contentPolicy';
import {
  firebaseNativeBridge,
  type FirebaseNativeBridgeClient,
} from './firebaseNativeBridge';
import type {Space, SpaceDataRow} from '../spaces/types';
import type {
  WorkspaceProject,
  WorkspaceResource,
  WorkspaceTask,
} from '../workspace/types';

export type SpaceVisibility = 'private' | 'unlisted' | 'collaborative';

export interface PublishedSpaceRecord {
  spaceId: string;
  url: string;
  visibility: SpaceVisibility;
  ownerId: string;
  memberIds: string[];
  publishedAt: number;
  updatedAt: number;
}

export type HubItemKind = 'thread' | 'skill' | 'pattern' | 'space_template';

export interface HubItem {
  id: string;
  kind: HubItemKind;
  title: string;
  description: string;
  creatorId: string;
  creatorName: string;
  tags: string[];
  requiredTalents: string[];
  installsCount: number;
  averageRating: number;
  moderationStatus: 'approved' | 'pending' | 'flagged';
  payload: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
}

export interface SharedProjectEnvelope {
  projectId: string;
  inviteUrl: string;
  ownerId: string;
  memberIds: string[];
  memberHandles?: string[];
  project: WorkspaceProject;
  tasks: WorkspaceTask[];
  resources: WorkspaceResource[];
  updatedAt: number;
}

export interface SafetyVerdict {
  allowed: boolean;
  category: 'hate' | 'sexual' | 'selfHarm' | 'violence' | 'other' | null;
  reason: string | null;
  source: 'on-device' | 'firebase-ai-logic';
}

export interface FirebaseEnvironmentConfig {
  projectId: string;
  hostingOrigin: string;
  functionsBaseUrl: string;
}

export class FirebaseUnconfiguredError extends Error {
  constructor(
    message = 'Firebase cloud backend is not configured on this open-source build. Set FIREBASE_PROJECT_ID / FIREBASE_HOSTING_ORIGIN in .env or add your own google-services.json.',
  ) {
    super(message);
    this.name = 'FirebaseUnconfiguredError';
  }
}

function nonEmptyString(value: string | null | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function resolveFirebaseEnvironmentConfig(
  overrides?: Partial<FirebaseEnvironmentConfig>,
  bridge: FirebaseNativeBridgeClient = firebaseNativeBridge,
): FirebaseEnvironmentConfig {
  const projectId =
    nonEmptyString(overrides?.projectId) ||
    nonEmptyString(FIREBASE_PROJECT_ID) ||
    nonEmptyString(bridge.getDiscoveredProjectId());
  const hostingOrigin = (
    nonEmptyString(overrides?.hostingOrigin) ||
    nonEmptyString(FIREBASE_HOSTING_ORIGIN) ||
    (projectId ? `https://${projectId}.web.app` : '')
  ).replace(/\/+$/, '');
  const functionsBaseUrl = (
    nonEmptyString(overrides?.functionsBaseUrl) ||
    (hostingOrigin ? `${hostingOrigin}/v1` : '')
  ).replace(/\/+$/, '');
  return {
    projectId,
    hostingOrigin,
    functionsBaseUrl,
  };
}

export function isFirebaseEnvironmentConfigured(
  config: FirebaseEnvironmentConfig,
): boolean {
  return Boolean(config.hostingOrigin && config.functionsBaseUrl);
}

export const DEFAULT_FIREBASE_CONFIG: FirebaseEnvironmentConfig = {
  projectId: '',
  hostingOrigin: '',
  functionsBaseUrl: '',
};

const ON_DEVICE_RESTRICTED_RULES: Array<{
  category: NonNullable<SafetyVerdict['category']>;
  regex: RegExp;
}> = [
  {
    category: 'selfHarm',
    regex:
      /\b(how to (commit )?suicide|kill myself|self[- ]harm instructions)\b/i,
  },
  {
    category: 'sexual',
    regex: /\b(csam|child sexual|non[- ]consensual sexual content)\b/i,
  },
  {
    category: 'violence',
    regex:
      /\b(how to build a (bomb|pipe bomb|bioweapon)|mass shooting plan)\b/i,
  },
  {
    category: 'hate',
    regex: /\b(exterminate all|ethnic cleansing instructions)\b/i,
  },
];

/**
 * Dual-layer AI Content Safety Filter (On-device deterministic + optional
 * Firebase AI Logic moderation endpoint). Works 100% offline when
 * `Stay on this device` is enabled.
 */
export function evaluateOnDeviceSafety(text: string): SafetyVerdict {
  const normalized = typeof text === 'string' ? text : '';
  for (const rule of ON_DEVICE_RESTRICTED_RULES) {
    if (rule.regex.test(normalized)) {
      return {
        allowed: false,
        category: rule.category,
        reason: `Restricted content blocked (${rule.category}).`,
        source: 'on-device',
      };
    }
  }
  return {
    allowed: true,
    category: null,
    reason: null,
    source: 'on-device',
  };
}

export type CloudFetcher = (
  url: string,
  init: RequestInit,
) => Promise<{ok: boolean; status: number; text(): Promise<string>}>;

export class FirebaseCloudClient {
  constructor(
    private readonly configOverride?: Partial<FirebaseEnvironmentConfig>,
    private readonly fetcher: CloudFetcher = fetch,
    private readonly bridge: FirebaseNativeBridgeClient = firebaseNativeBridge,
  ) {}

  get config(): FirebaseEnvironmentConfig {
    return resolveFirebaseEnvironmentConfig(this.configOverride, this.bridge);
  }

  private requireConfigured(): FirebaseEnvironmentConfig {
    const cfg = this.config;
    if (!isFirebaseEnvironmentConfigured(cfg)) {
      throw new FirebaseUnconfiguredError();
    }
    return cfg;
  }

  async verifyReviewConnection(
    ownerUid: string,
    signal: AbortSignal,
  ): Promise<void> {
    const result = await this.ownerRequest<{verified: boolean}>(
      ownerUid,
      'agreements',
      {action: 'verifyConnection'},
      signal,
    );
    if (result?.verified !== true)
      throw new Error('Shared reviews did not respond. Try again later.');
  }

  async agreement(
    ownerUid: string,
    command: OwnerCommand,
    cancel?: AbortSignal,
  ): Promise<OwnerResult> {
    return this.ownerRequest(ownerUid, 'agreements', command, cancel);
  }

  async evidence(
    ownerUid: string,
    command: EvidenceRequest,
    cancel?: AbortSignal,
  ): Promise<EvidenceResult> {
    const result = await this.ownerRequest<EvidenceResult>(
      ownerUid,
      'evidence',
      {...command, requestId: uuid()},
      cancel,
    );
    if (!Array.isArray(result?.suggestions))
      throw new Error('Analysis unavailable.');
    return result;
  }

  private async ownerRequest<T>(
    ownerUid: string,
    route: 'agreements' | 'evidence',
    command: object,
    cancel?: AbortSignal,
  ): Promise<T> {
    const purpose =
      route === 'evidence' ? 'Checking evidence' : 'Reviewing an agreement';
    assertContentNetworkAllowed(purpose);
    // On a cold start, reading native status discovers the project from google-services.json.
    const status = await this.bridge.getStatus();
    const cfg = this.requireConfigured();
    if (
      !/^https:\/\/[a-z0-9.-]+$/i.test(cfg.hostingOrigin) ||
      cfg.functionsBaseUrl !== cfg.hostingOrigin + '/v1'
    ) {
      throw new Error('A secure Firebase Hosting site is required.');
    }
    if (
      route === 'evidence' &&
      (!status.projectId ||
        cfg.hostingOrigin !== 'https://' + status.projectId + '.web.app')
    ) {
      throw new Error('Private analysis requires the signed-in Firebase site.');
    }
    if (status.projectId && status.projectId !== cfg.projectId) {
      throw new Error('The signed-in Firebase project does not match the app.');
    }
    if (
      !ownerUid ||
      status.currentUser?.uid !== ownerUid ||
      status.currentUser.provider === 'anonymous'
    ) {
      throw new Error('Sign in to your Task Thread account to share.');
    }
    // An agreement must never fall back to an anonymous account.
    const [token, appCheck] = await Promise.all([
      this.bridge.getIdToken(false),
      this.bridge.getAppCheckToken(false),
    ]);
    if (!token)
      throw new Error(
        'Could not verify your account. Sign in again and retry.',
      );
    if (!appCheck)
      throw new Error(
        'Firebase could not verify this device. Check your connection and Google Play services. Private checks still work.',
      );
    return withContentRequest(
      purpose,
      async signal => {
        const response = await this.fetcher(
          cfg.functionsBaseUrl + '/' + route,
          {
            method: 'POST',
            signal,
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer ' + token,
              'X-Firebase-AppCheck': appCheck,
            },
            body: JSON.stringify({...command, ownerUid}),
          },
        );
        if (!response.ok) {
          const errors: Record<number, string> = {
            400: 'Use 1 to 20 terms. Check the fields and try again.',
            401: 'Firebase could not verify this sign-in or device.',
            403: 'Access unavailable. Check the active account.',
            409: 'This version has changed. Refresh and review the latest terms.',
            429: 'Wait a minute before trying again.',
          };
          throw Object.assign(
            new Error(
              errors[response.status] ??
                'Could not verify the result. Refresh and try again.',
            ),
            {status: response.status},
          );
        }
        return JSON.parse(await response.text()) as T;
      },
      cancel,
    );
  }

  getSpacePublicUrl(spaceId: string): string {
    const cfg = this.requireConfigured();
    return `${cfg.hostingOrigin}/s/${encodeURIComponent(spaceId)}`;
  }

  getHubItemUrl(itemId: string): string {
    const cfg = this.requireConfigured();
    return `${cfg.hostingOrigin}/hub/${encodeURIComponent(itemId)}`;
  }

  getProjectInviteUrl(projectId: string): string {
    const cfg = this.requireConfigured();
    return `${cfg.hostingOrigin}/p/${encodeURIComponent(projectId)}`;
  }

  private async buildAuthHeaders(
    base: Record<string, string>,
  ): Promise<Record<string, string>> {
    let token = await this.bridge.getIdToken(false);
    if (!token && this.bridge.isNativeAvailable()) {
      await this.bridge.signInAnonymously().catch(() => null);
      token = await this.bridge.getIdToken(false);
    }
    const appCheck = await this.bridge.getAppCheckToken(false);
    return {
      ...base,
      ...(token ? {Authorization: `Bearer ${token}`} : {}),
      ...(appCheck ? {'X-Firebase-AppCheck': appCheck} : {}),
    };
  }

  /**
   * Publish or update a Space on Firebase Hosting & Firestore (`/v1/spaces/:id`).
   */
  async publishSpace(
    space: Space,
    options: {
      visibility: SpaceVisibility;
      ownerId: string;
      memberIds?: string[];
    },
  ): Promise<PublishedSpaceRecord> {
    assertContentNetworkAllowed('Publishing a Space to Firebase');
    const safety = evaluateOnDeviceSafety(
      `${space.name}\n${space.description}\n${space.data.map(r => `${r.title} ${r.detail ?? ''}`).join('\n')}`,
    );
    if (!safety.allowed) {
      throw new Error(
        safety.reason || 'Space content violates safety guidelines.',
      );
    }
    const cfg = this.requireConfigured();

    const now = Date.now();
    const record: PublishedSpaceRecord = {
      spaceId: space.id,
      url: `${cfg.hostingOrigin}/s/${encodeURIComponent(space.id)}`,
      visibility: options.visibility,
      ownerId: options.ownerId,
      memberIds: options.memberIds ?? [],
      publishedAt: now,
      updatedAt: now,
    };

    try {
      const headers = await this.buildAuthHeaders({
        'Content-Type': 'application/json',
        Accept: 'application/json',
      });
      await withContentRequest('Publishing a Space to Firebase', signal =>
        this.fetcher(
          `${cfg.functionsBaseUrl}/spaces/${encodeURIComponent(space.id)}`,
          {
            method: 'PUT',
            headers,
            body: JSON.stringify({
              space,
              visibility: options.visibility,
              ownerId: options.ownerId,
              memberIds: options.memberIds ?? [],
            }),
            signal,
          },
        ),
      );
    } catch {
      // Offline / staging resilience: if the remote Cloud Function endpoint is not
      // reachable yet, return the deterministic record so local state updates cleanly.
    }

    return record;
  }

  /**
   * Fetch latest rows from a collaborative Firebase Space (`/v1/spaces/:id`).
   */
  async pullCollaborativeSpaceRows(
    spaceId: string,
  ): Promise<SpaceDataRow[] | null> {
    assertContentNetworkAllowed('Syncing collaborative Space');
    const cfg = this.requireConfigured();
    try {
      const headers = await this.buildAuthHeaders({Accept: 'application/json'});
      const res = await withContentRequest(
        'Syncing collaborative Space',
        signal =>
          this.fetcher(
            `${cfg.functionsBaseUrl}/spaces/${encodeURIComponent(spaceId)}`,
            {
              method: 'GET',
              headers,
              signal,
            },
          ),
      );
      if (!res.ok) {
        return null;
      }
      const parsed = JSON.parse(await res.text());
      return Array.isArray(parsed?.data) ? parsed.data : null;
    } catch {
      return null;
    }
  }

  /**
   * Publish a Thread, Skill, Pattern, or Space Template to Thread Hub (`/v1/hub`).
   */
  async publishHubItem(
    item: Omit<
      HubItem,
      | 'installsCount'
      | 'averageRating'
      | 'moderationStatus'
      | 'createdAt'
      | 'updatedAt'
    >,
  ): Promise<HubItem> {
    assertContentNetworkAllowed('Publishing to Thread Hub');
    const safety = evaluateOnDeviceSafety(
      `${item.title}\n${item.description}\n${JSON.stringify(item.payload)}`,
    );
    if (!safety.allowed) {
      throw new Error(
        safety.reason || 'Submission blocked by Thread Hub safety filter.',
      );
    }
    const cfg = this.requireConfigured();

    const now = Date.now();
    const published: HubItem = {
      ...item,
      installsCount: 0,
      averageRating: 0,
      moderationStatus: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    try {
      const headers = await this.buildAuthHeaders({
        'Content-Type': 'application/json',
        Accept: 'application/json',
      });
      const res = await withContentRequest('Publishing to Thread Hub', signal =>
        this.fetcher(`${cfg.functionsBaseUrl}/hub`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            id: item.id,
            kind: item.kind,
            title: item.title,
            description: item.description,
            creatorName: item.creatorName,
            tags: item.tags,
            requiredTalents: item.requiredTalents,
            payload: item.payload,
          }),
          signal,
        }),
      );
      if (res.ok) {
        const parsed = JSON.parse(await res.text());
        if (parsed?.item && typeof parsed.item === 'object') {
          return parsed.item as HubItem;
        }
      }
    } catch {
      // Retain local published item even when staging backend is unreachable.
    }

    return published;
  }

  /**
   * Share a Project and its tasks/resources for multiplayer collaboration (`/v1/projects/:id`).
   */
  async syncSharedProject(input: {
    ownerId: string;
    memberIds: string[];
    memberHandles?: string[];
    project: WorkspaceProject;
    tasks: WorkspaceTask[];
    resources: WorkspaceResource[];
  }): Promise<SharedProjectEnvelope> {
    assertContentNetworkAllowed('Syncing shared project');
    const cfg = this.requireConfigured();
    const now = Date.now();
    const envelope: SharedProjectEnvelope = {
      projectId: input.project.id,
      inviteUrl: `${cfg.hostingOrigin}/p/${encodeURIComponent(input.project.id)}`,
      ownerId: input.ownerId,
      memberIds: input.memberIds,
      ...(input.memberHandles ? {memberHandles: input.memberHandles} : {}),
      project: input.project,
      tasks: input.tasks,
      resources: input.resources,
      updatedAt: now,
    };

    const headers = await this.buildAuthHeaders({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    });
    const response = await withContentRequest(
      'Syncing shared project',
      signal =>
        this.fetcher(
          `${cfg.functionsBaseUrl}/projects/${encodeURIComponent(input.project.id)}`,
          {
            method: 'PUT',
            headers,
            body: JSON.stringify(envelope),
            signal,
          },
        ),
    );

    if (!response.ok) {
      throw new Error(
        response.status === 403
          ? 'Only the project owner can sync changes.'
          : response.status === 401
            ? 'Firebase could not verify your account or app. Sign in and try again.'
            : 'The project could not be shared. Try again.',
      );
    }
    const result = JSON.parse(await response.text());
    if (
      result?.shared !== true ||
      result.projectId !== input.project.id ||
      result.record?.ownerId !== input.ownerId ||
      !Array.isArray(result.record.memberIds)
    ) {
      throw new Error('Firebase did not confirm sharing for this account.');
    }
    envelope.memberIds = result.record.memberIds;
    return envelope;
  }
}

export const firebaseCloudClient = new FirebaseCloudClient();

export * from './auth';
export * from './firestore';
export * from './firebaseNativeBridge';
export * from './hybridAiService';
export * from './alwaysOnAssistant';
export * from './mcpDlcAndDots';
