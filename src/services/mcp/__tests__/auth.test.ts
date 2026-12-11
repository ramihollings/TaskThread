/**
 * MCP auth: credential headers + OAuth discovery (pure functions).
 */
import {
  assertSafeOAuthUrl,
  headersForAuth,
  parseWwwAuthenticate,
  protectedResourceMetadataUrl,
  authorizationServerMetadataUrl,
  discoverOAuthMetadata,
} from '../auth';
import {ContentNetworkBlockedError} from '../../privacy/contentPolicy';

describe('headersForAuth', () => {
  it('sends a Bearer header for bearer auth', () => {
    expect(headersForAuth('bearer', 'tok-1')).toEqual({
      Authorization: 'Bearer tok-1',
    });
  });

  it('sends a Bearer header for OAuth tokens too', () => {
    expect(headersForAuth('oauth', 'tok-2')).toEqual({
      Authorization: 'Bearer tok-2',
    });
  });

  it('sends an API key under the configured header name', () => {
    expect(headersForAuth('api-key', 'key-1', 'X-Custom-Key')).toEqual({
      'X-Custom-Key': 'key-1',
    });
    expect(headersForAuth('api-key', 'key-1')).toEqual({
      'X-Api-Key': 'key-1',
    });
  });

  it('sends nothing without a secret, whatever the kind', () => {
    expect(headersForAuth('bearer', null)).toEqual({});
    expect(headersForAuth('api-key', null)).toEqual({});
    expect(headersForAuth('none', 'unused')).toEqual({});
  });
});

describe('parseWwwAuthenticate', () => {
  it('extracts the resource_metadata URL', () => {
    const parsed = parseWwwAuthenticate(
      'Bearer realm="mcp", resource_metadata="https://mcp.notion.com/.well-known/oauth-protected-resource/mcp"',
    );
    expect(parsed.resourceMetadataUrl).toBe(
      'https://mcp.notion.com/.well-known/oauth-protected-resource/mcp',
    );
    expect(parsed.realm).toBe('mcp');
  });

  it('returns nulls for a missing header', () => {
    expect(parseWwwAuthenticate(null)).toEqual({
      resourceMetadataUrl: null,
      realm: null,
    });
  });
});

describe('discovery URLs', () => {
  it('builds the protected-resource metadata URL from the server URL', () => {
    expect(protectedResourceMetadataUrl('https://mcp.notion.com/mcp')).toBe(
      'https://mcp.notion.com/.well-known/oauth-protected-resource/mcp',
    );
  });

  it('builds the authorization-server metadata URL from an issuer', () => {
    expect(authorizationServerMetadataUrl('https://auth.notion.com')).toBe(
      'https://auth.notion.com/.well-known/oauth-authorization-server',
    );
  });
});

describe('discoverOAuthMetadata', () => {
  const jsonFetch = (routes: Record<string, any>) => async (url: string) => {
    const payload = routes[url];
    if (!payload) {
      return {ok: false, status: 404, json: async () => ({})};
    }
    return {ok: true, status: 200, json: async () => payload};
  };

  it('discovers endpoints via the WWW-Authenticate resource_metadata URL', async () => {
    const fetchJson = jsonFetch({
      'https://mcp.example.com/.well-known/oauth-protected-resource/mcp': {
        authorization_servers: ['https://auth.example.com'],
      },
      'https://auth.example.com/.well-known/oauth-authorization-server': {
        authorization_endpoint: 'https://auth.example.com/authorize',
        token_endpoint: 'https://auth.example.com/token',
        registration_endpoint: 'https://auth.example.com/register',
      },
    });
    const meta = await discoverOAuthMetadata(
      fetchJson,
      'https://mcp.example.com/mcp',
      'Bearer resource_metadata="https://mcp.example.com/.well-known/oauth-protected-resource/mcp"',
    );
    expect(meta.authorizationEndpoint).toBe(
      'https://auth.example.com/authorize',
    );
    expect(meta.tokenEndpoint).toBe('https://auth.example.com/token');
    expect(meta.registrationEndpoint).toBe('https://auth.example.com/register');
  });

  it('falls back to the derived metadata URL without a WWW-Authenticate header', async () => {
    const fetchJson = jsonFetch({
      'https://mcp.example.com/.well-known/oauth-protected-resource/mcp': {
        authorization_servers: ['https://auth.example.com'],
      },
      'https://auth.example.com/.well-known/oauth-authorization-server': {
        authorization_endpoint: 'https://auth.example.com/authorize',
        token_endpoint: 'https://auth.example.com/token',
      },
    });
    const meta = await discoverOAuthMetadata(
      fetchJson,
      'https://mcp.example.com/mcp',
      null,
    );
    expect(meta.registrationEndpoint).toBeUndefined();
  });

  it('throws a readable error when the server names no authorization server', async () => {
    const fetchJson = jsonFetch({
      'https://mcp.example.com/.well-known/oauth-protected-resource/mcp': {
        authorization_servers: [],
      },
    });
    await expect(
      discoverOAuthMetadata(fetchJson, 'https://mcp.example.com/mcp', null),
    ).rejects.toThrow(/did not say which sign-in server/);
  });

  it('rejects loopback resource_metadata URL before any fetch', async () => {
    const fetchSpy = jest.fn();
    await expect(
      discoverOAuthMetadata(
        fetchSpy,
        'https://mcp.example.invalid/mcp',
        'Bearer resource_metadata="http://127.0.0.1:4321/prm"',
      ),
    ).rejects.toThrow(/https:/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects cross-origin resource_metadata URLs before any fetch', async () => {
    const fetchSpy = jest.fn();
    await expect(
      discoverOAuthMetadata(
        fetchSpy,
        'https://mcp.example.com/mcp',
        'Bearer resource_metadata="https://evil.example.com/.well-known/oauth-protected-resource/mcp"',
      ),
    ).rejects.toThrow(/does not match the server origin/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects unsafe authorization_servers issuer before fetching AS metadata', async () => {
    const fetchSpy = jest.fn(async (url: string) => {
      if (
        url ===
        'https://mcp.example.com/.well-known/oauth-protected-resource/mcp'
      ) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            authorization_servers: ['https://169.254.169.254'],
          }),
        };
      }
      throw new Error(`unexpected fetch: ${url}`);
    });
    await expect(
      discoverOAuthMetadata(fetchSpy, 'https://mcp.example.com/mcp', null),
    ).rejects.toThrow(/public address/);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('rejects unsafe endpoints returned by authorization-server metadata', async () => {
    const cases = [
      {
        // eslint-disable-next-line no-script-url
        authorization_endpoint: 'javascript:alert(1)',
        token_endpoint: 'https://auth.example.com/token',
      },
      {
        authorization_endpoint: 'https://auth.example.com/authorize',
        token_endpoint: 'http://auth.example.com/token',
      },
      {
        authorization_endpoint: 'https://auth.example.com/authorize',
        token_endpoint: 'https://auth.example.com/token',
        registration_endpoint: 'https://10.0.0.1/register',
      },
    ];
    for (const asMeta of cases) {
      const fetchJson = jsonFetch({
        'https://mcp.example.com/.well-known/oauth-protected-resource/mcp': {
          authorization_servers: ['https://auth.example.com'],
        },
        'https://auth.example.com/.well-known/oauth-authorization-server':
          asMeta,
      });
      await expect(
        discoverOAuthMetadata(fetchJson, 'https://mcp.example.com/mcp', null),
      ).rejects.toThrow(/OAuth endpoint URL/);
    }
  });

  it('preserves ContentNetworkBlockedError thrown by fetchJson', async () => {
    const blockedFetch = jest.fn(async () => {
      throw new ContentNetworkBlockedError('MCP sign-in');
    });
    await expect(
      discoverOAuthMetadata(blockedFetch, 'https://mcp.example.com/mcp', null),
    ).rejects.toThrow(ContentNetworkBlockedError);
  });
});

describe('assertSafeOAuthUrl', () => {
  it.each([
    'https://auth.example.com/authorize',
    'https://mcp.notion.com/.well-known/oauth-protected-resource/mcp',
    'https://93.184.216.34/oauth/token',
    'https://[2606:2800:220:1:248:1893:25c8:1946]/oauth/token',
  ])('accepts valid public https URL: %s', url => {
    expect(() => assertSafeOAuthUrl(url)).not.toThrow();
  });

  it.each([
    'not a url',
    'http://auth.example.com/authorize',
    'file:///etc/passwd',
    // eslint-disable-next-line no-script-url
    'javascript:alert(1)',
    'https://user:pass@auth.example.com/authorize',
    'https://user@auth.example.com/authorize',
    'https://localhost/authorize',
    'https://localhost./authorize',
    'https://sub.localhost/authorize',
    'https://printer.local/authorize',
    'https://printer.local./authorize',
    'https://127.0.0.1/authorize',
    'https://127.0.0.2:8443/authorize',
    'https://0.0.0.0/authorize',
    'https://169.254.169.254/latest/meta-data/',
    'https://10.0.0.1/authorize',
    'https://172.16.0.1/authorize',
    'https://172.31.255.254/authorize',
    'https://192.168.1.1/authorize',
    'https://100.64.0.1/authorize',
    'https://[::1]/authorize',
    'https://[::]/authorize',
    'https://[fc00::1]/authorize',
    'https://[fd12:3456::1]/authorize',
    'https://[fe80::1]/authorize',
    'https://[::ffff:127.0.0.1]/authorize',
    'https://[::ffff:10.0.0.1]/authorize',
    'https://[::ffff:169.254.169.254]/authorize',
    'https://[::ffff:192.168.1.1]/authorize',
    'https://[::ffff:7f00:1]/authorize',
  ])('rejects unsafe OAuth URL: %s', url => {
    expect(() => assertSafeOAuthUrl(url)).toThrow(/OAuth endpoint URL/);
  });
});
