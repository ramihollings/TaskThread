jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {getItem: jest.fn(), setItem: jest.fn()},
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, renderHook} from '@testing-library/react-native';

import {
  createThreadAvatarPreferences,
  hasCustomAvatarConfig,
  resolveThreadAvatarConfig,
  threadAvatarPreferences,
  useResolvedThreadAvatarConfig,
  useThreadAvatarConfig,
  type AvatarPreferenceStorage,
} from '../avatarPreferences';
import {
  DEFAULT_THREAD_AVATAR_CONFIG,
  THREAD_AVATAR_STORAGE_KEY,
} from '../threadKnot';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return {promise, resolve, reject};
};

const settle = async () => {
  for (let i = 0; i < 8; i++) {
    await Promise.resolve();
  }
};

const storage = (raw: string | null = null): AvatarPreferenceStorage => ({
  getItem: jest.fn(async () => raw),
  setItem: jest.fn(async () => {}),
});

describe('shared avatar preferences', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('hydrates once and publishes live edits to every subscriber', async () => {
    const disk = storage(JSON.stringify({density: 20, pattern: 'BRAIDED'}));
    const prefs = createThreadAvatarPreferences(disk);
    const received: number[][] = [[], []];
    const remove = received.map(values =>
      prefs.subscribe(() => values.push(prefs.getSnapshot().config.density)),
    );
    await Promise.all([prefs.hydrate(), prefs.hydrate()]);
    expect(disk.getItem).toHaveBeenCalledTimes(1);
    expect(prefs.getSnapshot().config).toMatchObject({
      density: 20,
      pattern: 'BRAIDED',
    });
    prefs.updateConfig({density: 8});
    expect(received[0].at(-1)).toBe(8);
    expect(received[1].at(-1)).toBe(8);
    remove.forEach(unsubscribe => unsubscribe());
    await prefs.flush();
  });

  it('merges edits made during hydration over untouched saved fields', async () => {
    const read = deferred<string | null>();
    const disk = storage();
    disk.getItem = jest.fn(() => read.promise);
    const prefs = createThreadAvatarPreferences(disk);
    const loading = prefs.hydrate();
    prefs.updateConfig({density: 6});
    jest.advanceTimersByTime(1000);
    expect(disk.setItem).not.toHaveBeenCalled();
    read.resolve(
      JSON.stringify({density: 22, pattern: 'BRAIDED', motionChaos: 0.7}),
    );
    await loading;
    await prefs.flush();
    const saved = JSON.parse((disk.setItem as jest.Mock).mock.calls[0][1]);
    expect(saved).toMatchObject({
      density: 6,
      pattern: 'BRAIDED',
      motionChaos: 0.7,
    });
    expect(prefs.getSnapshot().config).toMatchObject(saved);
  });

  it('keeps an intentional reset when an older disk read arrives', async () => {
    const read = deferred<string | null>();
    const disk = storage();
    disk.getItem = jest.fn(() => read.promise);
    const prefs = createThreadAvatarPreferences(disk);
    const loading = prefs.hydrate();
    prefs.resetConfig();
    read.resolve(JSON.stringify({density: 24, pattern: 'BRAIDED'}));
    await loading;
    await prefs.flush();
    expect(prefs.getSnapshot().config).toMatchObject(
      DEFAULT_THREAD_AVATAR_CONFIG,
    );
  });

  it('debounces rapid changes and saves the latest normalized selection', async () => {
    const disk = storage();
    const prefs = createThreadAvatarPreferences(disk, 200);
    await prefs.hydrate();
    prefs.updateConfig({density: 5});
    jest.advanceTimersByTime(150);
    prefs.updateConfig({density: 99});
    jest.advanceTimersByTime(199);
    expect(disk.setItem).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    await settle();
    expect(disk.setItem).toHaveBeenCalledTimes(1);
    expect((disk.setItem as jest.Mock).mock.calls[0][0]).toBe(
      THREAD_AVATAR_STORAGE_KEY,
    );
    expect(
      JSON.parse((disk.setItem as jest.Mock).mock.calls[0][1]).density,
    ).toBe(24);
    expect(prefs.getSnapshot()).toMatchObject({saving: false, error: null});
  });

  it('serializes writes and coalesces edits received during an active write', async () => {
    const first = deferred<void>();
    const disk = storage();
    disk.setItem = jest
      .fn()
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValue(undefined);
    const prefs = createThreadAvatarPreferences(disk);
    await prefs.hydrate();
    prefs.updateConfig({density: 6});
    const writing = prefs.flush();
    await settle();
    prefs.updateConfig({density: 7});
    prefs.updateConfig({density: 9});
    const concurrentFlush = prefs.flush();
    await settle();
    expect(disk.setItem).toHaveBeenCalledTimes(1);
    expect(prefs.getSnapshot().saving).toBe(true);
    first.resolve();
    await Promise.all([writing, concurrentFlush]);
    const writes = (disk.setItem as jest.Mock).mock.calls.map(
      call => JSON.parse(call[1]).density,
    );
    expect(writes).toEqual([6, 9]);
    expect(prefs.getSnapshot().saving).toBe(false);
  });

  it('retains an unsaved edit after failure and lets flush retry it', async () => {
    const disk = storage();
    disk.setItem = jest
      .fn()
      .mockRejectedValueOnce(new Error('disk full'))
      .mockResolvedValue(undefined);
    const prefs = createThreadAvatarPreferences(disk);
    await prefs.hydrate();
    prefs.updateConfig({density: 18});
    await prefs.flush();
    expect(prefs.getSnapshot()).toMatchObject({
      saving: false,
      config: {density: 18},
    });
    expect(prefs.getSnapshot().error).toContain('save');
    await prefs.flush();
    expect(prefs.getSnapshot()).toMatchObject({saving: false, error: null});
    expect(disk.setItem).toHaveBeenCalledTimes(2);
    expect(
      JSON.parse((disk.setItem as jest.Mock).mock.calls[1][1]).density,
    ).toBe(18);
  });

  it('does not overwrite unread preferences after a storage read failure', async () => {
    const disk = storage();
    disk.getItem = jest
      .fn()
      .mockRejectedValueOnce(new Error('locked'))
      .mockResolvedValue(JSON.stringify({pattern: 'BRAIDED'}));
    const prefs = createThreadAvatarPreferences(disk);
    await prefs.hydrate();
    expect(prefs.getSnapshot().error).toContain('load');
    expect(disk.setItem).not.toHaveBeenCalled();
    prefs.updateConfig({density: 11});
    await prefs.flush();
    expect(prefs.getSnapshot().config).toMatchObject({
      density: 11,
      pattern: 'BRAIDED',
    });
    expect(prefs.getSnapshot().error).toBeNull();
  });

  it('can retry a storage adapter that throws before returning a promise', async () => {
    const disk = storage();
    disk.getItem = jest
      .fn()
      .mockImplementationOnce(() => {
        throw new Error('storage unavailable');
      })
      .mockResolvedValue(JSON.stringify({density: 21}));
    const prefs = createThreadAvatarPreferences(disk);
    await prefs.hydrate();
    expect(prefs.getSnapshot().error).toContain('load');
    await prefs.hydrate();
    expect(prefs.getSnapshot().config.density).toBe(21);
    expect(prefs.getSnapshot().error).toBeNull();
  });

  it('exposes corrupt data without writing defaults until the user resets', async () => {
    const disk = storage('{broken');
    const prefs = createThreadAvatarPreferences(disk);
    await prefs.hydrate();
    expect(prefs.getSnapshot().error).toContain('load');
    expect(disk.setItem).not.toHaveBeenCalled();
    prefs.resetConfig();
    await prefs.flush();
    expect(prefs.getSnapshot().error).toBeNull();
    expect(
      JSON.parse((disk.setItem as jest.Mock).mock.calls[0][1]),
    ).toMatchObject(DEFAULT_THREAD_AVATAR_CONFIG);
  });

  it('updates two mounted hook consumers without reloading either one', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(
      JSON.stringify({density: 20, pattern: 'DATA_STREAM'}),
    );
    (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
    const first = renderHook(useThreadAvatarConfig);
    const second = renderHook(useThreadAvatarConfig);
    await act(async () => {
      await threadAvatarPreferences.hydrate();
    });
    expect(first.result.current.config).toMatchObject({density: 20});
    expect(second.result.current.config).toMatchObject({density: 20});
    act(() => first.result.current.updateConfig({density: 10}));
    expect(second.result.current.config).toMatchObject({
      density: 10,
      pattern: 'DATA_STREAM',
    });
    first.unmount();
    second.unmount();
    await threadAvatarPreferences.flush();
  });

  it('merges per-Pal overrides over global config and clamps malformed fields safely', () => {
    const globalConfig = {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      baseColor: '#FFE5B4',
      density: 18,
      geometryPreset: {p: 3, q: 5},
    };

    const merged = resolveThreadAvatarConfig(globalConfig, {
      baseColor: '#38BDF8',
      density: undefined,
      geometryPreset: {p: 4, q: 7},
    });
    expect(merged).toMatchObject({
      baseColor: '#38BDF8',
      density: 18,
      geometryPreset: {p: 4, q: 7},
    });

    const malformed = resolveThreadAvatarConfig(globalConfig, {
      baseColor: 'not-a-hex',
      density: 999,
      pattern: 'INVALID' as any,
    });
    expect(malformed.baseColor).toBe(DEFAULT_THREAD_AVATAR_CONFIG.baseColor);
    expect(malformed.density).toBe(24);
    expect(malformed.pattern).toBe(DEFAULT_THREAD_AVATAR_CONFIG.pattern);

    expect(resolveThreadAvatarConfig(globalConfig, null)).toEqual(globalConfig);
    expect(hasCustomAvatarConfig(undefined)).toBe(false);
    expect(hasCustomAvatarConfig({baseColor: undefined})).toBe(false);
    expect(hasCustomAvatarConfig({baseColor: '#38BDF8'})).toBe(true);
  });

  it('useResolvedThreadAvatarConfig reflects per-Pal override and falls back to global when cleared', () => {
    const {result, rerender} = renderHook(
      ({override}: {override?: Partial<typeof DEFAULT_THREAD_AVATAR_CONFIG>}) =>
        useResolvedThreadAvatarConfig(override),
      {initialProps: {override: {baseColor: '#8B5CF6', eyeStyle: 'STAR_CORE'}}},
    );

    expect(result.current.hasCustomConfig).toBe(true);
    expect(result.current.config.baseColor).toBe('#8B5CF6');
    expect(result.current.config.eyeStyle).toBe('STAR_CORE');

    rerender({override: undefined});
    expect(result.current.hasCustomConfig).toBe(false);
    expect(result.current.config).toEqual(result.current.globalConfig);
  });
});
