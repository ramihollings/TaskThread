/**
 * ProviderAuthStore under the sideload-only OSS test posture:
 * commercial flag OFF, OSS loopback flag ON. The OSS flow module is
 * mocked (its own tests cover the protocol); app-auth is mocked so
 * the commercial refresh branch can be distinguished from the OSS
 * branch. Grok stays disabled throughout.
 */
import {runInAction} from 'mobx';
import * as Keychain from 'react-native-keychain';
import {refresh} from 'react-native-app-auth';

jest.mock('../../api/providerConnect/config', () => {
  (global as any).__PHONE_AGENT__ = true;
  const actual = jest.requireActual('../../api/providerConnect/config');
  return {
    ...actual,
    chatgptPlanEnabled: false,
    chatgptOssLoopbackEnabled: true,
    grokPlanEnabled: false,
  };
});

jest.mock('react-native-app-auth', () => ({
  authorize: jest.fn(),
  refresh: jest.fn(),
}));

jest.mock('../../api/providerConnect/ossLoopback', () => ({
  connectChatGPTOssLoopback: jest.fn(),
  refreshChatGPTOssTokens: jest.fn(),
}));

import {providerAuthStore} from '../ProviderAuthStore';
import {
  connectChatGPTOssLoopback,
  refreshChatGPTOssTokens,
} from '../../api/providerConnect/ossLoopback';

const mockedOssConnect = connectChatGPTOssLoopback as jest.Mock;
const mockedOssRefresh = refreshChatGPTOssTokens as jest.Mock;
const mockedAppAuthRefresh = refresh as jest.Mock;
const mockedSet = Keychain.setGenericPassword as jest.Mock;
const mockedGet = Keychain.getGenericPassword as jest.Mock;
const mockedReset = Keychain.resetGenericPassword as jest.Mock;

const keychainMemory = new Map<string, string>();
const futureIso = (msFromNow: number) =>
  new Date(Date.now() + msFromNow).toISOString();

function seedStoredBundle(bundle: Record<string, any>) {
  keychainMemory.set(
    'taskthread-provider-auth-chatgpt',
    JSON.stringify(bundle),
  );
}

describe('ProviderAuthStore (OSS loopback posture)', () => {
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

  it('enables ChatGPT via the OSS flag only; Grok stays disabled', () => {
    expect(providerAuthStore.isEnabled('chatgpt')).toBe(true);
    expect(providerAuthStore.isEnabled('grok')).toBe(false);
    expect(providerAuthStore.stateFor('chatgpt').status).toBe('disconnected');
    expect(providerAuthStore.stateFor('grok').status).toBe('unavailable');
  });

  it('connects via the OSS flow and persists the marker', async () => {
    mockedOssConnect.mockResolvedValue({
      accessToken: 'at-oss',
      refreshToken: 'rt-oss',
      expiresAt: Date.now() + 3600_000,
      issuedClientId: 'oaiapp_issued123',
      accountLabel: 'person@example.com',
      viaOssLoopback: true,
    });

    await providerAuthStore.connectChatGPT();

    expect(mockedOssConnect).toHaveBeenCalledTimes(1);
    const params = mockedOssConnect.mock.calls[0][0];
    expect(params.extAgentHostId).toMatch(/^urn:uuid:/);
    expect(providerAuthStore.chatgpt.status).toBe('connected');
    expect(providerAuthStore.chatgpt.viaOssLoopback).toBe(true);
    expect(providerAuthStore.chatgpt.issuedClientId).toBe('oaiapp_issued123');
    const stored = JSON.parse(
      keychainMemory.get('taskthread-provider-auth-chatgpt')!,
    );
    expect(stored.accessToken).toBe('at-oss');
    expect(stored.viaOssLoopback).toBe(true);
  });

  it('labels OSS connect failures as the sideload test', async () => {
    mockedOssConnect.mockRejectedValue(new Error('Sign-in timed out.'));

    await providerAuthStore.connectChatGPT();

    expect(providerAuthStore.chatgpt.status).toBe('error');
    expect(providerAuthStore.chatgpt.error).toMatch(/Sideload-only test/);
  });

  it('refreshes an OSS bundle through the OSS refresh form, preserving the marker', async () => {
    // Simulated restart: re-hydrated state carries the marker and
    // issued id; the Keychain bundle carries the marker too.
    seedStoredBundle({
      accessToken: 'at-old',
      refreshToken: 'rt-old',
      expiresAt: Date.now() - 1000,
      viaOssLoopback: true,
    });
    runInAction(() => {
      providerAuthStore.chatgpt = {
        status: 'connected',
        issuedClientId: 'oaiapp_issued123',
        viaOssLoopback: true,
      };
      providerAuthStore.chatgptHostId = 'urn:uuid:host-1';
    });
    mockedOssRefresh.mockResolvedValue({
      accessToken: 'at-new',
      refreshToken: 'rt-new',
      expiresAt: Date.now() + 3600_000,
      issuedClientId: 'oaiapp_issued123',
      viaOssLoopback: true,
    });

    await expect(
      providerAuthStore.getValidAccessToken('chatgpt'),
    ).resolves.toBe('at-new');

    expect(mockedOssRefresh).toHaveBeenCalledWith({
      refreshToken: 'rt-old',
      issuedClientId: 'oaiapp_issued123',
    });
    expect(mockedAppAuthRefresh).not.toHaveBeenCalled();
    const stored = JSON.parse(
      keychainMemory.get('taskthread-provider-auth-chatgpt')!,
    );
    expect(stored.viaOssLoopback).toBe(true);
    expect(stored.refreshToken).toBe('rt-new');
    expect(providerAuthStore.chatgpt.viaOssLoopback).toBe(true);
    expect(providerAuthStore.chatgpt.status).toBe('connected');
  });

  it('refreshes a marker-less (commercial) bundle through app-auth, not the OSS form', async () => {
    seedStoredBundle({
      accessToken: 'at-old',
      refreshToken: 'rt-old',
      expiresAt: Date.now() - 1000,
    });
    runInAction(() => {
      providerAuthStore.chatgpt = {
        status: 'connected',
        issuedClientId: 'oaiapp_issued123',
      };
      providerAuthStore.chatgptHostId = 'urn:uuid:host-1';
    });
    mockedAppAuthRefresh.mockResolvedValue({
      accessToken: 'at-commercial',
      accessTokenExpirationDate: futureIso(3600_000),
      refreshToken: 'rt-commercial',
    });

    await expect(
      providerAuthStore.getValidAccessToken('chatgpt'),
    ).resolves.toBe('at-commercial');

    expect(mockedOssRefresh).not.toHaveBeenCalled();
    expect(mockedAppAuthRefresh).toHaveBeenCalledTimes(1);
    const stored = JSON.parse(
      keychainMemory.get('taskthread-provider-auth-chatgpt')!,
    );
    expect(stored.viaOssLoopback).toBeFalsy();
    expect(providerAuthStore.chatgpt.viaOssLoopback).toBeFalsy();
  });
});
