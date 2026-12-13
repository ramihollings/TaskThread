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
  advanceThreadSoul,
  advanceThreadMotion,
  INITIAL_THREAD_MOTION,
  clampThreadAvatarConfig,
  DEFAULT_THREAD_AVATAR_CONFIG,
  GEOMETRY_PRESETS,
  getPatternDash,
  getPatternDashOffset,
  getStateParams,
  getStrandStroke,
  getTextureOverlaySpec,
  getThreadMotionTarget,
  INITIAL_THREAD_SOUL,
  loadThreadAvatarConfig,
  saveThreadAvatarConfig,
  THREAD_AVATAR_STORAGE_KEY,
  THREAD_PERSONALITIES,
} from '../threadKnot';
import {threadAvatarPreferences} from '../avatarPreferences';

describe('Thread appearance compatibility', () => {
  it('starts new appearances and reset presets with Loop & Knot', () => {
    expect(clampThreadAvatarConfig().geometryPreset).toEqual({p: 1, q: 2});
    expect(DEFAULT_THREAD_AVATAR_CONFIG.geometryPreset).toEqual({p: 1, q: 2});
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
  it('ensures all 5 surface texture grain patterns wrap seamlessly at 336 units', () => {
    for (const tex of [
      'LIQUID_GLASS',
      'SILK_WEAVE',
      'STARDUST_GRAIN',
      'BRUSHED_ALLOY',
      'BIO_PLASMA',
    ] as const) {
      const spec = getTextureOverlaySpec(tex, 0.85, 1);
      const period = spec.dashArray
        .split(',')
        .map(Number)
        .reduce((a, b) => a + b, 0);
      expect(336 % period).toBe(0);
    }
  });
  it('drives natural blinking, happy squints, head-tilts and celebratory spins across personalities', () => {
    let soul = {...INITIAL_THREAD_SOUL};
    let minBlink = 1;
    for (let i = 0; i < 300; i++) {
      soul = advanceThreadSoul(soul, 1 / 60, 'IDLE', 1, 0, 'CURIOUS', 0);
      minBlink = Math.min(minBlink, soul.blinkOpen);
    }
    expect(minBlink).toBeLessThan(0.5);

    const poked = advanceThreadSoul(soul, 1 / 60, 'IDLE', 1, 1, 'PLAYFUL', 2);
    expect(poked.pokePulse).toBe(1);
    expect(poked.happySquint).toBeGreaterThan(soul.happySquint);
    expect(poked.spinVelocity).toBeGreaterThan(0);
  });

  it('holds calmer, steadier direct eye contact when attentiveness is high', () => {
    let devoted = {...INITIAL_THREAD_SOUL};
    let wandering = {...INITIAL_THREAD_SOUL};
    let devotedGazeSum = 0;
    let wanderingGazeSum = 0;
    for (let i = 0; i < 360; i++) {
      devoted = advanceThreadSoul(
        devoted,
        1 / 60,
        'IDLE',
        1,
        0,
        'CURIOUS',
        0,
        0.98,
      );
      wandering = advanceThreadSoul(
        wandering,
        1 / 60,
        'IDLE',
        1,
        0,
        'CURIOUS',
        0,
        0.05,
      );
      devotedGazeSum += Math.hypot(devoted.gazeX, devoted.gazeY);
      wanderingGazeSum += Math.hypot(wandering.gazeX, wandering.gazeY);
    }
    expect(devotedGazeSum).toBeLessThan(wanderingGazeSum * 0.5);
  });

  it('tightens and spins the knot while keeping the thinking gaze steady', () => {
    const idle = getStateParams('IDLE');
    const thinking = getStateParams('THINKING');
    expect(thinking.rotationSpeed).toBeGreaterThan(idle.rotationSpeed);
    expect(thinking.radiusScale).toBeLessThan(idle.radiusScale);
    expect(thinking.dashSpeed).toBeGreaterThan(idle.dashSpeed);

    const idleSoul = advanceThreadSoul(
      {...INITIAL_THREAD_SOUL},
      1 / 60,
      'IDLE',
      1,
      0,
    );
    const thinkingSoul = advanceThreadSoul(
      {...INITIAL_THREAD_SOUL},
      1 / 60,
      'THINKING',
      1,
      0,
    );
    const idleDelta = (360 - idleSoul.irisPhase) % 360;
    const thinkingDelta = (360 - thinkingSoul.irisPhase) % 360;
    expect(thinkingDelta).toBeLessThanOrEqual(idleDelta + 0.05);
  });
});

describe('Companion expressions', () => {
  it('eases voice levels in and out, and ignores stale audio when idle', () => {
    const loud = getThreadMotionTarget(
      DEFAULT_THREAD_AVATAR_CONFIG,
      'SPEAKING',
      1.8,
    );
    const quiet = getThreadMotionTarget(
      DEFAULT_THREAD_AVATAR_CONFIG,
      'IDLE',
      0.8,
    );
    expect(loud.voice).toBe(1);
    expect(quiet.voice).toBe(0);
    const voiced = advanceThreadMotion(INITIAL_THREAD_MOTION, 0.05, loud);
    expect(voiced.voice).toBeGreaterThan(0.5);
    expect(voiced.voice).toBeLessThan(1);
    const resting = advanceThreadMotion(voiced, 0.05, quiet);
    expect(resting.voice).toBeGreaterThan(0);
    expect(resting.voice).toBeLessThan(voiced.voice);
  });
  it('holds a glance long enough to see and returns to eye contact', () => {
    let s = advanceThreadSoul(
      INITIAL_THREAD_SOUL,
      0,
      'IDLE',
      1,
      1,
      'CURIOUS',
      3,
    );
    for (let i = 0; i < 24; i++) s = advanceThreadSoul(s, 1 / 60, 'IDLE', 1, 0);
    expect(s.headTilt).toBeGreaterThan(10);
    expect(s.gazeX).toBeGreaterThan(0.15);
    for (let i = 0; i < 80; i++) s = advanceThreadSoul(s, 1 / 60, 'IDLE', 1, 0);
    expect(s.glanceRemaining).toBe(0);
    expect(s.gazeX).toBeLessThan(0.1);
  });
});

describe('avatar personalities', () => {
  it('preserves the selected tuning and varies the weave and breathing tempo', () => {
    const speeds = new Set<number>();
    for (const personality of THREAD_PERSONALITIES) {
      const config = clampThreadAvatarConfig({personality, motionSpeed: 0.75});
      expect(config.personality).toBe(personality);
      const target = getThreadMotionTarget(config, 'IDLE');
      speeds.add(target.speed);
      expect(target.breathSpeed).toBeGreaterThan(0);
      expect(
        getThreadMotionTarget({...config, motionSpeed: 0}, 'IDLE'),
      ).toMatchObject({speed: 0, flowSpeed: 0, breathSpeed: 0});
    }
    expect(speeds.size).toBe(6);
    expect(
      clampThreadAvatarConfig({personality: 'constructor' as never})
        .personality,
    ).toBe('CURIOUS');
  });
  it('keeps Focused centered, while Dreamy drifts then settles into listening', () => {
    let dreamy = INITIAL_THREAD_SOUL;
    let focused = INITIAL_THREAD_SOUL;
    let left = 0;
    let right = 0;
    let maxFocused = 0;
    for (let i = 0; i < 700; i++) {
      focused = advanceThreadSoul(focused, 1 / 60, 'IDLE', 1, 0, 'FOCUSED');
      dreamy = advanceThreadSoul(dreamy, 1 / 60, 'IDLE', 1, 0, 'DREAMY');
      maxFocused = Math.max(maxFocused, Math.abs(focused.driftX));
      left = Math.min(left, dreamy.driftX);
      right = Math.max(right, dreamy.driftX);
    }
    expect(maxFocused).toBeLessThan(0.2);
    expect(left).toBeLessThan(-1);
    expect(right).toBeGreaterThan(1);
    for (let i = 0; i < 120; i++)
      dreamy = advanceThreadSoul(dreamy, 1 / 60, 'LISTENING', 1, 0, 'DREAMY');
    expect(Math.abs(dreamy.gazeX)).toBeLessThan(0.1);
    expect(Math.abs(dreamy.gazeY)).toBeLessThan(0.11);
  });
  it.each([30, 60, 120])(
    'finishes one complete spin at %i fps and keeps glances separate',
    fps => {
      let s = advanceThreadSoul(
        INITIAL_THREAD_SOUL,
        0,
        'IDLE',
        1,
        1,
        'PLAYFUL',
        1,
      );
      let peak = 0;
      for (let i = 0; i < fps * 2; i++) {
        s = advanceThreadSoul(s, 1 / fps, 'IDLE', 1, 0, 'PLAYFUL');
        peak = Math.max(peak, s.emoteSpin);
      }
      expect(peak).toBeGreaterThan(359);
      expect(s).toMatchObject({spinVelocity: 0, emoteSpin: 0});
      const glance = advanceThreadSoul(s, 1 / fps, 'IDLE', 1, 1, 'PLAYFUL', 3);
      expect(glance.spinVelocity).toBe(0);
      expect(glance.glanceRemaining).toBeGreaterThan(0);
    },
  );
});
