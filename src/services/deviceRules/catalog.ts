import AsyncStorage from '@react-native-async-storage/async-storage';
import {Platform} from 'react-native';
import androidRaw from '../../store/bundledDeviceRules/rules.android.json';
import iosRaw from '../../store/bundledDeviceRules/rules.ios.json';
import {parseDeviceRules} from './parse';
import type {DeviceRules, Tier} from './types';

export const CATALOG_RUNTIME = 'llama.rn@0.13.0-rc.9';
export const CATALOG_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 512 * 1024;
const CONFIG_KEY = 'TaskThread.modelCatalog.feed.v1';
const TIERS: Tier[] = ['low', 'mid', 'high', 'flagship'];
export type CatalogPlatform = 'android' | 'ios';
export type CatalogStatus = {
  source: 'bundled' | 'cache' | 'network';
  version: string;
  checkedAt?: number;
  feedUrl: string;
  message: string;
};
type Cache = {url: string; raw: unknown; checkedAt: number; etag?: string};
export type CatalogResult = {rules: DeviceRules; status: CatalogStatus};
let operation: Promise<CatalogResult> | undefined;
let configQueue: Promise<void> = Promise.resolve();

export function validateFeedUrl(value: string): string {
  if (!value.trim()) {
    return '';
  }
  const url = new URL(value.trim());
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.hash ||
    value.length > 2048
  ) {
    throw new Error(
      'Use a public HTTPS catalog URL without credentials or a fragment.',
    );
  }
  return url.toString();
}

// Opt-in only. The app validates the platform, runtime, version and immutable file identities.
export function taskThreadCatalog(
  platform: CatalogPlatform = Platform.OS === 'ios' ? 'ios' : 'android',
) {
  return (
    'https://raw.githubusercontent.com/ramihollings/TaskThread/main/src/store/bundledDeviceRules/rules.' +
    platform +
    '.json'
  );
}

// Never send personal content, HF tokens or provider credentials to this URL.
export async function getCatalogFeed(): Promise<string> {
  const value = await AsyncStorage.getItem(CONFIG_KEY);
  return validateFeedUrl(value || '');
}

export function setCatalogFeed(value: string): Promise<void> {
  const url = validateFeedUrl(value);
  const pendingRefresh = operation;
  const next = configQueue
    .catch(() => {})
    .then(async () => {
      // Finish an old-source request before publishing the new preference.
      await pendingRefresh?.catch(() => {});
      await AsyncStorage.setItem(CONFIG_KEY, url);
    });
  configQueue = next;
  return next;
}

export function compareCatalogVersions(a: string, b: string): number {
  const parse = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}\.\d{1,6}$/.test(value)) {
      throw new Error('Catalog version must be YYYY-MM-DD.revision.');
    }
    return value.split(/[.-]/).map(Number);
  };
  const left = parse(a);
  const right = parse(b);
  for (let i = 0; i < left.length; i++) {
    if (left[i] !== right[i]) {
      return left[i] > right[i] ? 1 : -1;
    }
  }
  return 0;
}

export function validateCatalog(
  raw: unknown,
  platform: CatalogPlatform,
  remote = false,
): DeviceRules {
  const rules = parseDeviceRules(raw);
  if (
    rules.platform !== platform ||
    !['1.2.0-draft', '1.3.0'].includes(rules.schemaVersion)
  ) {
    throw new Error('This catalog targets another platform or schema.');
  }
  compareCatalogVersions(rules.rulesVersion, rules.rulesVersion);
  if (
    rules.classifier.ramBands.length === 0 ||
    rules.classifier.tierMatrix.length === 0 ||
    rules.classifier.ramBands.some(
      band => band.maxBytes !== null && band.maxBytes <= 0,
    )
  ) {
    throw new Error('Catalog device classifier is incomplete.');
  }
  if (remote && rules.runtime !== CATALOG_RUNTIME) {
    throw new Error(
      'This catalog needs a different app inference runtime. Update the app first.',
    );
  }
  if (remote) {
    const wire = raw as {tiers?: Record<string, {candidates?: unknown[]}>};
    if (
      TIERS.some(
        tier =>
          !Array.isArray(wire.tiers?.[tier]?.candidates) ||
          wire.tiers![tier].candidates!.length > 100 ||
          wire.tiers![tier].candidates!.length !==
            rules.tiers[tier].models.length,
      )
    ) {
      throw new Error(
        'Catalog contains an invalid or oversized candidate list.',
      );
    }
  }
  if (!TIERS.every(tier => rules.tiers[tier].models.length > 0)) {
    throw new Error(
      'Catalog must contain usable choices for every device tier.',
    );
  }
  if (
    remote &&
    TIERS.some(tier =>
      rules.tiers[tier].models.some(
        model =>
          !model.revision ||
          !model.sha256 ||
          (model.mmproj && (!model.mmproj.revision || !model.mmproj.sha256)) ||
          (model.draft && (!model.draft.revision || !model.draft.sha256)),
      ),
    )
  ) {
    throw new Error(
      'Catalog downloads must include immutable revisions and SHA-256 identities.',
    );
  }
  return rules;
}

export function getBundledCatalog(
  platform: CatalogPlatform = Platform.OS as CatalogPlatform,
): DeviceRules {
  return validateCatalog(platform === 'ios' ? iosRaw : androidRaw, platform);
}

export function refreshCatalog(
  options: {platform?: CatalogPlatform; force?: boolean} = {},
): Promise<CatalogResult> {
  if (operation) {
    return operation;
  }
  const next = configQueue
    .catch(() => {})
    .then(() => loadCatalog(options))
    .finally(() => {
      if (operation === next) {
        operation = undefined;
      }
    });
  operation = next;
  return next;
}

async function loadCatalog({
  platform = Platform.OS as CatalogPlatform,
  force = false,
}: {
  platform?: CatalogPlatform;
  force?: boolean;
}): Promise<CatalogResult> {
  const bundled = getBundledCatalog(platform);
  let result: CatalogResult = {
    rules: bundled,
    status: {
      source: 'bundled',
      version: bundled.rulesVersion,
      feedUrl: '',
      message: 'Using the included list. Catalog updates are off.',
    },
  };
  let url: string;
  try {
    url = await getCatalogFeed();
  } catch {
    return {
      ...result,
      status: {
        ...result.status,
        message:
          'Could not read catalog settings. Using the included recommendations.',
      },
    };
  }
  if (!url) {
    return result;
  }
  result.status.feedUrl = url;
  const key = `TaskThread.modelCatalog.cache.v1.${platform}`;
  let cached: Cache | undefined;
  try {
    const saved = await AsyncStorage.getItem(key);
    if (saved && saved.length <= MAX_BYTES) {
      const parsed: Cache = JSON.parse(saved);
      if (
        parsed.url === url &&
        Number.isFinite(parsed.checkedAt) &&
        parsed.checkedAt <= Date.now()
      ) {
        const rules = validateCatalog(parsed.raw, platform, true);
        if (
          compareCatalogVersions(rules.rulesVersion, bundled.rulesVersion) >= 0
        ) {
          cached = parsed;
          result = {
            rules,
            status: {
              source: 'cache',
              version: rules.rulesVersion,
              checkedAt: parsed.checkedAt,
              feedUrl: url,
              message: 'Last validated catalog saved on this device.',
            },
          };
        }
      }
    }
  } catch {
    // Corrupt/incompatible cached data never replaces the bundled floor.
  }
  if (cached && !force && Date.now() - cached.checkedAt < CATALOG_TTL_MS) {
    return result;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: cached?.etag ? {'If-None-Match': cached.etag} : {},
      credentials: 'omit',
    });
    if (response.url && new URL(response.url).protocol !== 'https:') {
      throw new Error('Catalog redirected to an insecure address.');
    }
    const checkedAt = Date.now();
    if (response.status === 304 && cached) {
      await AsyncStorage.setItem(key, JSON.stringify({...cached, checkedAt}));
      return {
        ...result,
        status: {
          ...result.status,
          checkedAt,
          message: 'Your recommendations are up to date.',
        },
      };
    }
    if (!response.ok) {
      throw new Error(`Catalog unavailable (${response.status}).`);
    }
    const length = Number(response.headers.get('content-length') || '0');
    if (length > MAX_BYTES) {
      throw new Error('Catalog is too large.');
    }
    const body = await response.text();
    if (body.length > MAX_BYTES) {
      throw new Error('Catalog is too large.');
    }
    const raw: unknown = JSON.parse(body);
    const rules = validateCatalog(raw, platform, true);
    const versionOrder = compareCatalogVersions(
      rules.rulesVersion,
      result.rules.rulesVersion,
    );
    if (
      versionOrder === 0 &&
      JSON.stringify(rules) !== JSON.stringify(result.rules)
    ) {
      throw new Error('Changed catalog requires a new version.');
    }
    if (versionOrder < 0) {
      throw new Error('Older catalog ignored.');
    }
    const entry: Cache = {
      url,
      raw,
      checkedAt,
      etag: response.headers.get('etag') || undefined,
    };
    await AsyncStorage.setItem(key, JSON.stringify(entry));
    return {
      rules,
      status: {
        source: 'network',
        version: rules.rulesVersion,
        checkedAt,
        feedUrl: url,
        message:
          versionOrder === 0
            ? 'Your recommendations are up to date.'
            : 'Updated recommendations. Your downloads are unchanged.',
      },
    };
  } catch (error) {
    return {
      ...result,
      status: {
        ...result.status,
        message: `${error instanceof Error ? error.message : 'Catalog refresh failed.'} Keeping the last usable recommendations.`,
      },
    };
  } finally {
    clearTimeout(timeout);
  }
}
