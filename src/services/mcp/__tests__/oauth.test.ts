/**
 * MCP OAuth execution: dynamic registration + authorize/refresh,
 * with the system browser (react-native-app-auth) injected as a fake.
 */
import {
  authorizeMcpServer,
  registerOAuthClient,
  refreshMcpTokens,
  MCP_OAUTH_REDIRECT_URL,
} from '../oauth';

const metadata = {
  authorizationEndpoint: 'https://auth.example.com/authorize',
  tokenEndpoint: 'https://auth.example.com/token',
  registrationEndpoint: 'https://auth.example.com/register',
};

const fetchJson = (routes: Record<string, any>) =>
  jest.fn(async (url: string, init?: any) => {
    const payload = routes[url];
    if (!payload) {
      return {
        ok: false,
        status: 404,
        json: async () => ({}),
        text: async () => '',
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () =>
        typeof payload === 'function' ? payload(init) : payload,
      text: async () => '',
    };
  });

const appAuth = {
  authorize: jest.fn(async () => ({
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    accessTokenExpirationDate: new Date(Date.now() + 3600 * 1000).toISOString(),
  })),
  refresh: jest.fn(async () => ({
    accessToken: 'access-2',
    refreshToken: 'refresh-2',
    accessTokenExpirationDate: new Date(Date.now() + 3600 * 1000).toISOString(),
  })),
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('registerOAuthClient', () => {
  it('posts the Task Thread client registration and returns the issued id', async () => {
    const fetch = fetchJson({
      'https://auth.example.com/register': {client_id: 'issued-client-1'},
    });
    const clientId = await registerOAuthClient(
      fetch as any,
      'https://auth.example.com/register',
    );
    expect(clientId).toBe('issued-client-1');
    const init = fetch.mock.calls[0][1];
    const body = JSON.parse(init.body);
    expect(body.redirect_uris).toEqual([MCP_OAUTH_REDIRECT_URL]);
    expect(body.grant_types).toContain('authorization_code');
  });

  it('throws a readable error when the server refuses registration', async () => {
    const fetch = fetchJson({});
    await expect(
      registerOAuthClient(fetch as any, 'https://auth.example.com/register'),
    ).rejects.toThrow(/does not let Task Thread register itself/);
  });

  it.each([
    'http://127.0.0.1:4321/register',
    'file:///tmp/register',
    // eslint-disable-next-line no-script-url
    'javascript:alert(1)',
    'https://localhost/register',
    'https://localhost./register',
    'https://127.0.0.1/register',
    'https://169.254.169.254/register',
    'https://10.0.0.1/register',
    'https://[::1]/register',
    'https://[::ffff:127.0.0.1]/register',
  ])('rejects unsafe registration endpoint before fetch: %s', async url => {
    const fetch = fetchJson({});
    await expect(registerOAuthClient(fetch as any, url)).rejects.toThrow(
      /OAuth endpoint URL/,
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('authorizeMcpServer', () => {
  it('registers, then authorizes with PKCE and returns tokens + client id', async () => {
    const fetch = fetchJson({
      'https://auth.example.com/register': {client_id: 'issued-client-1'},
    });
    const {tokens, clientId} = await authorizeMcpServer({
      metadata,
      fetchJson: fetch as any,
      appAuth: appAuth as any,
    });
    expect(clientId).toBe('issued-client-1');
    expect(tokens.accessToken).toBe('access-1');
    expect(tokens.refreshToken).toBe('refresh-1');
    expect(tokens.expiresAt).toBeGreaterThan(Date.now());
    expect(appAuth.authorize).toHaveBeenCalledWith(
      expect.objectContaining({
        clientId: 'issued-client-1',
        redirectUrl: MCP_OAUTH_REDIRECT_URL,
        usePKCE: true,
      }),
    );
  });

  it('reuses a supplied client id instead of registering', async () => {
    const fetch = fetchJson({});
    const {clientId} = await authorizeMcpServer({
      metadata,
      clientId: 'pre-registered',
      fetchJson: fetch as any,
      appAuth: appAuth as any,
    });
    expect(clientId).toBe('pre-registered');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('throws a readable error when there is no registration endpoint and no client id', async () => {
    const fetch = fetchJson({});
    await expect(
      authorizeMcpServer({
        metadata: {
          authorizationEndpoint: metadata.authorizationEndpoint,
          tokenEndpoint: metadata.tokenEndpoint,
        },
        fetchJson: fetch as any,
        appAuth: appAuth as any,
      }),
    ).rejects.toThrow(/does not let Task Thread register itself/);
  });

  it('rejects non-https and loopback endpoints before registration or appAuth.authorize', async () => {
    const fetch = fetchJson({});
    await expect(
      authorizeMcpServer({
        metadata: {
          authorizationEndpoint: 'http://example.invalid/oauth/authorize',
          tokenEndpoint: 'http://example.invalid/oauth/token',
          registrationEndpoint: 'http://127.0.0.1:4321/register',
        },
        fetchJson: fetch as any,
        appAuth: appAuth as any,
      }),
    ).rejects.toThrow(/OAuth endpoint URL/);
    expect(fetch).not.toHaveBeenCalled();
    expect(appAuth.authorize).not.toHaveBeenCalled();
  });

  it('rejects unsafe metadata endpoints even when a client id is already supplied', async () => {
    const fetch = fetchJson({});
    await expect(
      authorizeMcpServer({
        metadata: {
          authorizationEndpoint: 'https://auth.example.com/authorize',
          tokenEndpoint: 'https://169.254.169.254/token',
        },
        clientId: 'pre-registered',
        fetchJson: fetch as any,
        appAuth: appAuth as any,
      }),
    ).rejects.toThrow(/public address/);
    expect(fetch).not.toHaveBeenCalled();
    expect(appAuth.authorize).not.toHaveBeenCalled();
  });
});

describe('refreshMcpTokens', () => {
  it('refreshes with the stored client id and returns the new tokens', async () => {
    const tokens = await refreshMcpTokens(
      metadata,
      'issued-client-1',
      'refresh-1',
      appAuth as any,
    );
    expect(tokens.accessToken).toBe('access-2');
    expect(appAuth.refresh).toHaveBeenCalledWith(
      expect.objectContaining({clientId: 'issued-client-1'}),
      {refreshToken: 'refresh-1'},
    );
  });

  it('rejects unsafe stored metadata before calling appAuth.refresh', async () => {
    await expect(
      refreshMcpTokens(
        {
          authorizationEndpoint: 'https://auth.example.com/authorize',
          tokenEndpoint: 'https://[::1]/token',
        },
        'issued-client-1',
        'refresh-1',
        appAuth as any,
      ),
    ).rejects.toThrow(/public address/);
    expect(appAuth.refresh).not.toHaveBeenCalled();
  });
});
