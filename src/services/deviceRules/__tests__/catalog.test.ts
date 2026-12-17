jest.mock('@react-native-async-storage/async-storage', () => {
  const values = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => values.get(key) || null),
      setItem: jest.fn(async (key: string, value: string) => {
        values.set(key, value);
      }),
      clear: jest.fn(async () => {
        values.clear();
      }),
    },
  };
});
import AsyncStorage from '@react-native-async-storage/async-storage';
import iosRaw from '../../../store/bundledDeviceRules/rules.ios.json';
import androidRaw from '../../../store/bundledDeviceRules/rules.android.json';
import {
  CATALOG_TTL_MS,
  compareCatalogVersions,
  getCatalogFeed,
  taskThreadCatalog,
  refreshCatalog,
  setCatalogFeed,
  validateCatalog,
  validateFeedUrl,
} from '../catalog';

const url = 'https://catalog.example/rules.android.json';
const doc = () => ({
  ...JSON.parse(JSON.stringify(androidRaw)),
  rules_version: '2099-01-01.1',
});
const response = (raw: unknown, extra = {}) => ({
  ok: true,
  status: 200,
  url,
  headers: {get: (name: string) => (name === 'etag' ? 'v1' : null)},
  text: async () => JSON.stringify(raw),
  ...extra,
});
let fetchMock: jest.Mock;

beforeEach(async () => {
  await AsyncStorage.clear();
  fetchMock = jest.fn();
  global.fetch = fetchMock;
});
afterEach(() => jest.restoreAllMocks());

it('works offline with no configured feed and sends no request', async () => {
  const result = await refreshCatalog({platform: 'android'});
  expect(result.status.source).toBe('bundled');
  expect(result.rules.rulesVersion).toBe(androidRaw.rules_version);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('rejects credentials, HTTP and fragments while allowing an empty source', () => {
  for (const value of [
    'http://example.com/rules.json',
    'https://user:secret@example.com/rules',
    'https://example.com/rules#x',
  ]) {
    expect(() => validateFeedUrl(value)).toThrow();
  }
  expect(validateFeedUrl('')).toBe('');
});

it('validates pinned file identity, platform, runtime and candidate completeness', () => {
  const raw = doc();
  expect(
    validateCatalog(raw, 'android', true).tiers.low.models.length,
  ).toBeGreaterThan(0);
  expect(() => validateCatalog(raw, 'ios', true)).toThrow();
  expect(() =>
    validateCatalog({...raw, runtime: 'new-runtime'}, 'android', true),
  ).toThrow();
  delete raw.tiers.low.candidates[0].revision;
  expect(() => validateCatalog(raw, 'android', true)).toThrow('immutable');
});

it('rejects malformed candidates instead of silently publishing a partial remote catalog', () => {
  const raw = doc();
  raw.tiers.low.candidates[0].hf_filename = '%2e%2e%2fmodel.gguf';
  expect(() => validateCatalog(raw, 'android', true)).toThrow('invalid');
});

it('compares numeric revisions rather than lexical order', () => {
  expect(compareCatalogVersions('2026-11-16.10', '2026-11-16.2')).toBe(1);
  expect(() => compareCatalogVersions('new', '2026-11-16.2')).toThrow();
});

it('caches validated data, honors TTL and explicitly bypasses it on refresh', async () => {
  await setCatalogFeed(url);
  fetchMock.mockResolvedValue(response(doc()));
  expect((await refreshCatalog({platform: 'android'})).status.source).toBe(
    'network',
  );
  expect((await refreshCatalog({platform: 'android'})).status.source).toBe(
    'cache',
  );
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fetchMock.mockResolvedValue(response(null, {status: 304}));
  const result = await refreshCatalog({platform: 'android', force: true});
  expect(result.status.message).toContain('up to date');
  expect(fetchMock.mock.calls[1][1]).toMatchObject({
    headers: {'If-None-Match': 'v1'},
    credentials: 'omit',
  });
  expect(fetchMock.mock.calls[1][1].body).toBeUndefined();
});

it('refreshes expired cache and falls back to last validated data on failure', async () => {
  await setCatalogFeed(url);
  fetchMock.mockResolvedValue(response(doc()));
  await refreshCatalog({platform: 'android'});
  const now = Date.now();
  jest.spyOn(Date, 'now').mockReturnValue(now + CATALOG_TTL_MS + 1000);
  fetchMock.mockRejectedValue(new Error('offline'));
  const result = await refreshCatalog({platform: 'android'});
  expect(result.status.source).toBe('cache');
  expect(result.rules.rulesVersion).toBe('2099-01-01.1');
  expect(result.status.message).toContain('offline');
});

it('rejects downgrade, changed same-version metadata and oversized input', async () => {
  await setCatalogFeed(url);
  fetchMock.mockResolvedValue(response(doc()));
  await refreshCatalog({platform: 'android'});
  for (const raw of [
    {...doc(), rules_version: '2026-11-16.1'},
    {...doc(), classifier: {...androidRaw.classifier, soc_model_to_class: {}}},
  ]) {
    fetchMock.mockResolvedValue(response(raw));
    expect(
      (await refreshCatalog({platform: 'android', force: true})).status.source,
    ).toBe('cache');
  }
  fetchMock.mockResolvedValue(
    response(null, {text: async () => ' '.repeat(600000)}),
  );
  expect(
    (await refreshCatalog({platform: 'android', force: true})).status.message,
  ).toContain('too large');
});

it('keeps old cache when saving a refresh fails and scopes cache to source URL', async () => {
  await setCatalogFeed(url);
  fetchMock.mockResolvedValue(response(doc()));
  await refreshCatalog({platform: 'android'});
  fetchMock.mockResolvedValue(
    response({...doc(), rules_version: '2099-01-02.1'}),
  );
  (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(
    new Error('disk full'),
  );
  expect(
    (await refreshCatalog({platform: 'android', force: true})).rules
      .rulesVersion,
  ).toBe('2099-01-01.1');
  await setCatalogFeed('https://other.example/rules.json');
  fetchMock.mockRejectedValue(new Error('offline'));
  expect((await refreshCatalog({platform: 'android'})).status.source).toBe(
    'bundled',
  );
  await setCatalogFeed('');
  expect(await getCatalogFeed()).toBe('');
});

it('serializes a source change while a refresh is pending without deadlock', async () => {
  await setCatalogFeed(url);
  let finish!: (value: unknown) => void;
  fetchMock.mockImplementation(
    () =>
      new Promise(resolve => {
        finish = resolve;
      }),
  );
  const pending = refreshCatalog({platform: 'android'});
  for (let i = 0; i < 20 && !finish; i++) {
    await Promise.resolve();
  }
  const change = setCatalogFeed('');
  finish(response(doc()));
  await pending;
  await change;
  expect((await refreshCatalog({platform: 'android'})).status.source).toBe(
    'bundled',
  );
});

it('accepts each published Task Thread catalog with no need for a user-entered URL', async () => {
  for (const platform of ['android', 'ios'] as const) {
    const feed = taskThreadCatalog(platform);
    expect(feed).toBe(
      'https://raw.githubusercontent.com/ramihollings/TaskThread/main/src/store/bundledDeviceRules/rules.' +
        platform +
        '.json',
    );
    await setCatalogFeed(feed);
    fetchMock.mockResolvedValueOnce(
      response(platform === 'android' ? androidRaw : iosRaw, {url: feed}),
    );
    const {status} = await refreshCatalog({platform, force: true});
    expect(status.source).toBe('network');
    expect(status.message).toMatch(/up to date/);
    expect(fetchMock).toHaveBeenCalledWith(
      feed,
      expect.objectContaining({credentials: 'omit'}),
    );
  }
});
