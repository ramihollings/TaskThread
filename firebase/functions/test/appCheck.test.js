'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const {getAppCheck} = require('firebase-admin/app-check');
const {getAuth} = require('firebase-admin/auth');
const {getFirestore} = require('firebase-admin/firestore');

// Ensure env is clean before loading compiled functions
delete process.env.ENFORCE_APP_CHECK;
delete process.env.FUNCTIONS_EMULATOR;
process.env.FIREBASE_HOSTING_ORIGIN = 'https://taskthread-test.web.app';

const fns = require('../lib/index.js');

const VALID_APP_CHECK_TOKEN = 'valid-app-check-token';
const VALID_AUTH_TOKEN = 'valid-auth-token';

function installAdminMocks() {
  const appCheckSvc = getAppCheck();
  const authSvc = getAuth();
  const fakeDb = getFirestore();

  const originalVerifyAppCheck = appCheckSvc.verifyToken.bind(appCheckSvc);
  const originalVerifyIdToken = authSvc.verifyIdToken.bind(authSvc);
  const originalCollection = fakeDb.collection.bind(fakeDb);

  const fakeSpaces = {
    'public-space': {
      id: 'public-space',
      name: 'Public Release Radar',
      visibility: 'public',
      ownerId: 'owner-1',
      data: [{title: 'Item 1', status: 'Done'}],
    },
    'private-space': {
      id: 'private-space',
      name: 'Private Space',
      visibility: 'private',
      ownerId: 'owner-1',
      memberIds: ['member-2'],
      data: [],
    },
  };

  const fakeProjects = {
    'shared-proj': {
      ownerId: 'owner-1',
      projectId: 'shared-proj',
      project: {id: 'shared-proj', name: 'Shared Launch'},
      tasks: [],
    },
  };

  appCheckSvc.verifyToken = async token => {
    if (token === VALID_APP_CHECK_TOKEN) {
      return {appId: '1:123:android:abc', token: {sub: 'app'}};
    }
    throw new Error('Invalid App Check token');
  };

  authSvc.verifyIdToken = async token => {
    if (token === VALID_AUTH_TOKEN) {
      return {uid: 'owner-1'};
    }
    throw new Error('Invalid Auth token');
  };

  fakeDb.collection = name => {
    if (name === 'spaces') {
      return {
        doc: id => ({
          get: async () => ({
            exists: Boolean(fakeSpaces[id]),
            data: () => fakeSpaces[id],
          }),
          set: async () => undefined,
        }),
      };
    }
    if (name === 'projects') {
      return {
        doc: id => ({
          get: async () => ({
            exists: Boolean(fakeProjects[id]),
            data: () => fakeProjects[id],
          }),
          set: async () => undefined,
        }),
      };
    }
    if (name === 'hub_items') {
      const chain = {
        where: () => chain,
        orderBy: () => chain,
        limit: () => chain,
        get: async () => ({
          docs: [
            {
              id: 'hub-1',
              data: () => ({title: 'Standup Brief', kind: 'skill'}),
            },
          ],
        }),
      };
      return chain;
    }
    if (name === 'benchmarks') {
      const chain = {
        orderBy: () => chain,
        limit: () => chain,
        get: async () => ({
          docs: [
            {
              id: 'bench-1',
              data: () => ({deviceInfo: {model: 'Pixel'}, submittedAt: 1}),
            },
          ],
        }),
        add: async () => ({id: 'bench-new'}),
      };
      return chain;
    }
    return originalCollection(name);
  };

  return () => {
    appCheckSvc.verifyToken = originalVerifyAppCheck;
    authSvc.verifyIdToken = originalVerifyIdToken;
    fakeDb.collection = originalCollection;
  };
}

let ipCounter = 1;

function invokeHttp(handler, {method = 'GET', path = '/', headers = {}, body}) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', chunk => chunks.push(chunk));
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        try {
          req.body = raw ? JSON.parse(raw) : {};
        } catch {
          req.body = {};
        }
        req.header = name => req.headers[name.toLowerCase()];
        req.is = type => req.header('content-type') === type;
        const urlObj = new URL(req.url, 'http://127.0.0.1');
        req.path = urlObj.pathname;
        req.query = Object.fromEntries(urlObj.searchParams.entries());
        res.status = code => {
          res.statusCode = code;
          return res;
        };
        res.json = obj => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(obj));
          return res;
        };
        res.send = val => {
          if (typeof val === 'object' && val !== null) {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(val));
          } else {
            res.end(val ?? '');
          }
          return res;
        };
        Promise.resolve(handler(req, res)).catch(reject);
      });
    });

    server.listen(0, '127.0.0.1', () => {
      const {port} = server.address();
      const payload = body !== undefined ? JSON.stringify(body) : undefined;
      const reqHeaders = {
        'x-forwarded-for': `10.0.0.${ipCounter++}`,
        ...headers,
      };
      if (payload !== undefined) {
        reqHeaders['content-type'] = 'application/json';
        reqHeaders['content-length'] = Buffer.byteLength(payload);
      }

      const clientReq = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path,
          method,
          headers: reqHeaders,
        },
        res => {
          const resChunks = [];
          res.on('data', c => resChunks.push(c));
          res.on('end', () => {
            server.close();
            const text = Buffer.concat(resChunks).toString('utf8');
            let parsed = null;
            try {
              parsed = text ? JSON.parse(text) : null;
            } catch {
              parsed = text;
            }
            resolve({statusCode: res.statusCode, body: parsed});
          });
        },
      );
      clientReq.on('error', err => {
        server.close();
        reject(err);
      });
      if (payload !== undefined) {
        clientReq.write(payload);
      }
      clientReq.end();
    });
  });
}

test('isAppCheckEnforcedByDefault enforces unless emulator + explicit opt-out', () => {
  const prevEmu = process.env.FUNCTIONS_EMULATOR;
  const prevEnforce = process.env.ENFORCE_APP_CHECK;
  try {
    delete process.env.FUNCTIONS_EMULATOR;
    delete process.env.ENFORCE_APP_CHECK;
    assert.equal(fns.isAppCheckEnforcedByDefault(), true);

    process.env.ENFORCE_APP_CHECK = 'false';
    assert.equal(
      fns.isAppCheckEnforcedByDefault(),
      true,
      'ENFORCE_APP_CHECK=false must not disable enforcement outside emulator',
    );

    process.env.FUNCTIONS_EMULATOR = 'true';
    delete process.env.ENFORCE_APP_CHECK;
    assert.equal(
      fns.isAppCheckEnforcedByDefault(),
      true,
      'Emulator without explicit opt-out must still enforce App Check',
    );

    process.env.ENFORCE_APP_CHECK = 'false';
    assert.equal(
      fns.isAppCheckEnforcedByDefault(),
      false,
      'Emulator with ENFORCE_APP_CHECK=false opts out',
    );
  } finally {
    if (prevEmu === undefined) {
      delete process.env.FUNCTIONS_EMULATOR;
    } else {
      process.env.FUNCTIONS_EMULATOR = prevEmu;
    }
    if (prevEnforce === undefined) {
      delete process.env.ENFORCE_APP_CHECK;
    } else {
      process.env.ENFORCE_APP_CHECK = prevEnforce;
    }
  }
});

test('write, safety, and live AI endpoints reject missing App Check with 401 when ENFORCE_APP_CHECK is unset', async () => {
  const restore = installAdminMocks();
  delete process.env.ENFORCE_APP_CHECK;
  delete process.env.FUNCTIONS_EMULATOR;
  try {
    const cases = [
      {
        name: 'POST /v1/safety/evaluate',
        handler: fns.evaluateSafety,
        method: 'POST',
        path: '/v1/safety/evaluate',
        body: {text: 'hello'},
      },
      {
        name: 'POST /v1/reports',
        handler: fns.receiveReport,
        method: 'POST',
        path: '/v1/reports',
        body: {version: 1, kind: 'feedback', data: {msg: 'hi'}},
      },
      {
        name: 'POST /v1/benchmarks',
        handler: fns.submitBenchmark,
        method: 'POST',
        path: '/v1/benchmarks',
        body: {deviceInfo: {model: 'Pixel'}, benchmarkResult: {tps: 20}},
      },
      {
        name: 'POST /v1/ai/generate (no origin)',
        handler: fns.hybridAiGenerate,
        method: 'POST',
        path: '/v1/ai/generate',
        body: {prompt: 'hello'},
      },
      {
        name: 'POST /v1/ai/generate (cross-origin)',
        handler: fns.hybridAiGenerate,
        method: 'POST',
        path: '/v1/ai/generate',
        headers: {origin: 'https://untrusted.example.com'},
        body: {prompt: 'hello'},
      },
      {
        name: 'POST /v1/spaces',
        handler: fns.spacesApi,
        method: 'POST',
        path: '/v1/spaces',
        headers: {authorization: `Bearer ${VALID_AUTH_TOKEN}`},
        body: {space: {id: 's1', name: 'Test'}},
      },
      {
        name: 'PUT /v1/spaces/s1',
        handler: fns.spacesApi,
        method: 'PUT',
        path: '/v1/spaces/s1',
        headers: {authorization: `Bearer ${VALID_AUTH_TOKEN}`},
        body: {space: {id: 's1', name: 'Test'}},
      },
      {
        name: 'POST /v1/hub',
        handler: fns.hubApi,
        method: 'POST',
        path: '/v1/hub',
        headers: {authorization: `Bearer ${VALID_AUTH_TOKEN}`},
        body: {title: 'Test', kind: 'skill'},
      },
      {
        name: 'POST /v1/agreements',
        handler: fns.agreementsApi,
        method: 'POST',
        path: '/v1/agreements',
        headers: {authorization: `Bearer ${VALID_AUTH_TOKEN}`},
        body: {action: 'list', ownerUid: 'owner-1'},
      },
      {
        name: 'POST /v1/projects',
        handler: fns.projectsApi,
        method: 'POST',
        path: '/v1/projects',
        headers: {authorization: `Bearer ${VALID_AUTH_TOKEN}`},
        body: {project: {id: 'p1', name: 'Proj'}},
      },
    ];

    for (const c of cases) {
      const res = await invokeHttp(c.handler, c);
      assert.equal(
        res.statusCode,
        401,
        `${c.name} should return 401 without App Check, got ${res.statusCode}: ${JSON.stringify(res.body)}`,
      );
      assert.match(
        String(res.body?.error || ''),
        /App Check/i,
        `${c.name} error message should mention App Check`,
      );
    }
  } finally {
    restore();
  }
});

test('public read-only GET endpoints and same-origin AI preview succeed without App Check', async () => {
  const restore = installAdminMocks();
  delete process.env.ENFORCE_APP_CHECK;
  delete process.env.FUNCTIONS_EMULATOR;
  try {
    const spaceRes = await invokeHttp(fns.spacesApi, {
      method: 'GET',
      path: '/v1/spaces/public-space',
    });
    assert.equal(spaceRes.statusCode, 200);
    assert.equal(spaceRes.body.id, 'public-space');

    const projectRes = await invokeHttp(fns.projectsApi, {
      method: 'GET',
      path: '/v1/projects/shared-proj',
      headers: {authorization: `Bearer ${VALID_AUTH_TOKEN}`},
    });
    assert.equal(projectRes.statusCode, 200);
    assert.equal(projectRes.body.projectId, 'shared-proj');

    const hubRes = await invokeHttp(fns.hubApi, {
      method: 'GET',
      path: '/v1/hub',
    });
    assert.equal(hubRes.statusCode, 200);
    assert.equal(hubRes.body.items.length, 1);

    const benchRes = await invokeHttp(fns.submitBenchmark, {
      method: 'GET',
      path: '/v1/benchmarks',
    });
    assert.equal(benchRes.statusCode, 200);
    assert.equal(benchRes.body.items.length, 1);

    const previewRes = await invokeHttp(fns.hybridAiGenerate, {
      method: 'POST',
      path: '/v1/ai/generate',
      headers: {origin: 'https://taskthread-test.web.app'},
      body: {prompt: '#release Ship Task Thread'},
    });
    assert.equal(previewRes.statusCode, 200);
    assert.equal(previewRes.body.configured, false);
    assert.equal(previewRes.body.authenticated, false);
    assert.match(previewRes.body.text, /Preview Mode/);
  } finally {
    restore();
  }
});

test('invalid X-Firebase-AppCheck header is rejected with 401 even on read-only endpoints', async () => {
  const restore = installAdminMocks();
  delete process.env.ENFORCE_APP_CHECK;
  delete process.env.FUNCTIONS_EMULATOR;
  try {
    const invalidHeaders = {'x-firebase-appcheck': 'bogus-token'};

    for (const req of [
      {handler: fns.spacesApi, method: 'GET', path: '/v1/spaces/public-space'},
      {
        handler: fns.projectsApi,
        method: 'GET',
        path: '/v1/projects/shared-proj',
      },
      {handler: fns.hubApi, method: 'GET', path: '/v1/hub'},
      {handler: fns.submitBenchmark, method: 'GET', path: '/v1/benchmarks'},
      {
        handler: fns.hybridAiGenerate,
        method: 'POST',
        path: '/v1/ai/generate',
        headers: {
          ...invalidHeaders,
          origin: 'https://taskthread-test.web.app',
        },
        body: {prompt: 'hello'},
      },
    ]) {
      const res = await invokeHttp(req.handler, {
        ...req,
        headers: req.headers || invalidHeaders,
      });
      assert.equal(res.statusCode, 401);
      assert.match(String(res.body?.error || ''), /Invalid Firebase App Check/i);
    }
  } finally {
    restore();
  }
});

test('private Space GET enforces Firebase Auth membership checks without App Check', async () => {
  const restore = installAdminMocks();
  delete process.env.ENFORCE_APP_CHECK;
  delete process.env.FUNCTIONS_EMULATOR;
  try {
    const unauthRes = await invokeHttp(fns.spacesApi, {
      method: 'GET',
      path: '/v1/spaces/private-space',
    });
    assert.equal(unauthRes.statusCode, 403);

    const ownerRes = await invokeHttp(fns.spacesApi, {
      method: 'GET',
      path: '/v1/spaces/private-space',
      headers: {authorization: `Bearer ${VALID_AUTH_TOKEN}`},
    });
    assert.equal(ownerRes.statusCode, 200);
    assert.equal(ownerRes.body.id, 'private-space');
  } finally {
    restore();
  }
});

test('valid X-Firebase-AppCheck token succeeds on evaluateSafety', async () => {
  const restore = installAdminMocks();
  delete process.env.ENFORCE_APP_CHECK;
  delete process.env.FUNCTIONS_EMULATOR;
  try {
    const res = await invokeHttp(fns.evaluateSafety, {
      method: 'POST',
      path: '/v1/safety/evaluate',
      headers: {'x-firebase-appcheck': VALID_APP_CHECK_TOKEN},
      body: {text: 'hello'},
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.allowed, true);
  } finally {
    restore();
  }
});

test('local emulator opt-out allows missing App Check on evaluateSafety', async () => {
  const restore = installAdminMocks();
  process.env.FUNCTIONS_EMULATOR = 'true';
  process.env.ENFORCE_APP_CHECK = 'false';
  try {
    const res = await invokeHttp(fns.evaluateSafety, {
      method: 'POST',
      path: '/v1/safety/evaluate',
      body: {text: 'hello'},
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.allowed, true);
  } finally {
    delete process.env.FUNCTIONS_EMULATOR;
    delete process.env.ENFORCE_APP_CHECK;
    restore();
  }
});

test('callable functions agentTurn and resolveAction enforce App Check by default', async () => {
  const restore = installAdminMocks();
  delete process.env.ENFORCE_APP_CHECK;
  delete process.env.FUNCTIONS_EMULATOR;
  try {
    const agentRes = await invokeHttp(fns.agentTurn, {
      method: 'POST',
      path: '/',
      headers: {authorization: `Bearer ${VALID_AUTH_TOKEN}`},
      body: {data: {threadId: 't1', text: 'hello'}},
    });
    assert.equal(agentRes.statusCode, 401);
    assert.equal(agentRes.body?.error?.status, 'UNAUTHENTICATED');

    const resolveRes = await invokeHttp(fns.resolveAction, {
      method: 'POST',
      path: '/',
      headers: {authorization: `Bearer ${VALID_AUTH_TOKEN}`},
      body: {data: {pendingId: 'p1', decision: 'declined', argsHash: 'abc'}},
    });
    assert.equal(resolveRes.statusCode, 401);
    assert.equal(resolveRes.body?.error?.status, 'UNAUTHENTICATED');
  } finally {
    restore();
  }
});

test('agreements require a current signed-in account matching the requested owner', async () => {
  const restore = installAdminMocks();
  try {
    let checkedRevocation;
    getAuth().verifyIdToken = async (token, checkRevoked) => {
      checkedRevocation = checkRevoked;
      return {uid: 'owner-1', firebase: {sign_in_provider: token}};
    };
    for (const [provider, ownerUid, status] of [
      ['anonymous', 'owner-1', 401],
      ['password', 'other', 403],
    ]) {
      const res = await invokeHttp(fns.agreementsApi, {
        method: 'POST',
        path: '/v1/agreements',
        headers: {
          authorization: 'Bearer ' + provider,
          'x-firebase-appcheck': VALID_APP_CHECK_TOKEN,
        },
        body: {action: 'list', ownerUid},
      });
      assert.equal(res.statusCode, status);
      assert.equal(checkedRevocation, true);
    }
  } finally {
    restore();
  }
});
