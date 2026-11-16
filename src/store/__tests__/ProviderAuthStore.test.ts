import {runInAction} from 'mobx';
import * as Keychain from 'react-native-keychain';
import {authorize, refresh} from 'react-native-app-auth';

// Enable both plan flags for these tests: the flag-off behaviour is a
// one-line config read covered by the defaults in config.ts, while the
// flow behaviour below is what needs exercising.
jest.mock('../../api/providerConnect/config', () => {
  const actual = jest.requireActual('../../api/providerConnect/config');
  return {
    ...actual,
    chatgptPlanEnabled: true,
    grokPlanEnabled: true,
    // The real client_id value is unpublished (see config.ts); tests
    // stand in a placeholder so the device-code flow can run.
    GROK_OAUTH: {...actual.GROK_OAUTH, clientId: 'test-public-client'},
  };
});

jest.mock('react-native-app-auth', () => ({
  authorize: jest.fn(),
  refresh: jest.fn(),
}));

import {providerAuthStore} from '../ProviderAuthStore';

const mockedAuthorize = authorize as jest.Mock;
const mockedRefresh = refresh as jest.Mock;
const mockedSet = Keychain.setGenericPassword as jest.Mock;
const mockedGet = Keychain.getGenericPassword as jest.Mock;
const mockedReset = Keychain.resetGenericPassword as jest.Mock;

/** In-memory Keychain keyed by service, like the real thing. */
const keychainMemory = new Map<string, string>();

function fakeIdToken(email: string): string {
  const encode = (obj: object) =>
    Buffer.from(JSON.stringify(obj))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/[=]+$/, '');
  return `${encode({alg: 'none'})}.${encode({email, sub: 'user-1'})}.sig`;
}

const futureIso = (msFromNow: number) =>
  new Date(Date.now() + msFromNow).toISOString();

function seedStoredBundle(expiresAt: number, refreshToken = 'rt-old') {
  keychainMemory.set(
    'taskthread-provider-auth-chatgpt',
    JSON.stringify({
      accessToken: 'at-old',
      refreshToken,
      expiresAt,
    }),
  );
}

describe('ProviderAuthStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    keychainMemory.clear();
    mockedSet.mockImplementation(
      async (_username: string, password: string, options: any) => {
        keychainMemory.set(options.service, password);
        return true;
      },
    );
    mockedGet.mockImplementation(async (options: any) => {
      const password = keychainMemory.get(options.service);
      return password ? {username: 'chatgpt', password} : false;
    });
    mockedReset.mockImplementation(async (options: any) => {
      keychainMemory.delete(options.service);
      return true;
    });
    runInAction(() => {
      providerAuthStore.chatgpt = {status: 'disconnected'};
      providerAuthStore.grok = {status: 'disconnected'};
      providerAuthStore.chatgptHostId = undefined;
    });
    global.fetch = jest.fn() as any;
  });

  describe('connectChatGPT', () => {
    it('stores tokens in the Keychain and marks the account connected', async () => {
      mockedAuthorize.mockResolvedValue({
        accessToken: 'at-1',
        accessTokenExpirationDate: futureIso(3600_000),
        idToken: fakeIdToken('person@example.com'),
        refreshToken: 'rt-1',
        tokenType: 'Bearer',
        scopes: [
          'openid',
          'profile',
          'email',
          'offline_access',
          'resource.invoke',
          'chatgpt.tokens.use.direct',
        ],
        authorizationCode: 'code',
        tokenAdditionalParameters: {client_id: 'oaiapp_issued123'},
      });

      await providerAuthStore.connectChatGPT();

      expect(providerAuthStore.chatgpt.status).toBe('connected');
      expect(providerAuthStore.chatgpt.accountLabel).toBe('person@example.com');
      expect(providerAuthStore.chatgpt.issuedClientId).toBe('oaiapp_issued123');
      // Dynamic registration parameters went to the authorize call.
      const config = mockedAuthorize.mock.calls[0][0];
      expect(config.clientId).toBe('dynamic_agent_client');
      expect(config.additionalParameters.agent_name_hint).toBe('Task Thread');
      expect(config.additionalParameters.ext_agent_host_id).toMatch(
        /^urn:uuid:/,
      );
      expect(config.additionalParameters.resource).toBe(
        'https://api.openai.com/v1',
      );
      // Secrets landed in the Keychain under the provider service.
      const stored = keychainMemory.get('taskthread-provider-auth-chatgpt');
      expect(stored).toBeTruthy();
      expect(JSON.parse(stored!).accessToken).toBe('at-1');
      expect(JSON.parse(stored!).refreshToken).toBe('rt-1');
    });

    it('fails cleanly when plan scope was not granted', async () => {
      mockedAuthorize.mockResolvedValue({
        accessToken: 'at-1',
        accessTokenExpirationDate: futureIso(3600_000),
        idToken: fakeIdToken('person@example.com'),
        refreshToken: 'rt-1',
        tokenType: 'Bearer',
        scopes: ['openid', 'profile', 'email'],
        authorizationCode: 'code',
      });

      await providerAuthStore.connectChatGPT();

      expect(providerAuthStore.chatgpt.status).toBe('error');
      expect(providerAuthStore.chatgpt.error).toMatch(
        /plan use was not granted/,
      );
      expect(keychainMemory.has('taskthread-provider-auth-chatgpt')).toBe(
        false,
      );
    });
  });

  describe('getValidAccessToken', () => {
    it('returns the stored token without refreshing when still valid', async () => {
      seedStoredBundle(Date.now() + 3600_000);
      await expect(
        providerAuthStore.getValidAccessToken('chatgpt'),
      ).resolves.toBe('at-old');
      expect(mockedRefresh).not.toHaveBeenCalled();
    });

    it('refreshes an expired token and stores the rotated bundle', async () => {
      seedStoredBundle(Date.now() - 1000);
      runInAction(() => {
        providerAuthStore.chatgpt = {
          status: 'connected',
          issuedClientId: 'oaiapp_issued123',
        };
        providerAuthStore.chatgptHostId = 'urn:uuid:host-1';
      });
      mockedRefresh.mockResolvedValue({
        accessToken: 'at-new',
        accessTokenExpirationDate: futureIso(3600_000),
        idToken: fakeIdToken('person@example.com'),
        refreshToken: 'rt-new',
      });

      await expect(
        providerAuthStore.getValidAccessToken('chatgpt'),
      ).resolves.toBe('at-new');
      const stored = JSON.parse(
        keychainMemory.get('taskthread-provider-auth-chatgpt')!,
      );
      expect(stored.accessToken).toBe('at-new');
      expect(stored.refreshToken).toBe('rt-new');
      expect(providerAuthStore.chatgpt.status).toBe('connected');
    });

    it('marks the connection errored and clears tokens when refresh fails', async () => {
      seedStoredBundle(Date.now() - 1000);
      mockedRefresh.mockRejectedValue(new Error('invalid_grant'));

      await expect(
        providerAuthStore.getValidAccessToken('chatgpt'),
      ).resolves.toBeUndefined();
      expect(providerAuthStore.chatgpt.status).toBe('error');
      expect(mockedReset).toHaveBeenCalledWith({
        service: 'taskthread-provider-auth-chatgpt',
      });
      expect(keychainMemory.has('taskthread-provider-auth-chatgpt')).toBe(
        false,
      );
    });
  });

  describe('connectGrok (device code)', () => {
    it('polls after the device code and stores the tokens', async () => {
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({
          status: 200,
          json: async () => ({
            device_code: 'device-1',
            user_code: 'ABCD-EFGH',
            verification_uri_complete:
              'https://accounts.x.ai/activate?user_code=ABCD-EFGH',
            expires_in: 600,
            interval: 0,
          }),
        })
        .mockResolvedValueOnce({
          status: 200,
          json: async () => ({
            access_token: 'grok-at',
            refresh_token: 'grok-rt',
            expires_in: 3600,
            id_token: fakeIdToken('grokfan@example.com'),
          }),
        });

      await providerAuthStore.connectGrok();

      expect(providerAuthStore.grok.status).toBe('connected');
      expect(providerAuthStore.grok.accountLabel).toBe('grokfan@example.com');
      const stored = JSON.parse(
        keychainMemory.get('taskthread-provider-auth-grok')!,
      );
      expect(stored.accessToken).toBe('grok-at');
    });
  });

  describe('disconnect', () => {
    it('clears the Keychain entry and resets state', async () => {
      seedStoredBundle(Date.now() + 3600_000);
      runInAction(() => {
        providerAuthStore.chatgpt = {
          status: 'connected',
          accountLabel: 'person@example.com',
        };
      });

      await providerAuthStore.disconnect('chatgpt');

      expect(providerAuthStore.chatgpt.status).toBe('disconnected');
      expect(providerAuthStore.chatgpt.accountLabel).toBeUndefined();
      expect(keychainMemory.has('taskthread-provider-auth-chatgpt')).toBe(
        false,
      );
    });
  });
});
