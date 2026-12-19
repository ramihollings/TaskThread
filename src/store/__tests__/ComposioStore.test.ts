import {runInAction} from 'mobx';
import * as Keychain from 'react-native-keychain';

import {composioStore} from '../ComposioStore';
import {ComposioApiError} from '../../services/composio/client';

const mockClient = {
  validateKey: jest.fn(async () => [
    {connectedAccountId: 'ca-1', toolkitSlug: 'gmail', status: 'ACTIVE'},
  ]),
  createToolRouterSession: jest.fn(async () => ({sessionId: 'sess-1'})),
  listConnectedAccounts: jest.fn(async () => [
    {connectedAccountId: 'ca-1', toolkitSlug: 'gmail', status: 'ACTIVE'},
  ]),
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

describe('ComposioStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockClient.listConnectedAccounts.mockResolvedValue([
      {connectedAccountId: 'ca-1', toolkitSlug: 'gmail', status: 'ACTIVE'},
    ]);
    runInAction(() => {
      composioStore.hasApiKey = false;
      composioStore.chatToolsEnabled = false;
      composioStore.connections = [];
      composioStore.sessionId = null;
      composioStore.status = 'idle';
      composioStore.errorMessage = null;
      if (!composioStore.userId) {
        composioStore.userId = 'install-user-1';
      }
    });
  });

  it('keeps a stable per-install user id', () => {
    const id = composioStore.userId;
    expect(id).toBeTruthy();
    expect(composioStore.userId).toBe(id);
  });

  it('validates and stores the key in the Keychain, then loads connections', async () => {
    const userId = composioStore.userId;
    expect(userId).toBeTruthy();
    await composioStore.setApiKey('ak-live');
    expect(mockClient.validateKey).toHaveBeenCalledWith(userId);
    expect(mockClient.listConnectedAccounts).not.toHaveBeenCalled();
    expect(Keychain.setGenericPassword).toHaveBeenCalledWith(
      'apiKey',
      'ak-live',
      {service: 'taskthread-composio-api-key'},
    );
    expect(composioStore.hasApiKey).toBe(true);
    expect(composioStore.connections).toHaveLength(1);
    expect(composioStore.connectionFor('gmail')?.connectedAccountId).toBe(
      'ca-1',
    );
    expect(mockClient.createToolRouterSession).not.toHaveBeenCalled();
    expect(composioStore.chatToolsEnabled).toBe(false);
    await composioStore.setChatToolsEnabled(true);
    expect(composioStore.sessionId).toBe('sess-1');
    await composioStore.setChatToolsEnabled(false);
    expect(composioStore.sessionId).toBeNull();
  });

  it('does not store a key that fails validation', async () => {
    mockClient.validateKey.mockRejectedValueOnce(
      new ComposioApiError(401, 'Invalid API key'),
    );
    await expect(composioStore.setApiKey('ak-bad')).rejects.toThrow(
      'Invalid API key',
    );
    expect(Keychain.setGenericPassword).not.toHaveBeenCalled();
    expect(composioStore.hasApiKey).toBe(false);
  });

  it('clearApiKey wipes the Keychain entry and state', async () => {
    await composioStore.setApiKey('ak-live');
    await composioStore.clearApiKey();
    expect(Keychain.resetGenericPassword).toHaveBeenCalledWith({
      service: 'taskthread-composio-api-key',
    });
    expect(composioStore.hasApiKey).toBe(false);
    expect(composioStore.connections).toEqual([]);
  });

  it('connectApp returns the hosted-auth URL', async () => {
    await composioStore.setApiKey('ak-live');
    (Keychain.getGenericPassword as jest.Mock).mockResolvedValue({
      username: 'apiKey',
      password: 'ak-live',
    });
    const url = await composioStore.connectApp('gmail', 'Gmail');
    expect(url).toBe('https://auth.composio.dev/start');
  });

  it('drops an outstanding account refresh after local key removal', async () => {
    await composioStore.setApiKey('ak-test');
    let finish!: (value: any[]) => void;
    mockClient.listConnectedAccounts.mockImplementationOnce(
      () =>
        new Promise(done => {
          finish = done;
        }),
    );
    const pending = composioStore.refreshConnections();
    await new Promise(done => setTimeout(done, 0));
    await composioStore.clearApiKey();
    finish([
      {connectedAccountId: 'old', toolkitSlug: 'github', status: 'ACTIVE'},
    ]);
    await pending;
    expect(composioStore.connections).toEqual([]);
    expect(composioStore.status).toBe('idle');
    await expect(composioStore.getClient()).resolves.toBeNull();
  });

  it('records an error state when the refresh fails', async () => {
    await composioStore.setApiKey('ak-live');
    mockClient.listConnectedAccounts.mockRejectedValueOnce(
      new Error('network down'),
    );
    await composioStore.refreshConnections();
    expect(composioStore.status).toBe('error');
    expect(composioStore.errorMessage).toContain('network down');
  });

  it('runs ensureSession and listConnectedAccounts concurrently in refreshConnections', async () => {
    await composioStore.setApiKey('ak-live');
    runInAction(() => {
      composioStore.sessionId = null;
    });

    let resolveSession!: (val: {sessionId: string}) => void;
    let resolveAccounts!: (val: any[]) => void;
    let sessionStarted = false;
    let accountsStarted = false;

    mockClient.createToolRouterSession.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          sessionStarted = true;
          resolveSession = resolve;
        }),
    );
    mockClient.listConnectedAccounts.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          accountsStarted = true;
          resolveAccounts = resolve;
        }),
    );

    const pending = composioStore.setChatToolsEnabled(true);
    await new Promise(r => setTimeout(r, 0));

    // Both calls must be in-flight simultaneously before either resolves.
    expect(sessionStarted).toBe(true);
    expect(accountsStarted).toBe(true);

    resolveSession({sessionId: 'sess-parallel'});
    resolveAccounts([
      {connectedAccountId: 'ca-9', toolkitSlug: 'github', status: 'ACTIVE'},
    ]);
    await pending;

    expect(composioStore.sessionId).toBe('sess-parallel');
    expect(composioStore.connections).toHaveLength(1);
    expect(composioStore.status).toBe('ready');
  });
});
