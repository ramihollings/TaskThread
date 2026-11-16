import {Platform} from 'react-native';
import {refreshCatalog} from './catalog';
import type {CatalogStatus} from './catalog';
import type {DeviceRules} from './types';

// A missing feed is deliberate: this private repository cannot serve a public
// update URL to installed apps. Bundled recommendations work without a network.
export async function fetchRules(
  platform: 'ios' | 'android' = Platform.OS as 'ios' | 'android',
  options: {force?: boolean; onStatus?: (status: CatalogStatus) => void} = {},
): Promise<DeviceRules | null> {
  const result = await refreshCatalog({platform, force: options.force});
  options.onStatus?.(result.status);
  return result.rules;
}
