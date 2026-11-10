// The repo's AsyncStorage Jest mock wrapper circularly imports itself
// (unanchored moduleNameMapper regex), so its default export is
// undefined in Jest. Inline in-memory mock for these tests only.
jest.mock('@react-native-async-storage/async-storage', () => {
  const store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => store[key] ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store[key] = value;
      }),
      removeItem: jest.fn(async (key: string) => {
        delete store[key];
      }),
    },
  };
});
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  DEFAULT_THREAD_AVATAR_CONFIG,
  GEOMETRY_PRESETS,
  THREAD_AVATAR_STORAGE_KEY,
  THREAD_KNOT_STEPS,
  clampThreadAvatarConfig,
  generateStrandPath,
  getDynamicChaos,
  getEffectiveAmplitude,
  getGlowStrandIndices,
  getPatternDash,
  getPatternDashOffset,
  getStateParams,
  getStrandDepthColor,
  getStrandStroke,
  loadThreadAvatarConfig,
  saveThreadAvatarConfig,
  type ThreadAvatarConfig,
} from '../threadKnot';

const config: ThreadAvatarConfig = {...DEFAULT_THREAD_AVATAR_CONFIG};

describe('threadKnot defaults and clamping', () => {
  it('has the spec defaults', () => {
    expect(DEFAULT_THREAD_AVATAR_CONFIG).toEqual({
      density: 12,
      pattern: 'SOLID',
      dimension: 'GLOWING_FIBERS',
      motionChaos: 0.12,
      geometryPreset: {p: 3, q: 5},
      baseColor: '#FFE5B4',
    });
  });

  it('clamps density into 4–24 and rounds', () => {
    expect(clampThreadAvatarConfig({density: 1}).density).toBe(4);
    expect(clampThreadAvatarConfig({density: 99}).density).toBe(24);
    expect(clampThreadAvatarConfig({density: 12.7}).density).toBe(13);
    expect(clampThreadAvatarConfig({density: NaN}).density).toBe(12);
  });

  it('clamps motionChaos into 0–1', () => {
    expect(clampThreadAvatarConfig({motionChaos: -0.5}).motionChaos).toBe(0);
    expect(clampThreadAvatarConfig({motionChaos: 2}).motionChaos).toBe(1);
    expect(clampThreadAvatarConfig({motionChaos: 0.5}).motionChaos).toBe(0.5);
  });

  it('falls back to defaults for unknown pattern/dimension/geometry', () => {
    const clamped = clampThreadAvatarConfig({
      pattern: 'WAVY' as never,
      dimension: 'NEON' as never,
      geometryPreset: {p: 0, q: 99},
    });
    expect(clamped.pattern).toBe('SOLID');
    expect(clamped.dimension).toBe('GLOWING_FIBERS');
    expect(clamped.geometryPreset).toEqual({p: 1, q: 12});
  });

  it('offers the spec geometry presets', () => {
    expect(GEOMETRY_PRESETS).toEqual([
      {label: '3:5 Signature', p: 3, q: 5},
      {label: '2:3 Trefoil', p: 2, q: 3},
      {label: '4:7 Star', p: 4, q: 7},
    ]);
  });
});

describe('threadKnot path generation', () => {
  it('is deterministic given config + time', () => {
    const a = generateStrandPath(config, 3, 1.25, 100);
    const b = generateStrandPath(config, 3, 1.25, 100);
    expect(a).toBe(b);
  });

  it('changes with time, strand and geometry', () => {
    const base = generateStrandPath(config, 0, 0, 100);
    expect(generateStrandPath(config, 0, 1, 100)).not.toBe(base);
    expect(generateStrandPath(config, 1, 0, 100)).not.toBe(base);
    expect(
      generateStrandPath({...config, geometryPreset: {p: 2, q: 3}}, 0, 0, 100),
    ).not.toBe(base);
  });

  it('emits a closed path with one segment per step', () => {
    const d = generateStrandPath(config, 0, 0, 100);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    // 132 steps -> 132 L segments after the initial M.
    expect(d.split('L').length - 1).toBe(THREAD_KNOT_STEPS);
  });

  it('stays inside the viewBox for the default config', () => {
    const size = 100;
    for (let s = 0; s < config.density; s++) {
      const d = generateStrandPath(config, s, 0.7, size, {aiState: 'SPEAKING'});
      const nums = d
        .replace(/[MLZ]/g, ' ')
        .split(/[,\s]+/)
        .filter(Boolean)
        .map(Number);
      for (const n of nums) {
        expect(n).toBeGreaterThanOrEqual(-size * 0.25);
        expect(n).toBeLessThanOrEqual(size * 1.25);
      }
    }
  });

  it('LISTENING expands the knot vs IDLE', () => {
    const span = (aiState: 'IDLE' | 'LISTENING') => {
      const d = generateStrandPath(config, 0, 0, 100, {aiState});
      const xs = d
        .replace(/[MLZ]/g, ' ')
        .split(/[,\s]+/)
        .filter(Boolean)
        .map(Number)
        .filter((_, i) => i % 2 === 0);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(span('LISTENING')).toBeGreaterThan(span('IDLE'));
  });
});

describe('threadKnot patterns and strokes', () => {
  it('returns the spec dash values', () => {
    expect(getPatternDash('SOLID')).toBeUndefined();
    expect(getPatternDash('DASHED')).toBe('16, 12');
    expect(getPatternDash('DATA_STREAM')).toBe('24, 10, 4, 10');
    expect(getPatternDash('BRAIDED')).toBe('8, 6');
  });

  it('flows dashes, faster when THINKING, phase-shifted when BRAIDED', () => {
    const idle = getPatternDashOffset('DASHED', 0, 1, 'IDLE');
    const thinking = getPatternDashOffset('DASHED', 0, 1, 'THINKING');
    expect(thinking).toBeLessThan(idle); // more negative = further along
    const b0 = getPatternDashOffset('BRAIDED', 0, 1, 'IDLE');
    const b1 = getPatternDashOffset('BRAIDED', 1, 1, 'IDLE');
    expect(b1 - b0).toBe(7);
  });

  it('uses thin round fibers vs wide butt ribbon', () => {
    const fiber = getStrandStroke(config, 2);
    expect(fiber.strokeWidth).toBe(2);
    expect(fiber.strokeLinecap).toBe('round');
    expect(fiber.strokeOpacity).toBeGreaterThanOrEqual(0.3);
    expect(fiber.strokeOpacity).toBeLessThanOrEqual(1.0);
    const ribbon = getStrandStroke(
      {...config, dimension: 'ORIGAMI_RIBBON'},
      0,
    );
    expect(ribbon.strokeWidth).toBeCloseTo((24 / 12) * 2.2);
    expect(ribbon.strokeLinecap).toBe('butt');
    expect(ribbon.strokeOpacity).toBe(0.85);
  });

  it('picks 2–3 glow strands', () => {
    expect(getGlowStrandIndices(12)).toHaveLength(3);
    expect(getGlowStrandIndices(4)).toHaveLength(1);
  });

  it('computes 3D depth-shaded hex colors across strands and ribbon facets', () => {
    const c0 = getStrandDepthColor('#FFE5B4', 0, 12, 'GLOWING_FIBERS');
    const c6 = getStrandDepthColor('#FFE5B4', 6, 12, 'GLOWING_FIBERS');
    expect(c0).toMatch(/^#[0-9a-f]{6}$/i);
    expect(c6).toMatch(/^#[0-9a-f]{6}$/i);
    expect(c0).not.toBe(c6);

    const r0 = getStrandDepthColor('#FFE5B4', 0, 12, 'ORIGAMI_RIBBON');
    const r1 = getStrandDepthColor('#FFE5B4', 1, 12, 'ORIGAMI_RIBBON');
    const r2 = getStrandDepthColor('#FFE5B4', 2, 12, 'ORIGAMI_RIBBON');
    expect(r0).not.toBe(r1);
    expect(r1).not.toBe(r2);
  });
});

describe('threadKnot state reactivity', () => {
  it('maps aiState to speed / radius / dash behavior', () => {
    expect(getStateParams('IDLE').rotationSpeed).toBeLessThan(
      getStateParams('THINKING').rotationSpeed,
    );
    expect(getStateParams('LISTENING').radiusScale).toBe(1.1);
    expect(getStateParams('THINKING').dashSpeed).toBeGreaterThan(
      getStateParams('IDLE').dashSpeed,
    );
  });

  it('adds amplitude to chaos at 0.45 and clamps', () => {
    expect(getDynamicChaos(config, 0)).toBeCloseTo(0.12);
    expect(getDynamicChaos(config, 1)).toBeCloseTo(0.57);
    expect(
      getDynamicChaos({...config, motionChaos: 0.9}, 1),
    ).toBe(1);
  });

  it('synthesizes a pulse while SPEAKING with no live amplitude', () => {
    const a = getEffectiveAmplitude('SPEAKING', undefined, 0);
    expect(a).toBeCloseTo(0.35);
    expect(getEffectiveAmplitude('SPEAKING', undefined, 1)).not.toBe(a);
    expect(getEffectiveAmplitude('IDLE', undefined, 0)).toBe(0);
    expect(getEffectiveAmplitude('SPEAKING', 0.8, 0)).toBe(0.8);
  });
});

describe('threadKnot persistence round-trip', () => {
  beforeEach(async () => {
    await AsyncStorage.removeItem(THREAD_AVATAR_STORAGE_KEY);
  });

  it('loads defaults when nothing is stored', async () => {
    await expect(loadThreadAvatarConfig()).resolves.toEqual(
      DEFAULT_THREAD_AVATAR_CONFIG,
    );
  });

  it('saves and loads a custom config, clamping on the way', async () => {
    const custom: ThreadAvatarConfig = {
      density: 20,
      pattern: 'BRAIDED',
      dimension: 'ORIGAMI_RIBBON',
      motionChaos: 0.6,
      geometryPreset: {p: 2, q: 3},
      baseColor: '#FFE5B4',
    };
    await saveThreadAvatarConfig(custom);
    await expect(loadThreadAvatarConfig()).resolves.toEqual(custom);
    expect(
      await AsyncStorage.getItem(THREAD_AVATAR_STORAGE_KEY),
    ).toContain('"density":20');
    await saveThreadAvatarConfig({...custom, density: 99});
    await expect(loadThreadAvatarConfig()).resolves.toMatchObject({
      density: 24,
    });
  });

  it('loads defaults when stored JSON is corrupt', async () => {
    await AsyncStorage.setItem(THREAD_AVATAR_STORAGE_KEY, '{not json');
    await expect(loadThreadAvatarConfig()).resolves.toEqual(
      DEFAULT_THREAD_AVATAR_CONFIG,
    );
  });
});
