'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const Module = require('node:module');
const express = require('express');

const CANARY_PROJECT_ID = 'proj_private_canary_001';
const CANARY_SECRET = 'CANARY_PRIVATE_PROJECT_DATA_9f3a';

const mockProjects = new Map();
const tokenToUid = new Map([
  ['token-owner', 'owner_uid_1'],
  ['token-member', 'member_uid_2'],
  ['token-outsider', 'outsider_uid_3'],
]);

function seedProjects() {
  mockProjects.clear();
  mockProjects.set(CANARY_PROJECT_ID, {
    projectId: CANARY_PROJECT_ID,
    ownerId: 'owner_uid_1',
    memberIds: ['owner_uid_1'],
    project: {
      id: CANARY_PROJECT_ID,
      name: 'Private Canary Project',
      summary: CANARY_SECRET,
    },
    tasks: [{title: CANARY_SECRET, status: 'todo'}],
  });
  mockProjects.set('proj_shared_member_001', {
    projectId: 'proj_shared_member_001',
    ownerId: 'owner_uid_1',
    memberIds: ['owner_uid_1', 'member_uid_2'],
    project: {
      id: 'proj_shared_member_001',
      name: 'Shared Team Project',
      summary: 'Visible to owner and listed members',
    },
    tasks: [],
  });
  mockProjects.set('proj_legacy_no_members', {
    projectId: 'proj_legacy_no_members',
    ownerId: 'owner_uid_1',
    project: {
      id: 'proj_legacy_no_members',
      name: 'Legacy Project',
      summary: 'LEGACY_SECRET_PAYLOAD',
    },
  });
  mockProjects.set('proj_legacy_handles_only', {
    projectId: 'proj_legacy_handles_only',
    ownerId: 'owner_uid_1',
    memberIds: ['@owner', '@outsider'],
    project: {
      id: 'proj_legacy_handles_only',
      name: 'Legacy Handle Project',
      summary: 'LEGACY_HANDLE_SECRET',
    },
  });
}

const mockFirestore = {
  async runTransaction(fn) {
    return fn({get: ref => ref.get(), set: (ref, record, opts) => ref.set(record, opts)});
  },
  collection(name) {
    assert.equal(name, 'projects');
    return {
      doc(id) {
        return {
          async get() {
            const exists = mockProjects.has(id);
            const data = exists ? structuredClone(mockProjects.get(id)) : undefined;
            return {
              exists,
              data: () => data,
            };
          },
          async set(record, options) {
            const prev = options?.merge && mockProjects.has(id)
              ? mockProjects.get(id)
              : {};
            mockProjects.set(id, {...prev, ...structuredClone(record)});
          },
        };
      },
    };
  },
};

const mockAdmin = {
  auth: () => ({
    async verifyIdToken(token) {
      const uid = tokenToUid.get(token);
      if (!uid) {
        throw new Error('Invalid token');
      }
      return {uid};
    },
  }),
  appCheck: () => ({
    async verifyToken() {
      return {appId: 'test-app'};
    },
  }),
};

// Intercept firebase-admin before loading compiled functions bundle.
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (parent?.filename.endsWith('/lib/index.js')) {
    if (request === 'firebase-admin/firestore') return {getFirestore: () => mockFirestore};
    if (request === 'firebase-admin/auth') return {getAuth: mockAdmin.auth};
    if (request === 'firebase-admin/app-check') return {getAppCheck: mockAdmin.appCheck};
  }
  return originalLoad.call(this, request, parent, isMain);
};

const {projectsApi} = require('../lib/index.js');

function sendRequest(port, {method = 'GET', path, headers = {}, body = null}) {
  return new Promise((resolve, reject) => {
    const payload = body !== null ? JSON.stringify(body) : null;
    const reqHeaders = {
      ...(payload !== null
        ? {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload),
          }
        : {}),
      ...headers,
    };
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers: reqHeaders,
      },
      res => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', chunk => {
          raw += chunk;
        });
        res.on('end', () => {
          let json = null;
          try {
            json = JSON.parse(raw);
          } catch (_) {}
          resolve({status: res.statusCode, raw, json});
        });
      },
    );
    req.on('error', reject);
    if (payload !== null) {
      req.write(payload);
    }
    req.end();
  });
}

let server;
let port;

test.before(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, res) => {
    projectsApi(req, res);
  });
  server = http.createServer(app);

  await new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      port = server.address().port;
      resolve();
    });
  });
});

test.after(async () => {
  if (typeof server.closeAllConnections === 'function') {
    server.closeAllConnections();
  }
  await new Promise(resolve => server.close(resolve));
});

test.beforeEach(() => {
  seedProjects();
});

test('unauthenticated GET /v1/projects/{id} returns 401 and does not leak private project data', async () => {
  const res = await sendRequest(port, {
    method: 'GET',
    path: `/v1/projects/${CANARY_PROJECT_ID}`,
  });
  assert.equal(res.status, 401);
  assert.ok(!res.raw.includes(CANARY_SECRET));
  assert.ok(!res.raw.includes('Private Canary Project'));
});

test('invalid Bearer token GET /v1/projects/{id} returns 401 without leaking data', async () => {
  const res = await sendRequest(port, {
    method: 'GET',
    path: `/v1/projects/${CANARY_PROJECT_ID}`,
    headers: {Authorization: 'Bearer invalid-token'},
  });
  assert.equal(res.status, 401);
  assert.ok(!res.raw.includes(CANARY_SECRET));
});

test('unauthenticated GET for non-existent project returns 401 (no existence oracle)', async () => {
  const res = await sendRequest(port, {
    method: 'GET',
    path: '/v1/projects/proj_does_not_exist',
  });
  assert.equal(res.status, 401);
});

test('authenticated non-member GET /v1/projects/{id} returns 403 and does not leak project data', async () => {
  const res = await sendRequest(port, {
    method: 'GET',
    path: `/v1/projects/${CANARY_PROJECT_ID}`,
    headers: {Authorization: 'Bearer token-outsider'},
  });
  assert.equal(res.status, 403);
  assert.ok(!res.raw.includes(CANARY_SECRET));
  assert.ok(!res.raw.includes('Private Canary Project'));
});

test('authenticated owner GET /v1/projects/{id} returns 200 with project payload', async () => {
  const res = await sendRequest(port, {
    method: 'GET',
    path: `/v1/projects/${CANARY_PROJECT_ID}`,
    headers: {Authorization: 'Bearer token-owner'},
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.projectId, CANARY_PROJECT_ID);
  assert.equal(res.json.project.summary, CANARY_SECRET);
});

test('authenticated member in memberIds GET /v1/projects/{id} returns 200 with project payload', async () => {
  const res = await sendRequest(port, {
    method: 'GET',
    path: '/v1/projects/proj_shared_member_001',
    headers: {Authorization: 'Bearer token-member'},
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.projectId, 'proj_shared_member_001');
  assert.equal(res.json.project.name, 'Shared Team Project');
});

test('legacy project without visibility or memberIds fails closed for unauthenticated and non-owner callers', async () => {
  const unauth = await sendRequest(port, {
    method: 'GET',
    path: '/v1/projects/proj_legacy_no_members',
  });
  assert.equal(unauth.status, 401);
  assert.ok(!unauth.raw.includes('LEGACY_SECRET_PAYLOAD'));

  const outsider = await sendRequest(port, {
    method: 'GET',
    path: '/v1/projects/proj_legacy_no_members',
    headers: {Authorization: 'Bearer token-outsider'},
  });
  assert.equal(outsider.status, 403);
  assert.ok(!outsider.raw.includes('LEGACY_SECRET_PAYLOAD'));

  const owner = await sendRequest(port, {
    method: 'GET',
    path: '/v1/projects/proj_legacy_no_members',
    headers: {Authorization: 'Bearer token-owner'},
  });
  assert.equal(owner.status, 200);
  assert.equal(owner.json.projectId, 'proj_legacy_no_members');
});

test('legacy project with @handle entries in memberIds denies non-owner callers', async () => {
  const outsider = await sendRequest(port, {
    method: 'GET',
    path: '/v1/projects/proj_legacy_handles_only',
    headers: {Authorization: 'Bearer token-outsider'},
  });
  assert.equal(outsider.status, 403);
  assert.ok(!outsider.raw.includes('LEGACY_HANDLE_SECRET'));
});

test('authenticated GET for non-existent project returns 404', async () => {
  const res = await sendRequest(port, {
    method: 'GET',
    path: '/v1/projects/proj_does_not_exist',
    headers: {Authorization: 'Bearer token-owner'},
  });
  assert.equal(res.status, 404);
});

test('authenticated PUT normalizes memberIds to UIDs and blocks non-owner updates', async () => {
  const writeRes = await sendRequest(port, {
    method: 'PUT',
    path: '/v1/projects/proj_write_001',
    headers: {'X-Firebase-AppCheck': 'test-token', Authorization: 'Bearer token-owner'},
    body: {
      memberIds: ['@owner', 'member_uid_2', '@alex'],
      memberHandles: ['@owner', '@alex'],
      project: {id: 'proj_write_001', name: 'New Shared Project'},
      tasks: [],
      resources: [],
    },
  });
  assert.equal(writeRes.status, 200);
  assert.deepEqual(writeRes.json.record.memberIds, ['owner_uid_1', 'member_uid_2']);

  const memberRead = await sendRequest(port, {
    method: 'GET',
    path: '/v1/projects/proj_write_001',
    headers: {Authorization: 'Bearer token-member'},
  });
  assert.equal(memberRead.status, 200);

  const nonOwnerWrite = await sendRequest(port, {
    method: 'PUT',
    path: '/v1/projects/proj_write_001',
    headers: {'X-Firebase-AppCheck': 'test-token', Authorization: 'Bearer token-outsider'},
    body: {
      project: {id: 'proj_write_001', name: 'Hijacked'},
    },
  });
  assert.equal(nonOwnerWrite.status, 403);
});
