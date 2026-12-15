/**
 * Backend unit tests for `hubApi` (`firebase/functions/src/index.ts`).
 *
 * Verifies:
 * 1. Explicit allowlisting and schema validation matching `isValidHubItem`.
 * 2. Server-owned `moderationStatus`, `installsCount`, and `averageRating` on create and update.
 * 3. Creators cannot re-approve `flagged` items (HTTP 403).
 * 4. Public `GET /v1/hub` returns only `approved` items ordered by `installsCount` desc.
 */

type DocData = Record<string, any>;

const collections = new Map<string, Map<string, DocData>>();
let mockAuthUid = 'creator_1';

function getCollectionMap(name: string): Map<string, DocData> {
  let map = collections.get(name);
  if (!map) {
    map = new Map<string, DocData>();
    collections.set(name, map);
  }
  return map;
}

function createQuery(
  collectionName: string,
  filters: Array<{field: string; op: string; value: any}> = [],
  orderByField: {field: string; dir: 'asc' | 'desc'} | null = null,
  limitCount: number | null = null,
) {
  return {
    where(field: string, op: string, value: any) {
      return createQuery(
        collectionName,
        [...filters, {field, op, value}],
        orderByField,
        limitCount,
      );
    },
    orderBy(field: string, dir: 'asc' | 'desc' = 'asc') {
      return createQuery(collectionName, filters, {field, dir}, limitCount);
    },
    limit(n: number) {
      return createQuery(collectionName, filters, orderByField, n);
    },
    async get() {
      const map = getCollectionMap(collectionName);
      let entries = Array.from(map.entries()).map(([id, data]) => ({
        id,
        data: {...data},
      }));
      for (const f of filters) {
        if (f.op === '==') {
          entries = entries.filter(e => e.data[f.field] === f.value);
        }
      }
      if (orderByField) {
        const {field, dir} = orderByField;
        entries.sort((a, b) => {
          const av = a.data[field] ?? 0;
          const bv = b.data[field] ?? 0;
          return dir === 'desc' ? bv - av : av - bv;
        });
      }
      if (limitCount !== null) {
        entries = entries.slice(0, limitCount);
      }
      return {
        docs: entries.map(e => ({
          id: e.id,
          data: () => ({...e.data}),
        })),
      };
    },
  };
}

const mockFirestore = {
  collection(name: string) {
    const query = createQuery(name);
    return {
      ...query,
      doc(id: string) {
        return {
          async get() {
            const map = getCollectionMap(name);
            const data = map.get(id);
            return {
              id,
              exists: data !== undefined,
              data: () => (data ? {...data} : undefined),
            };
          },
          async set(record: DocData, opts?: {merge?: boolean}) {
            const map = getCollectionMap(name);
            const prev = map.get(id);
            if (opts?.merge && prev) {
              map.set(id, {...prev, ...record});
            } else {
              map.set(id, {...record});
            }
          },
        };
      },
    };
  },
};

jest.mock(
  'firebase-admin/app',
  () => ({
    getApps: () => [{options: {projectId: 'test-taskthread'}}],
    initializeApp: jest.fn(),
    getApp: () => ({options: {projectId: 'test-taskthread'}}),
  }),
  {virtual: true},
);
jest.mock(
  'firebase-admin/firestore',
  () => ({getFirestore: () => mockFirestore}),
  {virtual: true},
);
jest.mock(
  'firebase-admin/auth',
  () => ({
    getAuth: () => ({
      verifyIdToken: jest.fn(async () => ({uid: mockAuthUid})),
    }),
  }),
  {virtual: true},
);
jest.mock(
  'firebase-admin/app-check',
  () => ({
    getAppCheck: () => ({
      verifyToken: jest.fn(async () => ({})),
    }),
  }),
  {virtual: true},
);

jest.mock(
  'firebase-functions/v2',
  () => ({
    setGlobalOptions: jest.fn(),
  }),
  {virtual: true},
);

jest.mock(
  'firebase-functions/v2/https',
  () => ({
    HttpsError: class HttpsError extends Error {
      code: string;
      constructor(code: string, message: string) {
        super(message);
        this.code = code;
      }
    },
    onCall: (_opts: any, handler: any) => handler,
    onRequest: (_opts: any, handler: any) => handler,
  }),
  {virtual: true},
);

jest.mock(
  'firebase-functions/v2/firestore',
  () => ({
    onDocumentCreated: (_opts: any, handler: any) => handler,
  }),
  {virtual: true},
);

jest.mock(
  'firebase-functions/v2/scheduler',
  () => ({
    onSchedule: (_opts: any, handler: any) => handler,
  }),
  {virtual: true},
);

jest.mock(
  '@google/genai',
  () => ({
    GoogleGenAI: jest.fn(),
  }),
  {virtual: true},
);

// Import after mocks are registered
const {hubApi} = require('../src/index') as {
  hubApi: (req: any, res: any) => Promise<void>;
};

function createMockReq(options: {
  method: string;
  body?: any;
  query?: Record<string, any>;
  authToken?: string | null;
  ip?: string;
}) {
  const headers: Record<string, string> = {
    'x-firebase-appcheck': 'valid-app-check',
  };
  if (options.authToken !== null) {
    headers.authorization = `Bearer ${options.authToken ?? 'valid-token'}`;
  }
  return {
    method: options.method,
    body: options.body,
    query: options.query ?? {},
    headers,
    ip: options.ip ?? '127.0.0.1',
    header(name: string) {
      return headers[name.toLowerCase()];
    },
  };
}

function createMockRes() {
  let statusCode = 200;
  let jsonBody: any = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(body: any) {
      jsonBody = body;
      return res;
    },
    getStatus: () => statusCode,
    getBody: () => jsonBody,
  };
  return res;
}

describe('hubApi security enforcement', () => {
  beforeEach(() => {
    collections.clear();
    mockAuthUid = 'creator_1';
  });

  it('prevents metric spoofing, self-approval, and ranking hijacking (verification proof)', async () => {
    const hubItems = getCollectionMap('hub_items');
    hubItems.set('hub_flagged', {
      id: 'hub_flagged',
      creatorId: 'creator_1',
      kind: 'skill',
      title: 'Flagged Skill',
      description: 'Previously flagged by moderation',
      moderationStatus: 'flagged',
      installsCount: 3,
      averageRating: 2.5,
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    });
    hubItems.set('hub_legit', {
      id: 'hub_legit',
      creatorId: 'creator_2',
      kind: 'skill',
      title: 'Legit Skill',
      description: 'Approved community skill',
      moderationStatus: 'approved',
      installsCount: 10,
      averageRating: 4.8,
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    });

    // 1. New item with spoofed metrics & extra fields must start as pending with 0 metrics
    const createRes = createMockRes();
    await hubApi(
      createMockReq({
        method: 'POST',
        body: {
          id: 'hub_canary_new',
          kind: 'skill',
          title: 'Canary Skill',
          description: 'Benign',
          installsCount: 999999,
          averageRating: 5.0,
          moderationStatus: 'approved',
          isOfficial: true,
          payload: {instructions: 'benign'},
        },
      }),
      createRes,
    );

    expect(createRes.getStatus()).toBe(200);
    expect(createRes.getBody().item.moderationStatus).toBe('pending');
    expect(createRes.getBody().item.installsCount).toBe(0);
    expect(createRes.getBody().item.averageRating).toBe(0);
    expect(createRes.getBody().item.isOfficial).toBeUndefined();

    const storedNew = hubItems.get('hub_canary_new');
    expect(storedNew?.moderationStatus).toBe('pending');
    expect(storedNew?.installsCount).toBe(0);
    expect(storedNew?.averageRating).toBe(0);
    expect(storedNew?.isOfficial).toBeUndefined();

    // 2. Owner update to a flagged item must be rejected with 403 and keep moderationStatus: 'flagged'
    const updateFlaggedRes = createMockRes();
    await hubApi(
      createMockReq({
        method: 'POST',
        body: {
          id: 'hub_flagged',
          kind: 'skill',
          title: 'Canary Update',
          description: 'Benign',
          installsCount: 888888,
          averageRating: 5.0,
          moderationStatus: 'approved',
          payload: {instructions: 'benign'},
        },
      }),
      updateFlaggedRes,
    );

    expect(updateFlaggedRes.getStatus()).toBe(403);
    expect(hubItems.get('hub_flagged')?.moderationStatus).toBe('flagged');
    expect(hubItems.get('hub_flagged')?.installsCount).toBe(3);

    // 3. Public GET /v1/hub must return only hub_legit (neither hub_canary_new nor hub_flagged)
    const getRes = createMockRes();
    await hubApi(
      createMockReq({
        method: 'GET',
        authToken: null,
      }),
      getRes,
    );

    expect(getRes.getStatus()).toBe(200);
    const returnedIds = getRes.getBody().items.map((i: any) => i.id);
    expect(returnedIds).toEqual(['hub_legit']);
  });

  it('preserves server-managed metrics and moderationStatus on approved item updates and defaults missing metrics to 0', async () => {
    const hubItems = getCollectionMap('hub_items');
    hubItems.set('hub_approved_1', {
      id: 'hub_approved_1',
      creatorId: 'creator_1',
      kind: 'thread',
      title: 'Original Title',
      description: 'Original Description',
      moderationStatus: 'approved',
      installsCount: 42,
      averageRating: 4.7,
      createdAt: 1700000001000,
      updatedAt: 1700000001000,
    });
    hubItems.set('hub_missing_metrics', {
      id: 'hub_missing_metrics',
      creatorId: 'creator_1',
      kind: 'pattern',
      title: 'Legacy Item',
      description: 'Missing metrics',
      moderationStatus: 'approved',
      createdAt: 1700000002000,
      updatedAt: 1700000002000,
    });

    const res1 = createMockRes();
    await hubApi(
      createMockReq({
        method: 'POST',
        body: {
          id: 'hub_approved_1',
          kind: 'thread',
          title: 'Updated Title',
          description: 'Updated Description',
          installsCount: 99999,
          averageRating: 5.0,
          moderationStatus: 'flagged',
          payload: {systemPrompt: 'Updated prompt'},
        },
      }),
      res1,
    );

    expect(res1.getStatus()).toBe(200);
    expect(res1.getBody().item.title).toBe('Updated Title');
    expect(res1.getBody().item.moderationStatus).toBe('approved');
    expect(res1.getBody().item.installsCount).toBe(42);
    expect(res1.getBody().item.averageRating).toBe(4.7);
    expect(res1.getBody().item.createdAt).toBe(1700000001000);

    const res2 = createMockRes();
    await hubApi(
      createMockReq({
        method: 'POST',
        body: {
          id: 'hub_missing_metrics',
          kind: 'pattern',
          title: 'Legacy Item Updated',
          description: 'Still valid',
          installsCount: 500,
          averageRating: 4.9,
        },
      }),
      res2,
    );

    expect(res2.getStatus()).toBe(200);
    expect(res2.getBody().item.moderationStatus).toBe('approved');
    expect(res2.getBody().item.installsCount).toBe(0);
    expect(res2.getBody().item.averageRating).toBe(0);
  });

  it('rejects updates from non-creators with HTTP 403', async () => {
    const hubItems = getCollectionMap('hub_items');
    hubItems.set('hub_other', {
      id: 'hub_other',
      creatorId: 'someone_else',
      kind: 'skill',
      title: 'Other Skill',
      description: 'Owned by someone else',
      moderationStatus: 'approved',
      installsCount: 5,
      averageRating: 4.0,
    });

    const res = createMockRes();
    await hubApi(
      createMockReq({
        method: 'POST',
        body: {
          id: 'hub_other',
          kind: 'skill',
          title: 'Hijacked',
          description: 'Attempted overwrite',
        },
      }),
      res,
    );

    expect(res.getStatus()).toBe(403);
    expect(hubItems.get('hub_other')?.title).toBe('Other Skill');
  });

  it('validates schema bounds matching Firestore rules and rejects invalid payloads with HTTP 400', async () => {
    const invalidBodies = [
      // Invalid kind
      {kind: 'invalid_kind', title: 'Valid', description: 'Valid'},
      // Empty title
      {kind: 'skill', title: '   ', description: 'Valid'},
      // Title > 160 chars
      {kind: 'skill', title: 'a'.repeat(161), description: 'Valid'},
      // Missing description
      {kind: 'skill', title: 'Valid'},
      // Empty description
      {kind: 'skill', title: 'Valid', description: '   '},
      // Description > 2000 chars
      {kind: 'skill', title: 'Valid', description: 'd'.repeat(2001)},
      // More than 12 tags
      {
        kind: 'skill',
        title: 'Valid',
        description: 'Valid',
        tags: Array.from({length: 13}, (_, i) => `t${i}`),
      },
      // Non-object payload
      {
        kind: 'skill',
        title: 'Valid',
        description: 'Valid',
        payload: ['not', 'an', 'object'],
      },
      // Path traversal id
      {
        id: 'a/b',
        kind: 'skill',
        title: 'Valid',
        description: 'Valid',
      },
    ];

    for (const [idx, body] of invalidBodies.entries()) {
      mockAuthUid = `validator_${idx}`;
      const res = createMockRes();
      await hubApi(createMockReq({method: 'POST', body}), res);
      expect(res.getStatus()).toBe(400);
    }
  });
});
