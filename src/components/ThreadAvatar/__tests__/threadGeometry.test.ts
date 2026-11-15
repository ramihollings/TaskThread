import {
  advanceThreadMotion,
  buildThreadGeometry,
  DEFAULT_THREAD_AVATAR_CONFIG,
  INITIAL_THREAD_MOTION,
  THREAD_GEOMETRY_LAYERS,
  THREAD_MAX_SCALE,
  THREAD_VIEWBOX_SIZE,
} from '../threadKnot';

describe('precomputed Thread geometry', () => {
  it('shares a projected scene across matching thumbnail instances and palette changes', () => {
    const first = buildThreadGeometry(DEFAULT_THREAD_AVATAR_CONFIG);
    expect(
      buildThreadGeometry({
        ...DEFAULT_THREAD_AVATAR_CONFIG,
        baseColor: '#B7DDF2',
        pattern: 'BRAIDED',
        material: 'SATIN',
      }),
    ).toBe(first);
  });
  it.each(['GLOWING_FIBERS', 'ORIGAMI_RIBBON'] as const)(
    'keeps maximum %s appearance within its stroke-inclusive rotating envelope',
    dimension => {
      const geometry = buildThreadGeometry({
        ...DEFAULT_THREAD_AVATAR_CONFIG,
        dimension,
        density: 24,
        motionChaos: 1,
        strandWidth: 2,
        depth: 1,
        glow: 1,
      });
      expect(geometry.layers.length).toBeLessThanOrEqual(
        THREAD_GEOMETRY_LAYERS,
      );
      expect(
        geometry.layers.every(layer => !/NaN|Infinity/.test(layer.d)),
      ).toBe(true);
      expect(
        geometry.radius * THREAD_MAX_SCALE + geometry.strokePadding,
      ).toBeLessThan(90);
      expect(
        geometry.center.y -
          geometry.radius * THREAD_MAX_SCALE -
          geometry.strokePadding,
      ).toBeGreaterThan(0);
      expect(
        geometry.center.x +
          geometry.radius * THREAD_MAX_SCALE +
          geometry.strokePadding,
      ).toBeLessThan(THREAD_VIEWBOX_SIZE);
    },
  );

  it('sorts actual projected depth and changes geometry only with structural controls', () => {
    const a = buildThreadGeometry(DEFAULT_THREAD_AVATAR_CONFIG);
    const b = buildThreadGeometry({
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      motionChaos: 1,
      motionSpeed: 2,
    });
    expect(a.layers.map(layer => layer.d)).toEqual(
      b.layers.map(layer => layer.d),
    );
    expect(a.layers.map(layer => layer.depth)).toEqual(
      [...a.layers.map(layer => layer.depth)].sort((x, y) => x - y),
    );
    expect(
      buildThreadGeometry({...DEFAULT_THREAD_AVATAR_CONFIG, density: 4}).layers,
    ).not.toEqual(a.layers);
    expect(
      buildThreadGeometry({
        ...DEFAULT_THREAD_AVATAR_CONFIG,
        geometryPreset: {p: 4, q: 7},
      }).layers,
    ).not.toEqual(a.layers);
  });

  it('fits actual cubic handles and closed surfaces across extreme presets', () => {
    for (const dimension of ['GLOWING_FIBERS', 'ORIGAMI_RIBBON'] as const) {
      for (const density of [4, 24]) {
        for (const geometryPreset of [
          {p: 2, q: 3},
          {p: 3, q: 5},
          {p: 5, q: 6},
          {p: 4, q: 7},
          {p: 12, q: 12},
        ]) {
          const geometry = buildThreadGeometry({
            ...DEFAULT_THREAD_AVATAR_CONFIG,
            dimension,
            density,
            geometryPreset,
            depth: 1,
            strandWidth: 2,
            glow: 1,
            motionChaos: 1,
          });
          for (const layer of geometry.layers) {
            const values = (
              (layer.surfaceD ?? layer.d).match(/-?\d+(?:\.\d+)?/g) ?? []
            ).map(Number);
            for (let i = 0; i < values.length; i += 2) {
              const radius = Math.hypot(
                values[i] - geometry.center.x,
                values[i + 1] - geometry.center.y,
              );
              expect(radius * THREAD_MAX_SCALE + 2).toBeLessThan(100);
            }
          }
        }
      }
    }
  });
});

describe('continuous Thread motion', () => {
  const target = {speed: 1, energy: 0.8, expansion: 1.035, flowSpeed: 2};

  it('eases state changes without assigning a new phase or jumping scale', () => {
    const before = {...INITIAL_THREAD_MOTION, phase: 74, flowPhase: 91};
    const next = advanceThreadMotion(before, 1 / 60, target);
    expect(next.phase).toBeGreaterThan(74);
    expect(next.phase - 74).toBeLessThan(1);
    expect(next.flowPhase).toBeGreaterThan(91);
    expect(next.expansion).toBeGreaterThan(1);
    expect(next.expansion).toBeLessThan(1.005);
    expect(next.energy).toBeLessThan(target.energy);
  });

  it('wraps rotation and dash phases at equivalent periods', () => {
    const before = {
      ...INITIAL_THREAD_MOTION,
      phase: 359.99,
      flowPhase: 335.99,
      speed: 2,
      flowSpeed: 2,
    };
    const next = advanceThreadMotion(before, 0.03, target);
    expect(next.phase).toBeLessThan(1);
    expect(next.flowPhase).toBeLessThan(2);
    expect(
      Math.abs(
        Math.sin((next.phase * Math.PI) / 180) -
          Math.sin((before.phase * Math.PI) / 180),
      ),
    ).toBeLessThan(0.02);
  });

  it('caps resumed frame deltas and treats invalid time as zero', () => {
    const long = advanceThreadMotion(INITIAL_THREAD_MOTION, 50, target);
    const bounded = advanceThreadMotion(INITIAL_THREAD_MOTION, 0.05, target);
    expect(long).toEqual(bounded);
    expect(advanceThreadMotion(INITIAL_THREAD_MOTION, NaN, target)).toEqual(
      INITIAL_THREAD_MOTION,
    );
  });
});
