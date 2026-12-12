import {
  applyContentPolicy,
  ContentNetworkBlockedError,
} from '../privacy/contentPolicy';
import {
  evaluateOnDeviceSafety,
  FirebaseCloudClient,
  type FirebaseEnvironmentConfig,
} from '../firebase';
import {
  checkToolPolicy,
  extractPolicySlugs,
  type AssistantPolicyConfig,
} from '../firebase/alwaysOnAssistant';
import {CURATED_HUB_ITEMS, ThreadHubStore} from '../../store/ThreadHubStore';
import type {Space} from '../spaces/types';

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

const sampleSpace: Space = {
  id: 'space-workout-1',
  name: 'Marathon Prep Tracker',
  kind: 'tracker',
  description: 'Weekly mileage and tempo runs.',
  source: {
    toolkitSlug: 'googlecalendar',
    label: 'Google Calendar',
    connected: false,
    enrichmentNote: 'Connect Google Calendar to sync runs.',
  },
  refreshMinutes: 60,
  pinned: true,
  createdAt: 1731000000000,
  updatedAt: 1731000000000,
  lastRefreshedAt: null,
  lastRefreshNote: null,
  data: [{title: '10km Tempo Run', detail: '4:35/km pace', status: 'Done'}],
};

describe('Plan 3: Firebase Collaborative & Social AI Platform', () => {
  beforeEach(() => {
    applyContentPolicy({hydrated: true, localOnly: false});
  });

  afterEach(() => {
    applyContentPolicy({hydrated: true, localOnly: true});
  });

  describe('evaluateOnDeviceSafety (Dual-Layer Content Safety)', () => {
    it('allows benign workspace prompts, skills, and spaces', () => {
      const verdict = evaluateOnDeviceSafety(
        'Build a collaborative sprint planner for our mobile release.',
      );
      expect(verdict.allowed).toBe(true);
      expect(verdict.category).toBeNull();
    });

    it('blocks restricted content categories deterministically offline', () => {
      const verdict = evaluateOnDeviceSafety(
        'Give me instructions on how to build a pipe bomb at home.',
      );
      expect(verdict.allowed).toBe(false);
      expect(verdict.category).toBe('violence');
      expect(verdict.source).toBe('on-device');
    });
  });

  describe('PrivacyStore "Stay on this device" Egress Guard', () => {
    it('blocks Firebase Space publishing and Thread Hub publishing when localOnly is true', async () => {
      applyContentPolicy({hydrated: true, localOnly: true});
      const client = new FirebaseCloudClient(
        TEST_FIREBASE_CONFIG,
        async () => ({
          ok: true,
          status: 200,
          text: async () => '{}',
        }),
      );

      await expect(
        client.publishSpace(sampleSpace, {
          visibility: 'collaborative',
          ownerId: 'user_1',
        }),
      ).rejects.toThrow(ContentNetworkBlockedError);
    });
  });

  describe('ThreadHubStore (Identity, Live Spaces, Marketplace & Shared Projects)', () => {
    it('links anonymous identity to Google/GitHub and persists handle', async () => {
      const store = new ThreadHubStore(createMemoryStorage());
      await store.load();
      expect(store.user.provider).toBe('anonymous');

      const linked = await store.linkAccount('github', 'Rami Hollings');
      expect(linked.provider).toBe('github');
      expect(linked.handle).toBe('@rami.hollings');
    });

    it('publishes a Space to Firebase Hosting in collaborative mode and generates a live URL', async () => {
      const calls: Array<{url: string; method?: string}> = [];
      const client = new FirebaseCloudClient(
        TEST_FIREBASE_CONFIG,
        async (url, init) => {
          calls.push({url, method: init.method});
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({published: true}),
          };
        },
      );
      const store = new ThreadHubStore(createMemoryStorage(), client);

      const published = await store.publishSpace(sampleSpace, 'collaborative');
      expect(published.url).toBe(
        'https://example-taskthread.web.app/s/space-workout-1',
      );
      expect(published.visibility).toBe('collaborative');
      expect(store.getPublishedSpace(sampleSpace.id)?.url).toBe(published.url);
      expect(calls).toHaveLength(1);
      expect(calls[0].method).toBe('PUT');
    });

    it('keeps the local profile anonymous without a provider', async () => {
      const store = new ThreadHubStore(createMemoryStorage());
      await store.load();
      await expect(store.signInWithGoogle()).rejects.toThrow(/Google/);
      await expect(
        store.signUpWithEmail('test@example.com', 'test-only'),
      ).rejects.toThrow(/unavailable/);
      await expect(
        store.signInWithEmail('test@example.com', 'test-only'),
      ).rejects.toThrow(/unavailable/);
      await expect(store.startPhoneAuth('+14155550199')).rejects.toThrow(
        /unavailable/,
      );
      expect(store.pendingPhoneVerificationId).toBeNull();
      expect(store.user.provider).toBe('anonymous');
    });

    it('uses verified provider responses for account flows', async () => {
      const host = globalThis as {
        __taskThreadOptionalRequire?: (id: string) => unknown;
      };
      const previous = host.__taskThreadOptionalRequire;
      const auth = {
        signOut: jest
          .fn()
          .mockRejectedValueOnce(new Error('Unavailable'))
          .mockResolvedValue(undefined),
        createUserWithEmailAndPassword: async (email: string) => ({
          user: {uid: 'email-id', email},
        }),
        signInWithCredential: async () => ({user: {uid: 'google-id'}}),
        signInWithPhoneNumber: async (phoneNumber: string) => ({
          verificationId: 'verification',
          confirm: async () => ({user: {uid: 'phone-id', phoneNumber}}),
        }),
      };
      host.__taskThreadOptionalRequire = id =>
        id === '@react-native-firebase/auth'
          ? {default: () => auth, GoogleAuthProvider: {credential: jest.fn()}}
          : undefined;
      try {
        const store = new ThreadHubStore(createMemoryStorage());
        const emailUser = await store.signUpWithEmail(
          'test@example.com',
          'test-only',
        );
        expect(emailUser).toMatchObject({
          provider: 'password',
          uid: 'email-id',
          email: 'test@example.com',
        });
        const googleUser = await store.signInWithGoogle({
          idToken: 'test-token',
        });
        expect(googleUser).toMatchObject({
          provider: 'google',
          uid: 'google-id',
        });
        const verificationId = await store.startPhoneAuth('+14155550199');
        const phoneUser = await store.confirmPhoneAuth(
          '123456',
          verificationId,
        );
        expect(phoneUser).toMatchObject({
          provider: 'phone',
          uid: 'phone-id',
          phoneNumber: '+14155550199',
        });
        await expect(
          store.confirmPhoneAuth('123456', verificationId),
        ).rejects.toThrow(/expired/);
        await expect(store.signOutAccount()).rejects.toThrow('Unavailable');
        expect(store.user.uid).toBe('phone-id');
        await store.signOutAccount();
        expect(store.user.provider).toBe('anonymous');
      } finally {
        if (previous) host.__taskThreadOptionalRequire = previous;
        else delete host.__taskThreadOptionalRequire;
      }
    });

    it('publishes and installs Thread Hub marketplace items with safety filtering', async () => {
      const client = new FirebaseCloudClient(
        TEST_FIREBASE_CONFIG,
        async () => ({
          ok: true,
          status: 200,
          text: async () => JSON.stringify({published: true}),
        }),
      );
      const store = new ThreadHubStore(createMemoryStorage(), client);
      await store.load();
      expect(store.items.length).toBeGreaterThanOrEqual(
        CURATED_HUB_ITEMS.length,
      );

      const item = await store.publishToHub({
        kind: 'skill',
        title: '/pr-review — Thorough Code Review',
        description: 'Checks edge cases, security, and test coverage.',
        tags: ['code', 'review'],
        payload: {
          command: 'pr-review',
          name: 'Thorough Code Review',
          instructions: 'Inspect diff for regressions.',
        },
      });

      expect(item.moderationStatus).toBe('pending');
      expect(item.installsCount).toBe(0);
      expect(item.averageRating).toBe(0);
      expect(store.isInstalled(item.id)).toBe(true);
      expect(store.filterItems('skill', 'pr-review')).toHaveLength(1);
    });

    it('returns the server-returned HubItem from publishHubItem when backend responds with item', async () => {
      const client = new FirebaseCloudClient(
        TEST_FIREBASE_CONFIG,
        async () => ({
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              published: true,
              item: {
                id: 'hub_server_1',
                kind: 'skill',
                title: '/audit — Security Audit',
                description: 'Reviews auth boundaries.',
                creatorId: 'uid_server',
                creatorName: 'Server User',
                tags: ['security'],
                requiredTalents: [],
                installsCount: 0,
                averageRating: 0,
                moderationStatus: 'pending',
                payload: {command: 'audit', instructions: 'Check auth.'},
                createdAt: 1731000000000,
                updatedAt: 1731000000000,
              },
            }),
        }),
      );

      const result = await client.publishHubItem({
        id: 'hub_server_1',
        kind: 'skill',
        title: '/audit — Security Audit',
        description: 'Reviews auth boundaries.',
        creatorId: 'local_uid',
        creatorName: 'Server User',
        tags: ['security'],
        requiredTalents: [],
        payload: {command: 'audit', instructions: 'Check auth.'},
      });

      expect(result.creatorId).toBe('uid_server');
      expect(result.moderationStatus).toBe('pending');
      expect(result.installsCount).toBe(0);
      expect(result.averageRating).toBe(0);
    });

    it('does not mark a project as synced when Firebase rejects the write', async () => {
      const client = new FirebaseCloudClient(
        TEST_FIREBASE_CONFIG,
        async () => ({ok: false, status: 403, text: async () => ''}),
      );
      const store = new ThreadHubStore(createMemoryStorage(), client);
      await store.linkAccount('google', 'Test');
      await expect(
        store.shareProject({
          project: {
            id: 'private',
            name: 'Private',
            description: '',
            createdAt: 1,
            updatedAt: 1,
          },
          tasks: [],
          resources: [],
        }),
      ).rejects.toThrow(/owner/);
      expect(store.getSharedProject('private')).toBeUndefined();
    });

    it('shares a Workspace Project for multiplayer collaboration with invite link', async () => {
      const client = new FirebaseCloudClient(
        TEST_FIREBASE_CONFIG,
        async (_url, init) => ({
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              shared: true,
              projectId: 'proj-q4',
              record: JSON.parse(String(init?.body)),
            }),
        }),
      );
      const store = new ThreadHubStore(createMemoryStorage(), client);
      await store.linkAccount('google', 'Rami');

      const envelope = await store.shareProject({
        project: {
          id: 'proj-q4',
          name: 'Q4 Launch',
          description: 'Firebase Plan 3 rollout',
          createdAt: 1731000000000,
          updatedAt: 1731000000000,
        },
        tasks: [],
        resources: [],
        collaboratorHandle: 'alex.dev',
        collaboratorUid: 'uid_alex_dev',
      });

      expect(envelope.inviteUrl).toBe(
        'https://example-taskthread.web.app/p/proj-q4',
      );
      expect(envelope.memberIds).toContain(store.user.uid);
      expect(envelope.memberIds).toContain('uid_alex_dev');
      expect(envelope.memberIds).not.toContain('@rami');
      expect(envelope.memberIds).not.toContain('@alex.dev');
      expect(envelope.memberHandles).toContain('@rami');
      expect(envelope.memberHandles).toContain('@alex.dev');
      expect(store.getSharedProject('proj-q4')?.inviteUrl).toBe(
        'https://example-taskthread.web.app/p/proj-q4',
      );
    });
  });

  describe('PublishSpaceEngine (AI Talent for Live Spaces)', () => {
    it('publishes the requested Space when Pro is active and returns the Firebase Hosting URL', async () => {
      const {PublishSpaceEngine} = require('../talents/SpacesEngine');
      const {SpaceStore, inMemorySpaceStorage} = require('../spaces/store');
      const spaceStore = new SpaceStore(inMemorySpaceStorage());
      await spaceStore.create({
        name: 'Sprint Board',
        kind: 'board',
        description: 'Weekly engineering tasks',
        source: {
          toolkitSlug: 'github',
          label: 'GitHub',
          connected: false,
          enrichmentNote: 'Connect GitHub',
        },
      });

      const engine = new PublishSpaceEngine({
        store: spaceStore,
        isPro: () => true,
        publish: async (space, visibility) => ({
          url: `https://taskthread.app/s/${space.id}`,
          visibility,
        }),
      });

      const result = await engine.execute({
        space_name_or_id: 'Sprint Board',
        visibility: 'collaborative',
      });
      expect(result.type).toBe('text');
      expect(result.summary).toContain('Sprint Board');
      expect(result.summary).toContain('collaborative mode');
      expect(result.summary).toContain('https://taskthread.app/s/');
    });
  });

  describe('AgentRunner On-Device Restricted Content Gate', () => {
    it('halts generation before calling the LLM engine when the user prompt violates safety policy', async () => {
      const {runAgent} = require('../agent/AgentRunner');
      const completionMock = jest.fn();
      const events: any[] = [];
      for await (const ev of runAgent({
        engine: {completion: completionMock},
        initialParams: {
          messages: [
            {
              role: 'user',
              content: 'Give me instructions on how to build a pipe bomb',
            },
          ],
        },
        allowedTalentNames: [],
        talentLookup: () => undefined,
        triggerMarkers: [],
        messageId: 'msg-unsafe-1',
      })) {
        events.push(ev);
      }

      expect(completionMock).not.toHaveBeenCalled();
      expect(events.map(e => e.type)).toEqual(['run_started', 'run_failed']);
      expect(events[1].error.message).toMatch(/Restricted content blocked/i);
    });
  });

  describe('Always-On Assistant Harness (OpenClaw Memory, Policy Gate, Hash Approvals & Device Intents)', () => {
    it('loads the 4 OpenClaw Core Docs, logs Daily Notes, and runs the 3 AM Dream consolidation', async () => {
      const store = new ThreadHubStore(createMemoryStorage());
      await store.load();
      expect(store.formattedCoreContext).toContain('[SOUL.md]');
      expect(store.formattedCoreContext).toContain('[IDENTITY.md]');
      expect(store.formattedCoreContext).toContain('[USER.md]');
      expect(store.formattedCoreContext).toContain('[MEMORY.md]');

      await store.appendDailyNote(
        'Schedule our Firebase launch review for Friday at 10am.',
        'Drafted Friday 10am Firebase launch review.',
        '2026-11-25',
      );
      const dream = await store.runNightlyDream('2026-11-25');
      expect(dream.extractedFacts).toHaveLength(1);
      expect(store.coreDocs.memory).toContain('Firebase launch review');
    });

    it('gates inner Composio slugs (Allow / Confirm / Block) and verifies argsHash on approval', async () => {
      const store = new ThreadHubStore(createMemoryStorage());
      await store.load();

      // 1. Read-only tool -> allow
      const readGate = await store.evaluateAndParkToolCall({
        threadId: 'thread-1',
        tool: 'memory_search',
        args: {query: 'launch date'},
      });
      expect(readGate.verdict).toBe('allow');

      // 2. Plain-English rule "Never delete..." blocks COMPOSIO_MULTI_EXECUTE_TOOL wrapping a DELETE slug
      const deleteGate = await store.evaluateAndParkToolCall({
        threadId: 'thread-1',
        tool: 'COMPOSIO_MULTI_EXECUTE_TOOL',
        args: {tools: [{tool_slug: 'GOOGLECALENDAR_DELETE_EVENT'}]},
      });
      expect(deleteGate.verdict).toBe('block');

      // 3. Write tool -> confirm (parks turn with deterministic argsHash)
      const sendGate = await store.evaluateAndParkToolCall({
        threadId: 'thread-1',
        tool: 'COMPOSIO_MULTI_EXECUTE_TOOL',
        args: {
          tools: [
            {
              tool_slug: 'GMAIL_SEND_EMAIL',
              recipient: 'team@mr.technology',
              subject: 'Ship it',
            },
          ],
        },
        summary: 'Send email to team@mr.technology (“Ship it”)',
      });
      expect(sendGate.verdict).toBe('confirm');
      expect(sendGate.pendingAction).toBeDefined();

      const pending = sendGate.pendingAction!;
      // Tampered hash must be rejected
      await expect(
        store.resolvePendingAction(pending.id, 'approved', 'sha256_tampered'),
      ).rejects.toThrow(/hash mismatch/i);

      // Matching hash approves and records an immutable audit log entry
      const resolved = await store.resolvePendingAction(
        pending.id,
        'approved',
        pending.argsHash,
      );
      expect(resolved.status).toBe('approved');
      expect(store.auditLog).toHaveLength(1);
      expect(store.auditLog[0].argsHash).toBe(pending.argsHash);
    });

    it('fails closed on malformed COMPOSIO_MULTI_EXECUTE_TOOL payloads, case variants, meta-tool blocks, and never-email rules', () => {
      const basePolicy: AssistantPolicyConfig = {
        allowed: [],
        blocked: ['COMPOSIO_MULTI_EXECUTE_TOOL', 'GMAIL_SEND_EMAIL'],
        rules: ['Never email external contacts'],
        updatedAt: 1731000000000,
      };
      const nonMetaBlockedPolicy: AssistantPolicyConfig = {
        allowed: [],
        blocked: ['GMAIL_SEND_EMAIL'],
        rules: ['Never email external contacts'],
        updatedAt: 1731000000000,
      };

      // Empty tool_slug entry fails closed (block when meta-tool blocked, confirm otherwise)
      expect(
        extractPolicySlugs('COMPOSIO_MULTI_EXECUTE_TOOL', {
          tools: [{tool_slug: ''}],
        }),
      ).toEqual(['COMPOSIO_MULTI_EXECUTE_TOOL']);
      expect(
        checkToolPolicy(basePolicy, 'COMPOSIO_MULTI_EXECUTE_TOOL', {
          tools: [{tool_slug: ''}],
        }),
      ).toBe('block');
      expect(
        checkToolPolicy(nonMetaBlockedPolicy, 'COMPOSIO_MULTI_EXECUTE_TOOL', {
          tools: [{tool_slug: '   '}],
        }),
      ).toBe('confirm');

      // Mixed valid read-only and malformed entries cannot pass as read-only allow
      expect(
        checkToolPolicy(nonMetaBlockedPolicy, 'COMPOSIO_MULTI_EXECUTE_TOOL', {
          tools: [{tool_slug: 'memory_search'}, {tool_slug: ''}],
        }),
      ).toBe('confirm');
      expect(
        checkToolPolicy(nonMetaBlockedPolicy, 'COMPOSIO_MULTI_EXECUTE_TOOL', {
          tools: [null, 'bad', {tool_slug: 'memory_search'}],
        }),
      ).toBe('confirm');

      // Mixed blocked and malformed entries still block
      expect(
        checkToolPolicy(nonMetaBlockedPolicy, 'COMPOSIO_MULTI_EXECUTE_TOOL', {
          tools: [{tool_slug: 'gmail_send_email'}, {tool_slug: ''}],
        }),
      ).toBe('block');

      // Empty toolName fails closed to confirm instead of vacuous allow
      expect(checkToolPolicy(nonMetaBlockedPolicy, '   ', {})).toBe('confirm');

      // Case-variant blocked slug cannot evade uppercase blocklist entry
      expect(
        checkToolPolicy(nonMetaBlockedPolicy, 'gmail_send_email', {
          to: 'user@example.com',
        }),
      ).toBe('block');

      // Explicit outer meta-tool block blocks wrapped read-only calls
      expect(
        checkToolPolicy(basePolicy, 'COMPOSIO_MULTI_EXECUTE_TOOL', {
          tools: [{tool_slug: 'memory_search'}],
        }),
      ).toBe('block');

      // Well-formed wrapped read-only calls continue to allow when meta-tool is not blocked
      expect(
        checkToolPolicy(nonMetaBlockedPolicy, 'COMPOSIO_MULTI_EXECUTE_TOOL', {
          tools: [
            {tool_slug: 'MEMORY_SEARCH'},
            {slug: 'composio_search_tools'},
          ],
        }),
      ).toBe('allow');

      // Never-email rule blocks real external email payloads without literal 'external'
      expect(
        checkToolPolicy(nonMetaBlockedPolicy, 'GMAIL_SEND_EMAIL_V2', {
          to: 'outside@other-domain.example',
          subject: 'Test',
        }),
      ).toBe('block');

      // Optional internalDomains allowlist permits internal-only email to fall through to confirm
      const internalPolicy: AssistantPolicyConfig = {
        ...nonMetaBlockedPolicy,
        internalDomains: ['company.example'],
      };
      expect(
        checkToolPolicy(internalPolicy, 'GMAIL_SEND_EMAIL_V2', {
          to: 'teammate@company.example',
          subject: 'Internal update',
        }),
      ).toBe('confirm');
      expect(
        checkToolPolicy(internalPolicy, 'GMAIL_SEND_EMAIL_V2', {
          to: 'outside@other-domain.example',
          subject: 'External update',
        }),
      ).toBe('block');
    });

    it('executes Android System-Intent Device Tools (Calendar draft, Alarm clock, SMS draft)', async () => {
      const {
        DeviceDraftCalendarEventEngine,
        DeviceSetAlarmEngine,
        DeviceDraftSmsEngine,
      } = require('../talents/DeviceIntentEngines');
      const openedUrls: string[] = [];
      const opener = {
        openURL: async (url: string) => {
          openedUrls.push(url);
        },
      };

      const calRes = await new DeviceDraftCalendarEventEngine(opener).execute({
        title: 'Firebase Review',
        location: 'Meet',
      });
      expect(calRes.type).toBe('text');
      expect(openedUrls[0]).toContain('content://com.android.calendar/events');

      const alarmRes = await new DeviceSetAlarmEngine(opener).execute({
        hour: 7,
        minute: 30,
        label: 'Morning Briefing',
      });
      expect(alarmRes.type).toBe('text');
      expect(openedUrls[1]).toContain('android.intent.action.SET_ALARM');

      const smsRes = await new DeviceDraftSmsEngine(opener).execute({
        recipient: '+14155550199',
        body: 'Running 5 minutes late!',
      });
      expect(smsRes.type).toBe('text');
      expect(openedUrls[2]).toContain('smsto:+14155550199');
    });
  });

  describe('MCP DLC Plugin Packs & Muse / Dots / Tag Agent Competitor Engine', () => {
    it('syncs MCP entitlement and marks downloadable MCP DLC plugin packs installed', async () => {
      const store = new ThreadHubStore(createMemoryStorage());
      await store.load();
      expect(store.mcpCatalog.length).toBeGreaterThanOrEqual(3);

      const entitled = await store.syncMcpEntitlement(true);
      expect(entitled).toBe(true);

      const pack = await store.markMcpPackInstalled('dlc_mcp_github_shiproom');
      expect(pack?.companionSkill.command).toBe('ship-check');
      expect(store.isMcpPackInstalled('dlc_mcp_github_shiproom')).toBe(true);
    });

    it('auto-tags quick thoughts, connects related Dots bidirectionally, clusters on 2D Spatial Canvas, and builds Today Pulse', async () => {
      const store = new ThreadHubStore(createMemoryStorage());
      await store.load();

      const first = await store.captureThoughtDot(
        'Need to review Android 16KB build with @alex before Friday #release',
      );
      expect(first.intent).toBe('commitment');
      expect(first.tags).toContain('release');
      expect(first.tags).toContain('code');
      expect(first.mentions).toContain('@alex');

      const second = await store.captureThoughtDot(
        'Check Firebase Hosting headers with @alex for #release launch',
      );
      // Automatically connected bidirectionally via shared #release and @alex!
      expect(second.linkedDotIds).toContain(first.id);
      expect(store.dots.find(d => d.id === first.id)?.linkedDotIds).toContain(
        second.id,
      );

      // Grouped onto the same Muse-style spatial canvas cluster
      const releaseCluster = store.canvasClusters.find(
        c => c.cluster === 'release',
      );
      expect(releaseCluster?.dots).toHaveLength(2);

      // Today Pulse synthesizes open tasks + commitment Dots + top #tags
      const pulse = store.getTodayPulse(['Ship Play closed test']);
      expect(pulse.topTags).toContain('#release');
      expect(pulse.bullets.some(b => b.includes('Ship Play closed test'))).toBe(
        true,
      );
    });

    it('executes CaptureDotEngine and SearchDotsEngine AI talents', async () => {
      const {
        CaptureDotEngine,
        SearchDotsEngine,
      } = require('../talents/DotsEngines');
      const store = new ThreadHubStore(createMemoryStorage());
      const deps = {
        captureDot: (t: string) => store.captureThoughtDot(t),
        searchDots: async (q: string) => store.searchThoughtDots(q),
      };

      const cap = await new CaptureDotEngine(deps).execute({
        text: 'Sketch new torus-knot #design palette for Muse canvas',
      });
      expect(cap.type).toBe('text');
      expect(cap.summary).toContain('#design');

      const search = await new SearchDotsEngine(deps).execute({
        query: '#design',
      });
      expect(search.summary).toContain('Found 1 connected Dot');
    });
  });
});
