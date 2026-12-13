/**
 * Connect/disconnect bookkeeping for API-key providers on top of
 * ServerStore. A connected provider IS a ServerStore entry (preset
 * name + URL, key in the Keychain via ServerStore.setApiKey), so every
 * existing remote-model path — discovery, picker, engines — works
 * unchanged. Matching on (display name, preset URL) is how Settings
 * finds "the OpenAI entry" again for status + disconnect; the custom
 * entry matches on its name alone since its URL is the user's.
 */

import {serverStore} from '../../store/ServerStore';
import type {ServerConfig} from '../../utils/types';
import {
  ApiKeyProviderId,
  ApiKeyProviderPreset,
  validateProviderKey,
} from './presets';

export function findProviderServer(
  preset: ApiKeyProviderPreset,
): ServerConfig | undefined {
  return serverStore.servers.find(
    s =>
      (preset.id === 'xai' &&
        /^https:\/\/api\.x\.ai(?:\/v1)?\/?$/i.test(s.url)) ||
      (s.name === preset.name &&
        (preset.id === 'custom' || s.url === preset.serverUrl)),
  );
}

export function isProviderConnected(preset: ApiKeyProviderPreset): boolean {
  return findProviderServer(preset) !== undefined;
}

export interface ConnectProviderResult {
  ok: boolean;
  modelCount: number;
  error?: string;
  serverId?: string;
}

/**
 * Validate the key live, and only then create/update the server entry,
 * store the key, and run model discovery. A failed validation creates
 * nothing — the user fixes the key and retries.
 */
export async function connectApiKeyProvider(
  preset: ApiKeyProviderPreset,
  apiKey: string,
  customServerUrl?: string,
): Promise<ConnectProviderResult> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return {ok: false, modelCount: 0, error: 'Please paste a key first.'};
  }
  const validation = await validateProviderKey(
    preset,
    trimmedKey,
    customServerUrl,
  );
  if (!validation.ok) {
    return {ok: false, modelCount: 0, error: validation.error};
  }

  const serverUrl =
    preset.id === 'custom'
      ? (customServerUrl ?? '').replace(/\/+$/, '')
      : preset.serverUrl;

  const existing = findProviderServer(preset);
  let serverId: string;
  if (existing) {
    serverId = existing.id;
    serverStore.updateServer(serverId, {
      url: serverUrl,
      serverType: preset.serverType,
    });
  } else {
    serverId = serverStore.addServer({
      name: preset.name,
      url: serverUrl,
      serverType: preset.serverType,
    });
  }
  if (!(await serverStore.setApiKey(serverId, trimmedKey))) {
    if (!existing) serverStore.removeServer(serverId);
    return {
      ok: false,
      modelCount: 0,
      error: 'Could not save your key securely. Unlock the device and retry.',
    };
  }

  // Existing discovery path: fills serverModels, which the model
  // picker reads. Its model count is the freshest "models available".
  await serverStore.fetchModelsForServer(serverId);
  const discovered = serverStore.serverModels.get(serverId)?.length;
  return {
    ok: true,
    modelCount: discovered ?? validation.modelCount,
    serverId,
  };
}

/** Remove the provider's server entry; ServerStore clears its key. */
export function disconnectApiKeyProvider(preset: ApiKeyProviderPreset): void {
  const server = findProviderServer(preset);
  if (server) {
    serverStore.removeServer(server.id);
  }
}

export type {ApiKeyProviderId};
