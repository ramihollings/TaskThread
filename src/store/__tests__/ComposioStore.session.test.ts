import {runInAction} from 'mobx';
import * as Keychain from 'react-native-keychain';

import {composioStore} from '../ComposioStore';

/**
 * Tool Router session lifecycle: created once, then reused from the
 * store's cache; no key → no session. (Key save/clear and connection
 * refresh live in ComposioStore.test.ts.)
 */
const mockClient = {
  validateKey: jest.fn(async () => []),
  createToolRouterSession: jest.fn(async () => ({sessionId: 'sess-1'})),
  listConnectedAccounts: jest.fn(async () => []),
  createConnectLink: jest.fn(async () => 'https://auth.composio.dev/start'),
  deleteConnectedAccount: jest.fn(async () => undefined),
};

jest.mock('../../services/composio/client', () => {
  const actual = jest.requireActual('../../services/composio/client');
  return {
    ...actual,
    ComposioClient: jest.fn(() => mockClient),
  };
});

describe('ComposioStore.ensureSession', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockClient.createToolRouterSession.mockResolvedValue({
      sessionId: 'sess-1',
    });
    (Keychain.getGenericPassword as jest.Mock).mockResolvedValue({
      username: 'apiKey',
      password: 'ak-live',
    });
    await composioStore.clearApiKey();
    runInAction(() => {
      if (!composioStore.userId) {
        composioStore.userId = 'install-user-1';
      }
    });
    // clearApiKey resets the cached key; simulate a saved key again.
    await composioStore.setApiKey('ak-live');
    await composioStore.setChatToolsEnabled(true);
    runInAction(() => {
      composioStore.sessionId = null;
    });
    mockClient.createToolRouterSession.mockClear();
  });

  it('creates the session once and reuses the cached id', async () => {
    const first = await composioStore.ensureSession();
    const second = await composioStore.ensureSession();
    expect(first).toBe('sess-1');
    expect(second).toBe('sess-1');
    expect(mockClient.createToolRouterSession).toHaveBeenCalledTimes(1);
    expect(mockClient.createToolRouterSession).toHaveBeenCalledWith(
      composioStore.userId,
    );
  });

  it('returns null when no key is stored', async () => {
    await composioStore.clearApiKey();
    (Keychain.getGenericPassword as jest.Mock).mockResolvedValue(false);
    await expect(composioStore.ensureSession()).resolves.toBeNull();
    expect(mockClient.createToolRouterSession).not.toHaveBeenCalled();
  });
});
