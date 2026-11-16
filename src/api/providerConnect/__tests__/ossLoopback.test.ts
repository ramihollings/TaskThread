/**
 * OSS loopback flow tests. The native listener, browser and network
 * are all injected fakes — no device is involved. The config mock
 * enables the sideload test flag (the prod-disabled posture is
 * covered in ossLoopback.gating.test.ts).
 */
jest.mock('../config', () => {
  const actual = jest.requireActual('../config');
  return {
    ...actual,
    chatgptPlanEnabled: false,
    chatgptOssLoopbackEnabled: true,
  };
});

// The spec module is lazy-required only when no loopback dep is
// injected; mock it anyway so a missing dep can never touch native.
jest.mock('../../../specs/NativeLoopback', () => ({
  __esModule: true,
  default: null,
}));

import {
  buildOssAuthorizeUrl,
  connectChatGPTOssLoopback,
  refreshChatGPTOssTokens,
  validateOssCallback,
} from '../ossLoopback';
import {base64UrlEncode} from '../sha256';

function encodeJwt(payload: object): string {
  const encode = (obj: object) =>
    Buffer.from(JSON.stringify(obj))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/[=]+$/, '');
  return `${encode({alg: 'none'})}.${encode(payload)}.sig`;
}

/** Deterministic "random" bytes: call N returns bytes starting at N*100. */
function makeRandomBytes() {
  let call = 0;
  return jest.fn((count: number) => {
    const start = call * 100;
    call++;
    return Array.from({length: count}, (_, i) => (start + i) % 256);
  });
}

function makeLoopback(callbackParams: Record<string, string>, port = 51234) {
  const calls: string[] = [];
  return {
    calls,
    loopback: {
      startListener: jest.fn(async () => {
        calls.push('startListener');
        return port;
      }),
      waitForCallback: jest.fn(async (_timeoutMs: number) => {
        calls.push('waitForCallback');
        return callbackParams;
      }),
      stopListener: jest.fn(async () => {
        calls.push('stopListener');
        return true;
      }),
    },
  };
}

function tokenResponse(overrides: Record<string, any> = {}) {
  return {
    status: 200,
    json: async () => ({
      access_token: 'at-oss',
      refresh_token: 'rt-oss',
      expires_in: 3600,
      scope:
        'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct',
      id_token: encodeJwt({email: 'person@example.com', sub: 'user-1'}),
      ...overrides,
    }),
  };
}

describe('buildOssAuthorizeUrl', () => {
  const base = {
    extAgentHostId: 'urn:uuid:host-1',
    redirectUri: 'http://127.0.0.1:51234/auth/callback',
    state: 'state-1',
    nonce: 'nonce-1',
    codeChallenge: 'challenge-1',
  };

  it('first registration sends the dynamic client id + agent hints', () => {
    const url = new URL(buildOssAuthorizeUrl(base));
    expect(url.origin + url.pathname).toBe(
      'https://auth.openai.com/api/accounts/authorize',
    );
    expect(url.searchParams.get('client_id')).toBe('dynamic_agent_client');
    expect(url.searchParams.get('agent_name_hint')).toBe('Task Thread');
    expect(url.searchParams.get('ext_agent_host_id')).toBe('urn:uuid:host-1');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toBe('challenge-1');
    expect(url.searchParams.get('resource')).toBe('https://api.openai.com/v1');
    expect(url.searchParams.get('state')).toBe('state-1');
    expect(url.searchParams.get('nonce')).toBe('nonce-1');
    expect(url.searchParams.get('scope')).toContain(
      'chatgpt.tokens.use.direct',
    );
  });

  it('reauthorization sends the issued id and omits agent_name_hint', () => {
    const url = new URL(
      buildOssAuthorizeUrl({...base, issuedClientId: 'oaiapp_issued123'}),
    );
    expect(url.searchParams.get('client_id')).toBe('oaiapp_issued123');
    expect(url.searchParams.get('agent_name_hint')).toBeNull();
    expect(url.searchParams.get('ext_agent_host_id')).toBe('urn:uuid:host-1');
  });

  it('uses the exact loopback redirect, never localhost', () => {
    const url = buildOssAuthorizeUrl(base);
    expect(url).toContain(
      'redirect_uri=http%3A%2F%2F127.0.0.1%3A51234%2Fauth%2Fcallback',
    );
    expect(url).not.toContain('localhost');
  });
});

describe('validateOssCallback', () => {
  it('returns code + client_id when state matches', () => {
    expect(
      validateOssCallback(
        {code: 'code-1', state: 's', client_id: 'oaiapp_1'},
        's',
      ),
    ).toEqual({code: 'code-1', clientId: 'oaiapp_1'});
  });

  it('rejects a mismatched or missing state', () => {
    expect(() => validateOssCallback({code: 'c', state: 'other'}, 's')).toThrow(
      /did not match/,
    );
    expect(() => validateOssCallback({code: 'c'}, 's')).toThrow(
      /did not match/,
    );
  });

  it('rejects access_denied without exchanging', () => {
    expect(() =>
      validateOssCallback({state: 's', error: 'access_denied'}, 's'),
    ).toThrow(/not approved/);
  });

  it('rejects a callback with no code', () => {
    expect(() => validateOssCallback({state: 's'}, 's')).toThrow(
      /did not return a code/,
    );
  });
});

describe('connectChatGPTOssLoopback', () => {
  const expectedState = base64UrlEncode(
    Array.from({length: 16}, (_, i) => 100 + i),
  );
  const expectedNonce = base64UrlEncode(
    Array.from({length: 16}, (_, i) => 200 + i),
  );

  it('starts the listener first, opens the browser, exchanges the code', async () => {
    const {calls, loopback} = makeLoopback({
      code: 'auth-code',
      state: expectedState,
      client_id: 'oaiapp_issued123',
    });
    const openBrowser: jest.Mock = jest.fn(async () => {
      calls.push('openBrowser');
    });
    const fetchImpl = jest.fn(async () => tokenResponse()) as any;
    let capturedBody = '';
    fetchImpl.mockImplementation(async (_url: string, init: any) => {
      capturedBody = init.body;
      return tokenResponse();
    });

    const tokens = await connectChatGPTOssLoopback(
      {extAgentHostId: 'urn:uuid:host-1'},
      {
        openBrowser,
        loopback: loopback as any,
        fetchImpl,
        randomBytes: makeRandomBytes(),
      },
    );

    // Listener before browser; stop after exchange.
    expect(calls.indexOf('startListener')).toBeLessThan(
      calls.indexOf('openBrowser'),
    );
    expect(calls).toContain('stopListener');
    // Browser got the exact loopback redirect.
    const browserUrl = openBrowser.mock.calls[0]![0] as string;
    expect(browserUrl).toContain(
      'redirect_uri=http%3A%2F%2F127.0.0.1%3A51234%2Fauth%2Fcallback',
    );
    // Exchange form: exact same redirect_uri, issued id, verifier, resource.
    const fields = new URLSearchParams(capturedBody);
    expect(fields.get('grant_type')).toBe('authorization_code');
    expect(fields.get('client_id')).toBe('oaiapp_issued123');
    expect(fields.get('code')).toBe('auth-code');
    expect(fields.get('code_verifier')).toHaveLength(43);
    expect(fields.get('redirect_uri')).toBe(
      'http://127.0.0.1:51234/auth/callback',
    );
    expect(fields.get('resource')).toBe('https://api.openai.com/v1');
    expect(fetchImpl.mock.calls[0][0]).toBe(
      'https://auth.openai.com/api/accounts/oauth/token',
    );
    expect(tokens.accessToken).toBe('at-oss');
    expect(tokens.refreshToken).toBe('rt-oss');
    expect(tokens.issuedClientId).toBe('oaiapp_issued123');
    expect(tokens.accountLabel).toBe('person@example.com');
    expect(tokens.viaOssLoopback).toBe(true);
  });

  it('rejects an incomplete first registration (no issued client_id) without exchanging', async () => {
    const {loopback} = makeLoopback({code: 'c', state: expectedState});
    const fetchImpl = jest.fn() as any;
    await expect(
      connectChatGPTOssLoopback(
        {extAgentHostId: 'urn:uuid:host-1'},
        {
          openBrowser: jest.fn(async () => {}),
          loopback: loopback as any,
          fetchImpl,
          randomBytes: makeRandomBytes(),
        },
      ),
    ).rejects.toThrow(/did not return a client registration/);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(loopback.stopListener).toHaveBeenCalled();
  });

  it('rejects a differing client_id on reauthorization', async () => {
    const {loopback} = makeLoopback({
      code: 'c',
      state: expectedState,
      client_id: 'oaiapp_other',
    });
    const fetchImpl = jest.fn() as any;
    await expect(
      connectChatGPTOssLoopback(
        {issuedClientId: 'oaiapp_saved', extAgentHostId: 'urn:uuid:host-1'},
        {
          openBrowser: jest.fn(async () => {}),
          loopback: loopback as any,
          fetchImpl,
          randomBytes: makeRandomBytes(),
        },
      ),
    ).rejects.toThrow(/different client registration/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reauthorization without a callback client_id reuses the saved one', async () => {
    const {loopback} = makeLoopback({code: 'c', state: expectedState});
    let capturedBody = '';
    const fetchImpl = jest.fn(async (_url: string, init: any) => {
      capturedBody = init.body;
      return tokenResponse();
    }) as any;
    const tokens = await connectChatGPTOssLoopback(
      {issuedClientId: 'oaiapp_saved', extAgentHostId: 'urn:uuid:host-1'},
      {
        openBrowser: jest.fn(async () => {}),
        loopback: loopback as any,
        fetchImpl,
        randomBytes: makeRandomBytes(),
      },
    );
    expect(new URLSearchParams(capturedBody).get('client_id')).toBe(
      'oaiapp_saved',
    );
    expect(tokens.issuedClientId).toBe('oaiapp_saved');
  });

  it('does not exchange on access_denied', async () => {
    const {loopback} = makeLoopback({
      state: expectedState,
      error: 'access_denied',
    });
    const fetchImpl = jest.fn() as any;
    await expect(
      connectChatGPTOssLoopback(
        {extAgentHostId: 'urn:uuid:host-1'},
        {
          openBrowser: jest.fn(async () => {}),
          loopback: loopback as any,
          fetchImpl,
          randomBytes: makeRandomBytes(),
        },
      ),
    ).rejects.toThrow(/not approved/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('enforces the plan scope gate', async () => {
    const {loopback} = makeLoopback({
      code: 'c',
      state: expectedState,
      client_id: 'oaiapp_1',
    });
    const noPlanScope = jest.fn(async () =>
      tokenResponse({scope: 'openid profile email'}),
    ) as any;
    await expect(
      connectChatGPTOssLoopback(
        {extAgentHostId: 'urn:uuid:host-1'},
        {
          openBrowser: jest.fn(async () => {}),
          loopback: loopback as any,
          fetchImpl: noPlanScope,
          randomBytes: makeRandomBytes(),
        },
      ),
    ).rejects.toThrow(/plan use was not granted/);

    const noScopeField = jest.fn(async () =>
      tokenResponse({scope: undefined}),
    ) as any;
    // scope: undefined is spread as an explicit key with undefined
    // value; the response builder keeps it undefined, so the gate
    // must still refuse (plan use unconfirmed).
    await expect(
      connectChatGPTOssLoopback(
        {extAgentHostId: 'urn:uuid:host-1'},
        {
          openBrowser: jest.fn(async () => {}),
          loopback: loopback as any,
          fetchImpl: noScopeField,
          randomBytes: makeRandomBytes(),
        },
      ),
    ).rejects.toThrow(/plan use was not granted/);
  });

  it('rejects when the ID token carries a different nonce', async () => {
    const {loopback} = makeLoopback({
      code: 'c',
      state: expectedState,
      client_id: 'oaiapp_1',
    });
    const fetchImpl = jest.fn(async () =>
      tokenResponse({
        id_token: encodeJwt({
          email: 'person@example.com',
          nonce: 'someone-elses-nonce',
        }),
      }),
    ) as any;
    await expect(
      connectChatGPTOssLoopback(
        {extAgentHostId: 'urn:uuid:host-1'},
        {
          openBrowser: jest.fn(async () => {}),
          loopback: loopback as any,
          fetchImpl,
          randomBytes: makeRandomBytes(),
        },
      ),
    ).rejects.toThrow(/did not match/);
  });

  it('accepts when the ID token nonce matches the sent nonce', async () => {
    const {loopback} = makeLoopback({
      code: 'c',
      state: expectedState,
      client_id: 'oaiapp_1',
    });
    const fetchImpl = jest.fn(async () =>
      tokenResponse({
        id_token: encodeJwt({
          email: 'person@example.com',
          nonce: expectedNonce,
        }),
      }),
    ) as any;
    const tokens = await connectChatGPTOssLoopback(
      {extAgentHostId: 'urn:uuid:host-1'},
      {
        openBrowser: jest.fn(async () => {}),
        loopback: loopback as any,
        fetchImpl,
        randomBytes: makeRandomBytes(),
      },
    );
    expect(tokens.accountLabel).toBe('person@example.com');
  });

  it('stops the listener when the browser fails to open', async () => {
    const {loopback} = makeLoopback({
      code: 'c',
      state: expectedState,
      client_id: 'oaiapp_1',
    });
    await expect(
      connectChatGPTOssLoopback(
        {extAgentHostId: 'urn:uuid:host-1'},
        {
          openBrowser: jest.fn(async () => {
            throw new Error('No browser available.');
          }),
          loopback: loopback as any,
          fetchImpl: jest.fn() as any,
          randomBytes: makeRandomBytes(),
        },
      ),
    ).rejects.toThrow(/No browser available/);
    expect(loopback.stopListener).toHaveBeenCalled();
    expect(loopback.waitForCallback).not.toHaveBeenCalled();
  });
});

describe('refreshChatGPTOssTokens', () => {
  it('posts exactly the refresh form (no redirect_uri/verifier/scope)', async () => {
    let capturedBody = '';
    const fetchImpl = jest.fn(async (_url: string, init: any) => {
      capturedBody = init.body;
      return tokenResponse({access_token: 'at-new', refresh_token: 'rt-new'});
    }) as any;
    const tokens = await refreshChatGPTOssTokens(
      {refreshToken: 'rt-old', issuedClientId: 'oaiapp_1'},
      fetchImpl,
    );
    const fields = new URLSearchParams(capturedBody);
    expect(fields.get('grant_type')).toBe('refresh_token');
    expect(fields.get('client_id')).toBe('oaiapp_1');
    expect(fields.get('refresh_token')).toBe('rt-old');
    expect(fields.get('resource')).toBe('https://api.openai.com/v1');
    expect(fields.has('redirect_uri')).toBe(false);
    expect(fields.has('code_verifier')).toBe(false);
    expect(fields.has('scope')).toBe(false);
    expect(tokens.accessToken).toBe('at-new');
    expect(tokens.viaOssLoopback).toBe(true);
    expect(tokens.issuedClientId).toBe('oaiapp_1');
  });

  it('throws plainly on a dead refresh token', async () => {
    const fetchImpl = jest.fn(async () => ({
      status: 400,
      json: async () => ({error: 'invalid_grant'}),
    })) as any;
    await expect(
      refreshChatGPTOssTokens(
        {refreshToken: 'rt-dead', issuedClientId: 'oaiapp_1'},
        fetchImpl,
      ),
    ).rejects.toThrow(/invalid_grant/);
  });

  it('refuses without an issued client_id', async () => {
    await expect(
      refreshChatGPTOssTokens(
        {refreshToken: 'rt-old', issuedClientId: ''},
        jest.fn() as any,
      ),
    ).rejects.toThrow(/set up again/);
  });
});
