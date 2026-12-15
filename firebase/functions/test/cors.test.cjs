'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const {getAppCheck} = require('firebase-admin/app-check');
const {getApps, deleteApp} = require('firebase-admin/app');
const logger = require('firebase-functions/logger');

const INDEX_MODULE_PATH = require.resolve('../lib/index.js');

const ENV_KEYS = [
  'GCLOUD_PROJECT',
  'GOOGLE_CLOUD_PROJECT',
  'FIREBASE_CONFIG',
  'FIREBASE_HOSTING_ORIGIN',
  'FUNCTIONS_EMULATOR',
  'FIREBASE_EMULATOR_HUB',
];

const HTTP_HANDLERS = [
  {name: 'agreementsApi', path: '/v1/agreements'},
  {name: 'receiveReport', path: '/v1/reports'},
  {name: 'submitBenchmark', path: '/v1/benchmarks'},
  {name: 'evaluateSafety', path: '/v1/moderation/evaluate'},
  {name: 'hybridAiGenerate', path: '/v1/ai/generate'},
  {name: 'spacesApi', path: '/v1/spaces'},
  {name: 'hubApi', path: '/v1/hub'},
  {name: 'projectsApi', path: '/v1/projects'},
];

function clearEnv() {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
}

async function resetFirebaseApps() {
  await Promise.all(getApps().map(deleteApp));
}

async function loadFunctionsModule(envOverrides = {}) {
  clearEnv();
  await resetFirebaseApps();
  for (const [key, value] of Object.entries(envOverrides)) {
    if (value !== undefined) {
      process.env[key] = value;
    }
  }
  delete require.cache[INDEX_MODULE_PATH];
  return require(INDEX_MODULE_PATH);
}

async function sendRequest(handler, {method, path, headers = {}, body}) {
  const app = express();
  app.use(express.json());
  app.use((req, res) => handler(req, res));

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const {port} = server.address();

  try {
    return await new Promise((resolve, reject) => {
      const payload = body !== undefined ? JSON.stringify(body) : undefined;
      const reqHeaders = {...headers};
      if (payload !== undefined) {
        reqHeaders['content-type'] = 'application/json';
        reqHeaders['content-length'] = Buffer.byteLength(payload);
      }

      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path,
          method,
          headers: reqHeaders,
        },
        res => {
          const chunks = [];
          res.on('data', chunk => chunks.push(chunk));
          res.on('end', () => {
            resolve({
              statusCode: res.statusCode,
              headers: res.headers,
              body: Buffer.concat(chunks).toString('utf8'),
            });
          });
        },
      );
      req.on('error', reject);
      if (payload !== undefined) {
        req.write(payload);
      }
      req.end();
    });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

test('getAllowedCorsOrigins fails closed and logs a warning when unset', async () => {
  const warnings = [];
  const originalWarn = logger.warn;
  logger.warn = (...args) => warnings.push(args);

  try {
    const mod = await loadFunctionsModule();
    assert.ok(
      warnings.length >= 1,
      'Expected startup warning when CORS origins are unset',
    );

    warnings.length = 0;
    const origins = mod.getAllowedCorsOrigins();
    assert.equal(origins, false);
    assert.equal(warnings.length, 1);
    assert.match(String(warnings[0][0]), /CORS fail-closed/i);
  } finally {
    logger.warn = originalWarn;
  }
});

test('getAllowedCorsOrigins resolves exact origins from GCLOUD_PROJECT and never returns RegExp', async () => {
  const mod = await loadFunctionsModule({GCLOUD_PROJECT: 'taskthread-prod'});
  const origins = mod.getAllowedCorsOrigins();
  assert.deepEqual(origins, [
    'https://taskthread-prod.web.app',
    'https://taskthread-prod.firebaseapp.com',
  ]);
  assert.ok(origins.every(o => typeof o === 'string'));
});

test('getAllowedCorsOrigins resolves origins from GOOGLE_CLOUD_PROJECT and FIREBASE_CONFIG', async () => {
  const modGoogle = await loadFunctionsModule({
    GOOGLE_CLOUD_PROJECT: 'taskthread-gcp',
  });
  assert.deepEqual(modGoogle.getAllowedCorsOrigins(), [
    'https://taskthread-gcp.web.app',
    'https://taskthread-gcp.firebaseapp.com',
  ]);

  const modFirebaseConfig = await loadFunctionsModule({
    FIREBASE_CONFIG: JSON.stringify({projectId: 'taskthread-cfg'}),
  });
  assert.deepEqual(modFirebaseConfig.getAllowedCorsOrigins(), [
    'https://taskthread-cfg.web.app',
    'https://taskthread-cfg.firebaseapp.com',
  ]);
});

test('getAllowedCorsOrigins validates and deduplicates FIREBASE_HOSTING_ORIGIN', async () => {
  const modCustom = await loadFunctionsModule({
    GCLOUD_PROJECT: 'taskthread-prod',
    FIREBASE_HOSTING_ORIGIN: 'https://portal.taskthread.app///',
  });
  assert.deepEqual(modCustom.getAllowedCorsOrigins(), [
    'https://portal.taskthread.app',
    'https://taskthread-prod.web.app',
    'https://taskthread-prod.firebaseapp.com',
  ]);
  assert.equal(modCustom.getProjectHostingOrigin(), 'https://portal.taskthread.app');

  const modDuplicate = await loadFunctionsModule({
    GCLOUD_PROJECT: 'taskthread-prod',
    FIREBASE_HOSTING_ORIGIN: 'https://taskthread-prod.web.app/',
  });
  assert.deepEqual(modDuplicate.getAllowedCorsOrigins(), [
    'https://taskthread-prod.web.app',
    'https://taskthread-prod.firebaseapp.com',
  ]);

  const modOnlyExplicit = await loadFunctionsModule({
    FIREBASE_HOSTING_ORIGIN: 'https://only-custom.example.com',
  });
  assert.deepEqual(modOnlyExplicit.getAllowedCorsOrigins(), [
    'https://only-custom.example.com',
  ]);
});

test('getAllowedCorsOrigins rejects invalid schemes, paths, credentials, and non-emulator localhost', async () => {
  const invalidValues = [
    'http://portal.taskthread.app',
    'http://localhost:5000',
    'javascript:alert(1)',
    '*',
    'https://user:pass@portal.taskthread.app',
    'https://portal.taskthread.app/extra',
    'https://portal.taskthread.app?foo=bar',
    'not-a-valid-url',
  ];

  const originalWarn = logger.warn;
  logger.warn = () => {};
  try {
    for (const value of invalidValues) {
      const mod = await loadFunctionsModule({FIREBASE_HOSTING_ORIGIN: value});
      assert.equal(
        mod.getAllowedCorsOrigins(),
        false,
        `Expected invalid origin "${value}" to be rejected`,
      );
      assert.equal(
        mod.getProjectHostingOrigin(),
        '',
        `Expected invalid hosting origin "${value}" to be ignored`,
      );
    }
  } finally {
    logger.warn = originalWarn;
  }
});

test('getAllowedCorsOrigins allows http://localhost only inside Firebase emulator', async () => {
  const mod = await loadFunctionsModule({
    FUNCTIONS_EMULATOR: 'true',
    FIREBASE_HOSTING_ORIGIN: 'http://localhost:5000/',
  });
  assert.deepEqual(mod.getAllowedCorsOrigins(), ['http://localhost:5000']);
  assert.equal(mod.getProjectHostingOrigin(), 'http://localhost:5000');
});

test('all seven HTTP handlers reject untrusted web.app and firebaseapp.com preflight origins when unset', async () => {
  const originalWarn = logger.warn;
  logger.warn = () => {};
  try {
    const mod = await loadFunctionsModule();
    const untrustedOrigins = [
      'https://unrelated-tenant-123.web.app',
      'https://unrelated-tenant-123.firebaseapp.com',
    ];

    for (const {name, path} of HTTP_HANDLERS) {
      for (const origin of untrustedOrigins) {
        const res = await sendRequest(mod[name], {
          method: 'OPTIONS',
          path,
          headers: {
            origin,
            'access-control-request-method': 'POST',
          },
        });
        assert.equal(
          res.headers['access-control-allow-origin'],
          undefined,
          `${name} must not emit Access-Control-Allow-Origin for ${origin} when unset`,
        );
      }
    }
  } finally {
    logger.warn = originalWarn;
  }
});

test('all seven HTTP handlers approve configured project origins and reject untrusted origins', async () => {
  const mod = await loadFunctionsModule({
    GCLOUD_PROJECT: 'taskthread-prod',
    FIREBASE_HOSTING_ORIGIN: 'https://portal.taskthread.app',
  });

  const allowedOrigins = [
    'https://portal.taskthread.app',
    'https://taskthread-prod.web.app',
    'https://taskthread-prod.firebaseapp.com',
  ];

  for (const {name, path} of HTTP_HANDLERS) {
    for (const origin of allowedOrigins) {
      const res = await sendRequest(mod[name], {
        method: 'OPTIONS',
        path,
        headers: {
          origin,
          'access-control-request-method': 'POST',
        },
      });
      assert.equal(res.statusCode, 204, `${name} should approve ${origin}`);
      assert.equal(
        res.headers['access-control-allow-origin'],
        origin,
        `${name} should reflect allowed origin ${origin}`,
      );
    }

    const rejected = await sendRequest(mod[name], {
      method: 'OPTIONS',
      path,
      headers: {
        origin: 'https://unrelated-tenant-123.web.app',
        'access-control-request-method': 'POST',
      },
    });
    assert.equal(
      rejected.headers['access-control-allow-origin'],
      undefined,
      `${name} must not emit Access-Control-Allow-Origin for untrusted origin`,
    );
  }
});

test('native mobile clients without Origin header remain unaffected when CORS is fail-closed', async () => {
  const originalWarn = logger.warn;
  logger.warn = () => {};
  let appCheckSvc;
  let originalVerifyToken;
  try {
    const mod = await loadFunctionsModule();
    appCheckSvc = getAppCheck();
    originalVerifyToken = appCheckSvc.verifyToken;
    appCheckSvc.verifyToken = async token => {
      assert.equal(token, 'valid-native-app-check-token');
      return {appId: '1:123:android:native', token: {sub: 'native-client'}};
    };
    const res = await sendRequest(mod.evaluateSafety, {
      method: 'POST',
      path: '/v1/moderation/evaluate',
      headers: {'x-firebase-appcheck': 'valid-native-app-check-token'},
      body: {text: 'Schedule a project review for Monday.'},
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['access-control-allow-origin'], undefined);
    const parsed = JSON.parse(res.body);
    assert.equal(parsed.allowed, true);
  } finally {
    if (appCheckSvc && originalVerifyToken) {
      appCheckSvc.verifyToken = originalVerifyToken;
    }
    logger.warn = originalWarn;
  }
});
