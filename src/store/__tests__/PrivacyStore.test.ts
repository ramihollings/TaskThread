import {PrivacyStore, privacyStore, PRIVACY_STORAGE_KEY} from '../PrivacyStore';
import {
  applyContentPolicy,
  isContentNetworkAllowed,
} from '../../services/privacy/contentPolicy';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => {
    resolve = done;
  });
  return {promise, resolve};
};
const storage = () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
});

beforeAll(async () => {
  await privacyStore.load();
});

describe('PrivacyStore', () => {
  it('hydrates existing users to their current online behavior without writing a default', async () => {
    const disk = storage();
    const store = new PrivacyStore(disk);
    applyContentPolicy({hydrated: false, localOnly: true});
    expect(isContentNetworkAllowed()).toBe(false);
    await store.load();
    expect(store.localOnly).toBe(false);
    expect(isContentNetworkAllowed()).toBe(true);
    expect(disk.setItem).not.toHaveBeenCalled();
  });

  it('hydrates saved local-only preferences', async () => {
    const disk = storage();
    disk.getItem.mockResolvedValue(
      JSON.stringify({version: 1, localOnly: true}),
    );
    const store = new PrivacyStore(disk);
    await store.load();
    expect(store.localOnly).toBe(true);
    expect(isContentNetworkAllowed()).toBe(false);
  });

  it.each([
    '{bad',
    '{"version":1,"localOnly":"false"}',
    '{"version":99,"localOnly":false}',
  ])('fails closed on invalid persisted value %s', async raw => {
    const disk = storage();
    disk.getItem.mockResolvedValue(raw);
    const store = new PrivacyStore(disk);
    await expect(store.load()).rejects.toThrow();
    expect(store.hydrated).toBe(false);
    expect(isContentNetworkAllowed()).toBe(false);
    expect(disk.setItem).not.toHaveBeenCalled();
  });

  it('never overwrites an immediate local choice with a late saved online preference', async () => {
    const saved = deferred<string | null>();
    const disk = storage();
    disk.getItem.mockReturnValue(saved.promise);
    const store = new PrivacyStore(disk);
    const loading = store.load();
    const saving = store.setLocalOnly(true);
    expect(isContentNetworkAllowed()).toBe(false);
    saved.resolve(JSON.stringify({version: 1, localOnly: false}));
    await loading;
    await saving;
    expect(store.localOnly).toBe(true);
    expect(isContentNetworkAllowed()).toBe(false);
    expect(disk.setItem).toHaveBeenCalledWith(
      PRIVACY_STORAGE_KEY,
      JSON.stringify({version: 1, localOnly: true}),
    );
  });

  it('keeps a local choice closed when the first load begins inside the write queue', async () => {
    const disk = storage();
    const gate = deferred<void>();
    disk.setItem.mockReturnValue(gate.promise);
    const store = new PrivacyStore(disk);
    const writing = store.setLocalOnly(true);
    await new Promise<void>(done => setImmediate(done));
    expect(store.hydrated).toBe(true);
    expect(isContentNetworkAllowed()).toBe(false);
    gate.resolve();
    await writing;
  });

  it('does not unlock networking until an explicit off preference is saved', async () => {
    const disk = storage();
    disk.getItem.mockResolvedValue(
      JSON.stringify({version: 1, localOnly: true}),
    );
    const gate = deferred<void>();
    disk.setItem.mockReturnValue(gate.promise);
    const store = new PrivacyStore(disk);
    await store.load();
    const saving = store.setLocalOnly(false);
    await Promise.resolve();
    expect(isContentNetworkAllowed()).toBe(false);
    gate.resolve();
    await saving;
    expect(isContentNetworkAllowed()).toBe(true);
  });

  it('serializes rapid toggles and preserves the newest preference', async () => {
    const disk = storage();
    const store = new PrivacyStore(disk);
    await store.load();
    await Promise.all([
      store.setLocalOnly(true),
      store.setLocalOnly(false),
      store.setLocalOnly(true),
    ]);
    expect(
      disk.setItem.mock.calls.map(call => JSON.parse(call[1]).localOnly),
    ).toEqual([true, false, true]);
    expect(store.localOnly).toBe(true);
    expect(store.saving).toBe(false);
    expect(isContentNetworkAllowed()).toBe(false);
  });

  it('fails closed on disk errors and permits explicit repair without losing unrelated records', async () => {
    const disk = storage();
    disk.setItem.mockRejectedValueOnce(new Error('full disk'));
    const store = new PrivacyStore(disk);
    await store.load();
    await expect(store.setLocalOnly(true)).rejects.toThrow('full disk');
    expect(isContentNetworkAllowed()).toBe(false);
    expect(store.error).toContain('Retry');
    await store.setLocalOnly(true);
    expect(store.error).toBeNull();
    expect(
      disk.setItem.mock.calls.every(call => call[0] === PRIVACY_STORAGE_KEY),
    ).toBe(true);
  });
});

it('can retry after a storage adapter throws synchronously', async () => {
  const disk = storage();
  disk.getItem.mockImplementationOnce(() => {
    throw new Error('adapter unavailable');
  });
  const store = new PrivacyStore(disk);
  await expect(store.load()).rejects.toThrow('adapter unavailable');
  await store.load();
  expect(store.hydrated).toBe(true);
  expect(isContentNetworkAllowed()).toBe(true);
});
