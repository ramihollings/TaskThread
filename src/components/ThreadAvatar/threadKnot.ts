/** Static, depth-layered geometry and a small UI-thread motion integrator. */
export type ThreadPattern = 'SOLID' | 'DASHED' | 'DATA_STREAM' | 'BRAIDED';
export type ThreadDimension = 'GLOWING_FIBERS' | 'ORIGAMI_RIBBON';
export type ThreadMaterial = 'LUMINOUS' | 'BRUSHED' | 'SATIN';
export type ThreadAiState =
  'IDLE' | 'LISTENING' | 'THINKING' | 'SPEAKING' | 'ERROR';
export interface ThreadGeometryPreset {
  p: number;
  q: number;
}

/** Optional additions keep v1 records and existing callers compatible. */
export interface ThreadAvatarConfig {
  density: number;
  pattern: ThreadPattern;
  dimension: ThreadDimension;
  motionChaos: number;
  geometryPreset: ThreadGeometryPreset;
  baseColor: string;
  material?: ThreadMaterial;
  motionSpeed?: number;
  glow?: number;
  strandWidth?: number;
  depth?: number;
}
export type ResolvedThreadAvatarConfig = Required<ThreadAvatarConfig>;
export const DEFAULT_THREAD_AVATAR_CONFIG: ResolvedThreadAvatarConfig = {
  density: 16,
  pattern: 'SOLID',
  dimension: 'GLOWING_FIBERS',
  motionChaos: 0.12,
  geometryPreset: {p: 5, q: 6},
  baseColor: '#FFE5B4',
  material: 'LUMINOUS',
  motionSpeed: 0.7,
  glow: 0.45,
  strandWidth: 0.8,
  depth: 0.7,
};
export const THREAD_AVATAR_STORAGE_KEY = '@botmind/threadAvatarConfig/v1';
export const DENSITY_MIN = 4;
export const DENSITY_MAX = 24;
export const CHAOS_MIN = 0;
export const CHAOS_MAX = 1;
export const THREAD_KNOT_STEPS = 144;
export const THREAD_VIEWBOX_SIZE = 200;
export const THREAD_GEOMETRY_LAYERS = 9;
export const THREAD_MAX_SCALE = 1.08;
export const GLOW_STRAND_WIDTH = 8;
export const GLOW_STRAND_OPACITY = 0.12;
export const GEOMETRY_PRESETS = [
  {label: 'Signature aperture', p: 5, q: 6},
  {label: 'Classic weave', p: 3, q: 5},
  {label: 'Open trefoil', p: 2, q: 3},
  {label: 'Star knot', p: 4, q: 7},
];
export const THREAD_PALETTES = [
  {label: 'Supr Cobalt', color: '#1456F0'},
  {label: 'Biolume Cyan', color: '#38BDF8'},
  {label: 'Nebula Violet', color: '#8B5CF6'},
  {label: 'Champagne', color: '#FFE5B4'},
  {label: 'Pearl', color: '#E9E5DF'},
  {label: 'Copper', color: '#E8AE8B'},
  {label: 'Sage', color: '#B9D4BC'},
  {label: 'Glacier', color: '#B7DDF2'},
  {label: 'Lavender', color: '#D7C3F1'},
];
export const THREAD_STYLE_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
  config: Partial<ThreadAvatarConfig>;
}> = [
  {
    id: 'supr-plasma',
    label: 'Supr living plasma',
    description:
      'Electric cobalt filaments, sentient soul iris and bioluminescent pulse.',
    config: {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      baseColor: '#1456F0',
      pattern: 'DATA_STREAM',
      material: 'LUMINOUS',
      density: 18,
      glow: 0.85,
      strandWidth: 0.88,
      depth: 0.84,
      motionSpeed: 0.95,
      motionChaos: 0.36,
    },
  },
  {
    id: 'supr-origami',
    label: 'Cobalt origami',
    description: 'Sculpted dichroic ribbons with deep 3D parallax gaze.',
    config: {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      baseColor: '#4378F3',
      dimension: 'ORIGAMI_RIBBON',
      material: 'LUMINOUS',
      density: 8,
      strandWidth: 1.05,
      depth: 0.92,
      glow: 0.68,
      motionSpeed: 0.8,
      motionChaos: 0.28,
    },
  },
  {
    id: 'signature',
    label: 'Champagne filament',
    description: 'Fine luminous fibers, an open center and quiet motion.',
    config: {...DEFAULT_THREAD_AVATAR_CONFIG},
  },
  {
    id: 'silk',
    label: 'Pearl silk',
    description: 'Soft satin strands with a close, calm weave.',
    config: {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      baseColor: '#E9E5DF',
      material: 'SATIN',
      density: 20,
      glow: 0.15,
      strandWidth: 0.65,
      motionSpeed: 0.4,
    },
  },
  {
    id: 'ribbon',
    label: 'Folded champagne',
    description: 'Sculpted ribbons with brushed ivory highlights.',
    config: {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      dimension: 'ORIGAMI_RIBBON',
      material: 'BRUSHED',
      density: 6,
      strandWidth: 1.1,
      depth: 0.9,
      glow: 0.12,
    },
  },
  {
    id: 'signal',
    label: 'Glacier signal',
    description: 'A flowing, patterned weave with a cool glow.',
    config: {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      baseColor: '#B7DDF2',
      pattern: 'DATA_STREAM',
      density: 12,
      motionSpeed: 1.1,
      motionChaos: 0.3,
    },
  },
  {
    id: 'flow',
    label: 'Open flow',
    description: 'A looser trefoil with room to breathe.',
    config: {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      geometryPreset: {p: 2, q: 3},
      depth: 0.5,
      density: 12,
      motionChaos: 0.45,
    },
  },
];
const bounded = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : fallback;
export function clampThreadAvatarConfig(
  input?: Partial<ThreadAvatarConfig> | null,
): ResolvedThreadAvatarConfig {
  const raw = input ?? {};
  const fallback = DEFAULT_THREAD_AVATAR_CONFIG;
  return {
    density: Math.round(bounded(raw.density, 4, 24, fallback.density)),
    pattern: (
      ['SOLID', 'DASHED', 'DATA_STREAM', 'BRAIDED'] as ThreadPattern[]
    ).includes(raw.pattern as ThreadPattern)
      ? raw.pattern!
      : fallback.pattern,
    dimension: (
      ['GLOWING_FIBERS', 'ORIGAMI_RIBBON'] as ThreadDimension[]
    ).includes(raw.dimension as ThreadDimension)
      ? raw.dimension!
      : fallback.dimension,
    motionChaos: bounded(raw.motionChaos, 0, 1, fallback.motionChaos),
    geometryPreset: {
      p: Math.round(
        bounded(raw.geometryPreset?.p, 1, 12, fallback.geometryPreset.p),
      ),
      q: Math.round(
        bounded(raw.geometryPreset?.q, 1, 12, fallback.geometryPreset.q),
      ),
    },
    baseColor:
      typeof raw.baseColor === 'string' && /^#[0-9a-f]{6}$/i.test(raw.baseColor)
        ? raw.baseColor
        : fallback.baseColor,
    material: (['LUMINOUS', 'BRUSHED', 'SATIN'] as ThreadMaterial[]).includes(
      raw.material as ThreadMaterial,
    )
      ? raw.material!
      : fallback.material,
    motionSpeed: bounded(raw.motionSpeed, 0, 2, fallback.motionSpeed),
    glow: bounded(raw.glow, 0, 1, fallback.glow),
    strandWidth: bounded(raw.strandWidth, 0.4, 2, fallback.strandWidth),
    depth: bounded(raw.depth, 0, 1, fallback.depth),
  };
}
export interface ThreadStateParams {
  rotationSpeed: number;
  radiusScale: number;
  dashSpeed: number;
}
export function getStateParams(aiState: ThreadAiState): ThreadStateParams {
  'worklet';
  switch (aiState) {
    case 'LISTENING':
      return {rotationSpeed: 0.5, radiusScale: 1.035, dashSpeed: 0.8};
    case 'THINKING':
      return {rotationSpeed: 1.6, radiusScale: 1, dashSpeed: 2.5};
    case 'SPEAKING':
      return {rotationSpeed: 0.9, radiusScale: 1, dashSpeed: 1.2};
    case 'ERROR':
      return {rotationSpeed: 0.15, radiusScale: 1, dashSpeed: 0.2};
    default:
      return {rotationSpeed: 0.35, radiusScale: 1, dashSpeed: 0.5};
  }
}
export function getPatternDash(pattern: ThreadPattern): string | undefined {
  switch (pattern) {
    case 'DASHED':
      return '16, 12';
    case 'DATA_STREAM':
      return '24, 10, 4, 10';
    case 'BRAIDED':
      return '8, 6';
    default:
      return undefined;
  }
}
/** Accumulated flow never reinterprets elapsed time after a state change. */
export function getPatternDashOffset(
  pattern: ThreadPattern,
  strandIndex: number,
  flowPhase: number,
  _aiState?: ThreadAiState,
): number {
  'worklet';
  return -flowPhase + (pattern === 'BRAIDED' ? strandIndex * 7 : 0);
}
export interface ThreadMotion {
  phase: number;
  flowPhase: number;
  breathPhase: number;
  speed: number;
  flowSpeed: number;
  energy: number;
  expansion: number;
}
export interface ThreadMotionTarget {
  speed: number;
  flowSpeed: number;
  energy: number;
  expansion: number;
}
export const INITIAL_THREAD_MOTION: ThreadMotion = {
  phase: 0,
  flowPhase: 0,
  breathPhase: 0,
  speed: 0,
  flowSpeed: 0,
  energy: 0,
  expansion: 1,
};
export function getThreadMotionTarget(
  config: ThreadAvatarConfig,
  aiState: ThreadAiState,
  amplitude?: number,
): ThreadMotionTarget {
  const cfg = clampThreadAvatarConfig(config);
  const state = getStateParams(aiState);
  const voice =
    typeof amplitude === 'number' && Number.isFinite(amplitude)
      ? Math.max(0, Math.min(1, amplitude))
      : aiState === 'SPEAKING'
        ? 0.4
        : 0;
  return {
    speed: state.rotationSpeed * cfg.motionSpeed * 7,
    flowSpeed: state.dashSpeed * cfg.motionSpeed * 18,
    expansion: state.radiusScale,
    energy: Math.min(
      1,
      cfg.motionChaos + voice * 0.45 + (aiState === 'LISTENING' ? 0.15 : 0),
    ),
  };
}
/** Bounded integration preserves phase while easing velocities and energy. */
export function advanceThreadMotion(
  current: ThreadMotion,
  deltaSeconds: number,
  target: ThreadMotionTarget,
): ThreadMotion {
  'worklet';
  const dt = Number.isFinite(deltaSeconds)
    ? Math.min(0.05, Math.max(0, deltaSeconds))
    : 0;
  if (dt === 0) {
    return current;
  }
  const ease = 1 - Math.exp(-dt / 0.38);
  const speed = current.speed + (target.speed - current.speed) * ease;
  const flowSpeed =
    current.flowSpeed + (target.flowSpeed - current.flowSpeed) * ease;
  return {
    phase: (current.phase + speed * dt) % 360,
    flowPhase: (current.flowPhase + flowSpeed * dt) % 336,
    breathPhase: (current.breathPhase + dt * 1.25) % (Math.PI * 2),
    speed,
    flowSpeed,
    energy: current.energy + (target.energy - current.energy) * ease,
    expansion:
      current.expansion + (target.expansion - current.expansion) * ease,
  };
}
export interface ThreadSoulState {
  bioTime: number;
  driftX: number;
  driftY: number;
  gazeX: number;
  gazeY: number;
  curiosity: number;
  cometPhase: number;
  irisPhase: number;
  pokePulse: number;
}
export const INITIAL_THREAD_SOUL: ThreadSoulState = {
  bioTime: 0,
  driftX: 0,
  driftY: 0,
  gazeX: 0,
  gazeY: 0,
  curiosity: 0,
  cometPhase: 0,
  irisPhase: 0,
  pokePulse: 0,
};
/**
 * Autonomous UI-thread bio-simulation giving ThreadAvatar "a life of its own":
 * non-repeating Lissajous levitation, spontaneous curiosity perks, gaze
 * saccades with 3D parallax, counter-rotating iris, bioluminescent comet streams,
 * and joyful tactile touch/poke ripples.
 */
export function advanceThreadSoul(
  current: ThreadSoulState,
  deltaSeconds: number,
  aiState: ThreadAiState,
  motionSpeed: number,
  pokeImpulse: number,
): ThreadSoulState {
  'worklet';
  const dt = Number.isFinite(deltaSeconds)
    ? Math.min(0.05, Math.max(0, deltaSeconds))
    : 0;
  if (dt === 0) {
    return pokeImpulse > current.pokePulse
      ? {...current, pokePulse: Math.min(1, pokeImpulse)}
      : current;
  }
  const speedScale = Math.max(0.25, Math.min(2, motionSpeed));
  const t = (current.bioTime + dt * speedScale) % 3600;

  // Non-repeating Golden-Ratio Lissajous levitation
  const targetDriftX = Math.sin(t * 0.73) * 0.65 + Math.cos(t * 1.61) * 0.35;
  const targetDriftY = Math.cos(t * 1.18) * 0.68 + Math.sin(t * 2.09) * 0.32;

  // Spontaneous curiosity waves & state-aware gaze saccades
  const rawSpark = Math.max(0, Math.sin(t * 0.62) * Math.sin(t * 1.43 + 0.9));
  const idleCuriosity = rawSpark * rawSpark * rawSpark;

  let targetGazeX = 0;
  let targetGazeY = 0;
  let targetCuriosity = idleCuriosity;

  if (aiState === 'LISTENING') {
    targetGazeX = Math.sin(t * 0.9) * 0.14;
    targetGazeY = -0.08 + Math.cos(t * 1.2) * 0.08;
    targetCuriosity = 0.65;
  } else if (aiState === 'THINKING') {
    targetGazeX = Math.sin(t * 2.45) * 0.68;
    targetGazeY = -0.3 + Math.cos(t * 1.85) * 0.28;
    targetCuriosity = 1;
  } else if (aiState === 'SPEAKING') {
    targetGazeX = Math.sin(t * 1.35) * 0.26;
    targetGazeY = Math.sin(t * 2.65) * 0.22;
    targetCuriosity = 0.78;
  } else if (aiState === 'ERROR') {
    targetGazeX = 0;
    targetGazeY = 0.12;
    targetCuriosity = 0.2;
  } else {
    // IDLE: spontaneous inquisitive glances around the room
    const saccadeX =
      Math.sin(t * 0.47) +
      0.62 * Math.sin(t * 1.31 + 1.7) +
      0.34 * Math.cos(t * 2.83);
    const saccadeY =
      Math.cos(t * 0.53) +
      0.55 * Math.sin(t * 1.49 + 0.6) +
      0.28 * Math.sin(t * 2.61);
    targetGazeX = Math.max(-0.88, Math.min(0.88, saccadeX * 0.48));
    targetGazeY = Math.max(-0.78, Math.min(0.78, saccadeY * 0.42));
  }

  const easeDrift = 1 - Math.exp(-dt / 0.45);
  const easeGaze = 1 - Math.exp(-dt / 0.22);
  const easeCuriosity = 1 - Math.exp(-dt / 0.28);

  const decayedPoke = current.pokePulse * Math.exp(-dt / 0.65);
  const pokePulse = Math.min(
    1,
    Math.max(decayedPoke, Number.isFinite(pokeImpulse) ? pokeImpulse : 0),
  );

  const curiosity =
    current.curiosity + (targetCuriosity - current.curiosity) * easeCuriosity;
  const cometSpeed = (42 + curiosity * 92 + pokePulse * 165) * speedScale;
  const irisBase = aiState === 'THINKING' ? -78 : -24;
  const irisSpeed = (irisBase - curiosity * 36 - pokePulse * 110) * speedScale;

  return {
    bioTime: t,
    driftX: current.driftX + (targetDriftX - current.driftX) * easeDrift,
    driftY: current.driftY + (targetDriftY - current.driftY) * easeDrift,
    gazeX: current.gazeX + (targetGazeX - current.gazeX) * easeGaze,
    gazeY: current.gazeY + (targetGazeY - current.gazeY) * easeGaze,
    curiosity,
    cometPhase: (current.cometPhase + cometSpeed * dt) % 336,
    irisPhase: (((current.irisPhase + irisSpeed * dt) % 360) + 360) % 360,
    pokePulse,
  };
}
export function shadeThreadColor(
  color: string,
  brightness: number,
  ivory = 0,
): string {
  const rgb = [1, 3, 5].map(offset =>
    parseInt(color.slice(offset, offset + 2), 16),
  );
  return (
    '#' +
    rgb
      .map((value, index) =>
        Math.round(
          Math.min(
            255,
            Math.max(
              0,
              value * brightness * (1 - ivory) + [255, 249, 235][index] * ivory,
            ),
          ),
        )
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
/**
 * Computes polychromatic dichroic color stops so filaments shimmer between
 * deep base tones, bioluminescent cyan crests, and aurora violet counter-rims.
 */
export function iridescentThreadStop(
  color: string,
  brightness: number,
  cyanMix = 0,
  violetMix = 0,
): string {
  const safe = clampThreadAvatarConfig({baseColor: color}).baseColor;
  const rgb = [1, 3, 5].map(offset =>
    parseInt(safe.slice(offset, offset + 2), 16),
  );
  const cyan = [96, 232, 255];
  const violet = [139, 92, 246];
  const mixTotal = Math.min(1, Math.max(0, cyanMix + violetMix));
  const baseWeight = 1 - mixTotal;
  return (
    '#' +
    rgb
      .map((value, index) => {
        const blended =
          value * brightness * baseWeight +
          cyan[index] * cyanMix +
          violet[index] * violetMix;
        return Math.round(Math.min(255, Math.max(0, blended)))
          .toString(16)
          .padStart(2, '0');
      })
      .join('')
  );
}
export function getStrandDepthColor(
  baseColor: string,
  strandIndex: number,
  density: number,
  _dimension?: ThreadDimension,
): string {
  return shadeThreadColor(
    clampThreadAvatarConfig({baseColor}).baseColor,
    0.48 + (strandIndex / Math.max(1, density - 1)) * 0.6,
  );
}
export interface StrandStroke {
  strokeWidth: number;
  strokeLinecap: 'round' | 'butt';
  strokeOpacity: number;
}
export function getStrandStroke(
  config: ThreadAvatarConfig,
  _strandIndex = 0,
): StrandStroke {
  const cfg = clampThreadAvatarConfig(config);
  return {
    strokeWidth:
      cfg.dimension === 'ORIGAMI_RIBBON'
        ? (24 / cfg.density) * cfg.strandWidth * 1.35
        : cfg.strandWidth * 0.38,
    strokeLinecap: cfg.dimension === 'ORIGAMI_RIBBON' ? 'butt' : 'round',
    strokeOpacity: cfg.material === 'SATIN' ? 0.78 : 0.94,
  };
}
interface Point3 {
  x: number;
  y: number;
  z: number;
}
export interface ThreadGeometryLayer {
  d: string;
  depth: number;
  surfaceD?: string;
  edgeD?: string;
}
export interface ThreadGeometry {
  layers: ThreadGeometryLayer[];
  glowD: string;
  radius: number;
  strokePadding: number;
  center: {x: number; y: number};
}
// Lists reuse one immutable scene. Bound both entry count and retained SVG
// characters so exploring many appearances cannot grow a long-lived cache.
const geometryCache = new Map<
  string,
  {geometry: ThreadGeometry; characters: number}
>();
let geometryCacheCharacters = 0;
/** One-time Catmull-Rom projection. Depth bands share compound SVG paths,
 * preserving crossings without a native element per filament segment. */
export function buildThreadGeometry(input: ThreadAvatarConfig): ThreadGeometry {
  const cfg = clampThreadAvatarConfig(input);
  const key = JSON.stringify([
    cfg.density,
    cfg.dimension,
    cfg.geometryPreset.p,
    cfg.geometryPreset.q,
    cfg.depth,
    cfg.strandWidth,
  ]);
  const cached = geometryCache.get(key);
  if (cached) {
    geometryCache.delete(key);
    geometryCache.set(key, cached);
    return cached.geometry;
  }
  const rows: Point3[][] = [];
  let radius = 0;
  let minDepth = Infinity;
  let maxDepth = -Infinity;
  const center = {x: 100, y: 100};
  for (let strand = 0; strand < cfg.density; strand++) {
    const spread = strand / Math.max(1, cfg.density - 1) - 0.5;
    const row: Point3[] = [];
    for (let step = 0; step < THREAD_KNOT_STEPS; step++) {
      const t = (step / THREAD_KNOT_STEPS) * Math.PI * 2;
      const theta = cfg.geometryPreset.p * t + spread * 0.08;
      const phi = cfg.geometryPreset.q * t + spread * 0.06;
      const tube = 0.36 + cfg.depth * 0.14 + spread * 0.24;
      const r = 1 + tube * Math.cos(phi);
      const x3 = r * Math.cos(theta);
      const y3 = r * Math.sin(theta);
      const z3 = tube * Math.sin(phi);
      // A nearly frontal projection keeps the central aperture open and the
      // signature weave symmetric; z still controls crossing order/light.
      const tilt = 0.035 + cfg.depth * 0.075;
      const projectedY = y3 * Math.cos(tilt) - z3 * Math.sin(tilt);
      const z = y3 * Math.sin(tilt) + z3 * Math.cos(tilt);
      const x = x3 * Math.cos(-0.24) - projectedY * Math.sin(-0.24);
      const y = x3 * Math.sin(-0.24) + projectedY * Math.cos(-0.24);
      row.push({x, y, z});
      radius = Math.max(radius, Math.hypot(x, y));
      minDepth = Math.min(minDepth, z);
      maxDepth = Math.max(maxDepth, z);
    }
    rows.push(row);
  }
  // A cubic stays in the convex hull of its control points. Fit that hull,
  // including every handle, rather than assuming sampled vertices bound it.
  rows.forEach(row =>
    row.forEach((b, index) => {
      const a = row[(index + row.length - 1) % row.length];
      const c = row[(index + 1) % row.length];
      const d = row[(index + 2) % row.length];
      radius = Math.max(
        radius,
        Math.hypot(b.x + (c.x - a.x) / 6, b.y + (c.y - a.y) / 6),
        Math.hypot(c.x - (d.x - b.x) / 6, c.y - (d.y - b.y) / 6),
      );
    }),
  );
  const factor = 68 / radius;
  const bins = Array.from(
    {length: THREAD_GEOMETRY_LAYERS},
    () => [] as string[],
  );
  const surfaces = Array.from(
    {length: THREAD_GEOMETRY_LAYERS},
    () => [] as string[],
  );
  const edges = Array.from(
    {length: THREAD_GEOMETRY_LAYERS},
    () => [] as string[],
  );
  let glowD = '';
  const f = (n: number) => n.toFixed(2);
  rows.forEach((row, strand) => {
    const at = (index: number) => row[(index + row.length) % row.length];
    const halfWidth = getStrandStroke(cfg).strokeWidth / 2;
    const offset = (index: number, side: number) => {
      const point = at(index);
      const previous = at(index - 1);
      const next = at(index + 1);
      const dx = next.x - previous.x;
      const dy = next.y - previous.y;
      const half = halfWidth * side;
      const length = Math.max(0.001, Math.hypot(dx, dy));
      return {
        x: center.x + point.x * factor - (dy / length) * half,
        y: center.y + point.y * factor + (dx / length) * half,
      };
    };
    const edgeCurve = (index: number, side: number, backwards = false) => {
      const a = offset(index - 1, side);
      const b = offset(index, side);
      const c = offset(index + 1, side);
      const d = offset(index + 2, side);
      const first = {x: b.x + (c.x - a.x) / 6, y: b.y + (c.y - a.y) / 6};
      const second = {x: c.x - (d.x - b.x) / 6, y: c.y - (d.y - b.y) / 6};
      return backwards
        ? `C${f(second.x)},${f(second.y)} ${f(first.x)},${f(first.y)} ${f(b.x)},${f(b.y)}`
        : `C${f(first.x)},${f(first.y)} ${f(second.x)},${f(second.y)} ${f(c.x)},${f(c.y)}`;
    };
    const ribbonRun = (start: number, end: number, bin: number) => {
      if (cfg.dimension !== 'ORIGAMI_RIBBON') {
        return;
      }
      const first = offset(start, 1);
      const last = offset(end + 1, -1);
      let upper = `M${f(first.x)},${f(first.y)}`;
      for (let i = start; i <= end; i++) {
        upper += edgeCurve(i, 1);
      }
      let lower = `L${f(last.x)},${f(last.y)}`;
      for (let i = end; i >= start; i--) {
        lower += edgeCurve(i, -1, true);
      }
      surfaces[bin].push(upper + lower + 'Z');
      edges[bin].push(upper);
    };
    let previousBin = -1;
    let runStart = 0;
    for (let step = 0; step < row.length; step++) {
      const a = at(step - 1);
      const b = at(step);
      const c = at(step + 1);
      const d = at(step + 2);
      const move = `M${f(center.x + b.x * factor)},${f(center.y + b.y * factor)}`;
      const curve = `C${f(center.x + (b.x + (c.x - a.x) / 6) * factor)},${f(center.y + (b.y + (c.y - a.y) / 6) * factor)} ${f(center.x + (c.x - (d.x - b.x) / 6) * factor)},${f(center.y + (c.y - (d.y - b.y) / 6) * factor)} ${f(center.x + c.x * factor)},${f(center.y + c.y * factor)}`;
      const depth =
        ((b.z + c.z) / 2 - minDepth) / Math.max(0.001, maxDepth - minDepth);
      const bin = Math.max(
        0,
        Math.min(
          THREAD_GEOMETRY_LAYERS - 1,
          Math.floor(depth * THREAD_GEOMETRY_LAYERS),
        ),
      );
      bins[bin].push((bin === previousBin ? '' : move) + curve);
      if (bin !== previousBin && previousBin >= 0) {
        ribbonRun(runStart, step - 1, previousBin);
        runStart = step;
      }
      previousBin = bin;
      if (strand === Math.floor(cfg.density / 2)) {
        glowD += (step === 0 ? move : '') + curve;
      }
    }
    ribbonRun(runStart, row.length - 1, previousBin);
  });
  const geometry: ThreadGeometry = {
    layers: bins
      .map((segments, index) => ({
        d: segments.join(''),
        depth: index / (THREAD_GEOMETRY_LAYERS - 1),
        ...(cfg.dimension === 'ORIGAMI_RIBBON'
          ? {surfaceD: surfaces[index].join(''), edgeD: edges[index].join('')}
          : {}),
      }))
      .filter(layer => layer.d.length > 0),
    glowD,
    radius: 68.01,
    strokePadding: Math.max(8, getStrandStroke(cfg).strokeWidth / 2 + 1.5),
    center,
  };
  const characters =
    geometry.glowD.length +
    geometry.layers.reduce(
      (sum, layer) =>
        sum +
        layer.d.length +
        (layer.surfaceD?.length ?? 0) +
        (layer.edgeD?.length ?? 0),
      0,
    );
  geometryCache.set(key, {geometry, characters});
  geometryCacheCharacters += characters;
  while (
    geometryCache.size > 1 &&
    (geometryCache.size > 4 || geometryCacheCharacters > 1_500_000)
  ) {
    const oldest = geometryCache.keys().next().value!;
    geometryCacheCharacters -= geometryCache.get(oldest)!.characters;
    geometryCache.delete(oldest);
  }
  return geometry;
}
/** Compatibility helpers; the renderer never generates paths in a worklet. */
export function getDynamicChaos(
  config: ThreadAvatarConfig,
  amplitude = 0,
): number {
  'worklet';
  return Math.min(1, Math.max(0, config.motionChaos + amplitude * 0.45));
}
export function getEffectiveAmplitude(
  aiState: ThreadAiState,
  amplitude: number | undefined,
  time: number,
): number {
  'worklet';
  return typeof amplitude === 'number' && Number.isFinite(amplitude)
    ? Math.min(1, Math.max(0, amplitude))
    : aiState === 'SPEAKING'
      ? 0.35 + 0.3 * Math.sin(time * 2.2)
      : 0;
}
export function getGlowStrandIndices(density: number): number[] {
  return density < 6
    ? [0]
    : [0, Math.floor(density / 3), Math.floor((2 * density) / 3)];
}
/** Legacy async entry points delegate to the same live preference source. */
export async function loadThreadAvatarConfig(): Promise<ThreadAvatarConfig> {
  const {threadAvatarPreferences} =
    require('./avatarPreferences') as typeof import('./avatarPreferences');
  await threadAvatarPreferences.hydrate();
  return threadAvatarPreferences.getSnapshot().config;
}
export async function saveThreadAvatarConfig(
  config: ThreadAvatarConfig,
): Promise<void> {
  const {threadAvatarPreferences} =
    require('./avatarPreferences') as typeof import('./avatarPreferences');
  threadAvatarPreferences.updateConfig(config);
  await threadAvatarPreferences.flush();
  const error = threadAvatarPreferences.getSnapshot().error;
  if (error) {
    throw new Error(error);
  }
}
