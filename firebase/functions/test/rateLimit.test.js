/* eslint-env node */
'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const {afterEach, beforeEach, describe, it} = require('node:test');
const express = require('express');

const {
  MAX_RATE_LIMIT_ENTRIES,
  checkRateLimit,
  evaluateSafety,
  getCallerKey,
  getRateLimitStoreSize,
  getTrustedProxyHops,
  resetRateLimitStore,
} = require('../lib/index');

function hashIp(ip) {
  return `ip:${crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16)}`;
}

function makeReq({headers = {}, ip, remoteAddress} = {}) {
  return {
    headers,
    ip,
    socket: remoteAddress ? {remoteAddress} : undefined,
  };
}

function postJson(port, headers, body) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: '/v1/safety/evaluate',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          ...headers,
        },
      },
      res => {
        let raw = '';
        res.on('data', chunk => {
          raw += chunk;
        });
        res.on('end', () => {
          let parsed = null;
          try {
            parsed = JSON.parse(raw);
          } catch {
            parsed = raw;
          }
          resolve({status: res.statusCode, body: parsed});
        });
      },
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

describe('getTrustedProxyHops', () => {
  const originalHops = process.env.TRUSTED_PROXY_HOPS;

  afterEach(() => {
    if (originalHops === undefined) {
      delete process.env.TRUSTED_PROXY_HOPS;
    } else {
      process.env.TRUSTED_PROXY_HOPS = originalHops;
    }
  });

  it('defaults to 1 when TRUSTED_PROXY_HOPS is unset or invalid', () => {
    delete process.env.TRUSTED_PROXY_HOPS;
    assert.equal(getTrustedProxyHops(), 1);

    for (const invalid of ['', '0', '-2', '1.5', '2abc', 'not-a-number']) {
      process.env.TRUSTED_PROXY_HOPS = invalid;
      assert.equal(getTrustedProxyHops(), 1);
    }
  });

  it('parses valid positive integer TRUSTED_PROXY_HOPS values', () => {
    process.env.TRUSTED_PROXY_HOPS = '2';
    assert.equal(getTrustedProxyHops(), 2);

    process.env.TRUSTED_PROXY_HOPS = ' 3 ';
    assert.equal(getTrustedProxyHops(), 3);
  });
});

describe('getCallerKey', () => {
  const originalHops = process.env.TRUSTED_PROXY_HOPS;
  const originalFastly = process.env.TRUST_FASTLY_CLIENT_IP;

  beforeEach(() => {
    delete process.env.TRUSTED_PROXY_HOPS;
    delete process.env.TRUST_FASTLY_CLIENT_IP;
  });

  afterEach(() => {
    if (originalHops === undefined) {
      delete process.env.TRUSTED_PROXY_HOPS;
    } else {
      process.env.TRUSTED_PROXY_HOPS = originalHops;
    }
    if (originalFastly === undefined) {
      delete process.env.TRUST_FASTLY_CLIENT_IP;
    } else {
      process.env.TRUST_FASTLY_CLIENT_IP = originalFastly;
    }
  });

  it('preserves uid keying for authenticated requests', () => {
    const req = makeReq({
      headers: {'x-forwarded-for': '198.51.100.1, 10.0.0.2'},
      ip: '10.0.0.2',
    });
    assert.equal(getCallerKey(req, 'user-123'), 'uid:user-123');
  });

  it('hashes the rightmost trusted hop so rotating leftmost X-Forwarded-For produces the same key', () => {
    const reqA = makeReq({
      headers: {'x-forwarded-for': '198.51.100.1, 10.0.0.2'},
    });
    const reqB = makeReq({
      headers: {'x-forwarded-for': '198.51.100.25, 10.0.0.2'},
    });

    const keyA = getCallerKey(reqA, null, 1);
    const keyB = getCallerKey(reqB, null, 1);

    assert.equal(keyA, keyB);
    assert.equal(keyA, hashIp('10.0.0.2'));
  });

  it('assigns distinct buckets to distinct real client IPs behind a proxy', () => {
    const reqA = makeReq({
      headers: {'x-forwarded-for': '198.51.100.1, 203.0.113.10'},
    });
    const reqB = makeReq({
      headers: {'x-forwarded-for': '198.51.100.1, 203.0.113.11'},
    });

    assert.notEqual(getCallerKey(reqA, null, 1), getCallerKey(reqB, null, 1));
  });

  it('handles multi-header X-Forwarded-For arrays by joining, splitting, and trimming', () => {
    const req = makeReq({
      headers: {
        'x-forwarded-for': [' 198.51.100.1 , 198.51.100.2 ', '  10.0.0.2 , '],
      },
    });
    assert.equal(getCallerKey(req, null, 1), hashIp('10.0.0.2'));
    assert.equal(getCallerKey(req, null, 2), hashIp('198.51.100.2'));
  });

  it('respects TRUSTED_PROXY_HOPS env var and clamps when chain is shorter than hop count', () => {
    process.env.TRUSTED_PROXY_HOPS = '2';
    const reqTwoHops = makeReq({
      headers: {'x-forwarded-for': '198.51.100.9, 203.0.113.42, 10.0.0.2'},
    });
    assert.equal(getCallerKey(reqTwoHops, null), hashIp('203.0.113.42'));

    const reqShort = makeReq({
      headers: {'x-forwarded-for': '203.0.113.42'},
    });
    assert.equal(getCallerKey(reqShort, null), hashIp('203.0.113.42'));
  });

  it('supports fastly-client-ip only on explicitly trusted deployments', () => {
    const reqWithBoth = makeReq({
      headers: {
        'fastly-client-ip': '198.51.100.99',
        'x-forwarded-for': '198.51.100.1, 10.0.0.2',
      },
    });
    // Default Cloud Run mode: ignore untrusted fastly-client-ip when XFF is present.
    assert.equal(getCallerKey(reqWithBoth, null), hashIp('10.0.0.2'));

    // Firebase Hosting mode: trust fastly-client-ip when opted in.
    process.env.TRUST_FASTLY_CLIENT_IP = 'true';
    assert.equal(getCallerKey(reqWithBoth, null), hashIp('198.51.100.99'));

    // Never trust a client-supplied address, even when XFF is absent.
    delete process.env.TRUST_FASTLY_CLIENT_IP;
    const reqFastlyOnly = makeReq({
      headers: {'fastly-client-ip': ['198.51.100.1', '203.0.113.77']},
    });
    assert.equal(getCallerKey(reqFastlyOnly, null), hashIp('anonymous'));
  });

  it('falls back to req.ip, socket.remoteAddress, and anonymous when headers are empty', () => {
    assert.equal(
      getCallerKey(makeReq({headers: {'x-forwarded-for': ' , '}, ip: '192.0.2.5'}), null),
      hashIp('192.0.2.5'),
    );
    assert.equal(
      getCallerKey(makeReq({remoteAddress: '192.0.2.6'}), null),
      hashIp('192.0.2.6'),
    );
    assert.equal(getCallerKey(makeReq({}), null), hashIp('anonymous'));
  });
});

describe('checkRateLimit bounded store', () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  it('enforces a hard maximum key count when flooded with unique keys', () => {
    const floodCount = MAX_RATE_LIMIT_ENTRIES + 500;
    for (let i = 0; i < floodCount; i++) {
      assert.equal(checkRateLimit('flood', `ip:caller-${i}`, 5), true);
      assert.ok(
        getRateLimitStoreSize() <= MAX_RATE_LIMIT_ENTRIES,
        `Store size ${getRateLimitStoreSize()} exceeded max ${MAX_RATE_LIMIT_ENTRIES}`,
      );
    }
    assert.equal(getRateLimitStoreSize(), MAX_RATE_LIMIT_ENTRIES);
  });

  it('blocks excess requests within the same minute for the same key', () => {
    for (let i = 0; i < 3; i++) {
      assert.equal(checkRateLimit('test', 'ip:same', 3), true);
    }
    assert.equal(checkRateLimit('test', 'ip:same', 3), false);
  });
});

describe('evaluateSafety Express integration', () => {
  // Exercise rate limits in the emulator without a live attestation provider.
  process.env.FUNCTIONS_EMULATOR = "true";
  process.env.ENFORCE_APP_CHECK = "false";
  let server;
  let port;

  beforeEach(async () => {
    resetRateLimitStore();
    delete process.env.TRUSTED_PROXY_HOPS;
    delete process.env.TRUST_FASTLY_CLIENT_IP;

    const app = express();
    app.set('trust proxy', 1);
    app.use(express.json());
    app.post('/v1/safety/evaluate', evaluateSafety);

    await new Promise(resolve => {
      server = app.listen(0, '127.0.0.1', () => {
        port = server.address().port;
        resolve();
      });
    });
  });

  afterEach(async () => {
    if (server) {
      await new Promise(resolve => server.close(resolve));
      server = null;
    }
  });

  it('returns 20 HTTP 200s and 5 HTTP 429s when rotating leftmost X-Forwarded-For from the same real IP', async () => {
    const bypassStatuses = [];
    for (let i = 1; i <= 25; i++) {
      const resp = await postJson(
        port,
        {'X-Forwarded-For': `198.51.100.${i}, 10.0.0.2`},
        {text: 'hello'},
      );
      bypassStatuses.push(resp.status);
    }

    const okCount = bypassStatuses.filter(s => s === 200).length;
    const rateLimitedCount = bypassStatuses.filter(s => s === 429).length;

    assert.equal(okCount, 20);
    assert.equal(rateLimitedCount, 5);
    assert.deepEqual(
      bypassStatuses.slice(0, 20),
      Array.from({length: 20}, () => 200),
    );
    assert.deepEqual(
      bypassStatuses.slice(20),
      Array.from({length: 5}, () => 429),
    );
  });
});
