import {runInAction} from 'mobx';
import * as Keychain from 'react-native-keychain';

import {serverStore} from '../../../store/ServerStore';
import {getApiKeyPreset} from '../presets';
import {
  connectApiKeyProvider,
  disconnectApiKeyProvider,
  findProviderServer,
} from '../connect';

function modelsResponse(modelIds: string[]) {
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    headers: {forEach: (_cb: (v: string, k: string) => void) => {}},
    json: async () => ({
      data: modelIds.map(id => ({id, object: 'model', owned_by: 'test'})),
    }),
  };
}

describe('guided API-key connect', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    runInAction(() => {
      serverStore.servers = [];
      serverStore.serverModels.clear();
      serverStore.userSelectedModels = [];
      serverStore.error = null;
    });
  });

  it('removes a new provider if secure storage fails', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(modelsResponse(['grok-4'])) as any;
    (Keychain.setGenericPassword as jest.Mock).mockRejectedValueOnce(
      new Error('locked'),
    );
    const preset = getApiKeyPreset('xai')!;
    const result = await connectApiKeyProvider(preset, 'test');
    expect(result.ok).toBe(false);
    expect(findProviderServer(preset)).toBeUndefined();
  });

  it('validates, creates the server, stores the key and discovers models', async () => {
    global.fetch = jest
      .fn()
      // 1) key validation against the provider's model list
      .mockResolvedValueOnce(modelsResponse(['gpt-a', 'gpt-b']))
      // 2) ServerStore model discovery (existing fetchModels path)
      .mockResolvedValueOnce(modelsResponse(['gpt-a', 'gpt-b'])) as any;

    const preset = getApiKeyPreset('openai')!;
    const result = await connectApiKeyProvider(preset, 'sk-live-key');

    expect(result.ok).toBe(true);
    expect(result.modelCount).toBe(2);
    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      'https://api.openai.com/v1/models',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: ['Bearer', 'sk-live-key'].join(' '),
        }),
      }),
    );
    const server = findProviderServer(preset);
    expect(server).toBeTruthy();
    expect(server!.url).toBe('https://api.openai.com');
    expect(server!.serverType).toBe('OpenAI');
    // Key stored via ServerStore's Keychain service for that server.
    expect(Keychain.setGenericPassword).toHaveBeenCalledWith(
      'apiKey',
      'sk-live-key',
      {service: `taskthread-server-${server!.id}`},
    );
    expect(serverStore.serverModels.get(server!.id)).toHaveLength(2);
  });

  it('relays the provider error on a 401 and creates nothing', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      headers: {forEach: (_cb: (v: string, k: string) => void) => {}},
      json: async () => ({
        error: {message: 'Incorrect API key provided.'},
      }),
    }) as any;

    const preset = getApiKeyPreset('openai')!;
    const result = await connectApiKeyProvider(preset, 'sk-bad');

    expect(result.ok).toBe(false);
    expect(result.error).toBe('Incorrect API key provided.');
    expect(serverStore.servers).toHaveLength(0);
    expect(Keychain.setGenericPassword).not.toHaveBeenCalled();
  });

  it('rejects an empty key without calling the provider', async () => {
    global.fetch = jest.fn() as any;
    const preset = getApiKeyPreset('xai')!;
    const result = await connectApiKeyProvider(preset, '   ');
    expect(result.ok).toBe(false);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(serverStore.servers).toHaveLength(0);
  });

  it('disconnect removes the server entry (and its key)', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(modelsResponse(['grok-1']))
      .mockResolvedValueOnce(modelsResponse(['grok-1'])) as any;
    const preset = getApiKeyPreset('xai')!;
    await connectApiKeyProvider(preset, 'xai-key');
    expect(findProviderServer(preset)).toBeTruthy();

    disconnectApiKeyProvider(preset);

    expect(findProviderServer(preset)).toBeUndefined();
    expect(serverStore.servers).toHaveLength(0);
    expect(Keychain.resetGenericPassword).toHaveBeenCalled();
  });

  it('validates Anthropic with its native headers', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(modelsResponse(['claude-1']))
      .mockResolvedValueOnce(modelsResponse(['claude-1'])) as any;
    const preset = getApiKeyPreset('anthropic')!;
    const result = await connectApiKeyProvider(preset, 'sk-ant-key');
    expect(result.ok).toBe(true);
    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      'https://api.anthropic.com/v1/models',
      expect.objectContaining({
        headers: expect.objectContaining({
          'x-api-key': 'sk-ant-key',
          'anthropic-version': '2023-06-01',
        }),
      }),
    );
    expect(findProviderServer(preset)!.url).toBe('https://api.anthropic.com');
  });
});
