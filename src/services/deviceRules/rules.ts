import {Platform} from 'react-native';
import {refreshCatalog} from './catalog';
import type {CatalogStatus} from './catalog';
import type {DeviceRules} from './types';

// Catalog updates are opt-in. The bundled list works offline.
export async function fetchRules(
  platform: 'ios' | 'android' = Platform.OS as 'ios' | 'android',
  options: {force?: boolean; onStatus?: (status: CatalogStatus) => void} = {},
): Promise<DeviceRules | null> {
  const result = await refreshCatalog({platform, force: options.force});
  options.onStatus?.(result.status);
  return result.rules;
}
