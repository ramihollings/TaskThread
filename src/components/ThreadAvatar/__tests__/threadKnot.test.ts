jest.mock('@react-native-async-storage/async-storage', () => {
  const values: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => values[key] ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        values[key] = value;
      }),
    },
  };
});
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clampThreadAvatarConfig,
  DEFAULT_THREAD_AVATAR_CONFIG,
  GEOMETRY_PRESETS,
  getPatternDash,
  getPatternDashOffset,
  getStrandStroke,
  getThreadMotionTarget,
  loadThreadAvatarConfig,
  saveThreadAvatarConfig,
  THREAD_AVATAR_STORAGE_KEY,
} from '../threadKnot';
import {threadAvatarPreferences} from '../avatarPreferences';

describe('Thread appearance compatibility', () => {
  it('starts new appearances and reset presets with the six-lobe Signature', () => {
    expect(clampThreadAvatarConfig().geometryPreset).toEqual({p: 5, q: 6});
    expect(DEFAULT_THREAD_AVATAR_CONFIG.geometryPreset).toEqual({p: 5, q: 6});
  });
  it('preserves v1 choices and fills new physical/movement controls', () => {
    const legacy = {
      density: 12,
      pattern: 'BRAIDED' as const,
      dimension: 'ORIGAMI_RIBBON' as const,
      motionChaos: 0.6,
      geometryPreset: {p: 3, q: 5},
      baseColor: '#DDAA99',
    };
    expect(clampThreadAvatarConfig(legacy)).toEqual({
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      ...legacy,
    });
    expect(GEOMETRY_PRESETS).toEqual(
      expect.arrayContaining([expect.objectContaining({p: 3, q: 5})]),
    );
  });
  it('normalizes unsafe numbers, unsupported styles and malformed colors', () => {
    expect(
      clampThreadAvatarConfig({
        density: NaN,
        motionChaos: 5,
        motionSpeed: -1,
        strandWidth: 20,
        depth: Infinity,
        glow: -3,
        baseColor: 'url(bad)',
        material: 'UNKNOWN' as never,
      }),
    ).toMatchObject({
      density: DEFAULT_THREAD_AVATAR_CONFIG.density,
      motionChaos: 1,
      motionSpeed: 0,
      strandWidth: 2,
      depth: DEFAULT_THREAD_AVATAR_CONFIG.depth,
      glow: 0,
      baseColor: DEFAULT_THREAD_AVATAR_CONFIG.baseColor,
      material: 'LUMINOUS',
    });
  });
  it('uses the same live source for legacy save/load and mounted subscribers', async () => {
    const custom = clampThreadAvatarConfig({
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      density: 20,
      material: 'SATIN',
      motionSpeed: 1.4,
    });
    await saveThreadAvatarConfig(custom);
    expect(threadAvatarPreferences.getSnapshot().config).toEqual(custom);
    await expect(loadThreadAvatarConfig()).resolves.toEqual(custom);
    expect(
      JSON.parse((await AsyncStorage.getItem(THREAD_AVATAR_STORAGE_KEY))!),
    ).toEqual(custom);
  });
});
describe('weave and motion controls', () => {
  it('retains legacy weave lengths with equivalent 336-unit wraps', () => {
    for (const pattern of ['DASHED', 'DATA_STREAM', 'BRAIDED'] as const) {
      const period = getPatternDash(pattern)!
        .split(',')
        .map(Number)
        .reduce((a, b) => a + b, 0);
      expect(336 % period).toBe(0);
      expect(getPatternDashOffset(pattern, 1, 37, 'IDLE')).toBe(
        getPatternDashOffset(pattern, 1, 37, 'THINKING'),
      );
    }
  });
  it('separates movement energy from speed and permits full stillness', () => {
    const calm = getThreadMotionTarget(
      {...DEFAULT_THREAD_AVATAR_CONFIG, motionChaos: 0},
      'IDLE',
    );
    const alive = getThreadMotionTarget(
      {...DEFAULT_THREAD_AVATAR_CONFIG, motionChaos: 1},
      'IDLE',
    );
    expect(calm.speed).toBe(alive.speed);
    expect(calm.energy).toBe(0);
    expect(alive.energy).toBe(1);
    expect(
      getThreadMotionTarget(
        {...DEFAULT_THREAD_AVATAR_CONFIG, motionSpeed: 0},
        'THINKING',
      ).speed,
    ).toBe(0);
    expect(
      getThreadMotionTarget(DEFAULT_THREAD_AVATAR_CONFIG, 'LISTENING')
        .expansion,
    ).toBeLessThan(1.08);
  });
  it('gives ribbon construction visibly more weight than fine filaments', () => {
    expect(
      getStrandStroke({
        ...DEFAULT_THREAD_AVATAR_CONFIG,
        dimension: 'ORIGAMI_RIBBON',
      }).strokeWidth,
    ).toBeGreaterThan(
      getStrandStroke(DEFAULT_THREAD_AVATAR_CONFIG).strokeWidth * 3,
    );
  });
});
