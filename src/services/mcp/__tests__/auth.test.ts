/**
 * MCP auth: credential headers + OAuth discovery (pure functions).
 */
import {
  headersForAuth,
  parseWwwAuthenticate,
  protectedResourceMetadataUrl,
  authorizationServerMetadataUrl,
  discoverOAuthMetadata,
} from '../auth';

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
});
