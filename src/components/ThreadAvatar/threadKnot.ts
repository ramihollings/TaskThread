/**
 * Pure math + config engine for "The Thread" procedural avatar.
 *
 * Deliberately free of React / React Native imports (except AsyncStorage
 * for the persistence helpers at the bottom) so the knot geometry,
 * clamping and state mapping are unit-testable in isolation.
 *
 * Geometry follows the spec's parametric torus-knot equations:
 *   pAngle = knotP * t + strandOffset + (time * 0.5)
 *   qAngle = knotQ * t + (strandOffset * 2) - time
 *   strandOffset = ((strandIndex / density) - 0.5) * 0.35
 *   waveDistortion = sin(t * 6 + time * 3 + strandIndex * 0.2)
 *                    * (baseRadius * 0.4 * dynamicChaos)
 *   r = baseRadius + (tubeRadius + waveDistortion * 0.5) * cos(qAngle)
 *   x = centerX + r * cos(pAngle) + (waveDistortion * sin(t * 3))
 *   y = centerY + r * sin(pAngle) + (waveDistortion * cos(t * 2))
 *
 * `generateStrandPath` is also called from a Reanimated worklet
 * (`useAnimatedProps` in ThreadAvatar.tsx), so it carries a `'worklet'`
 * directive and must stay pure: no closures, no imports beyond Math.
 * The four helpers it (and the worklet) calls — `getStateParams`,
 * `getEffectiveAmplitude`, `getDynamicChaos`, `getPatternDashOffset` —
 * carry the directive too: a worklet calling a non-worklet helper throws
 * "[Worklets] Tried to synchronously call a non-worklet function on the
 * UI thread" on device (react-native-worklets replaces such closure
 * values with a throwing stub). In plain JS the directive is just a
 * string literal and is harmless.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThreadPattern = 'SOLID' | 'DASHED' | 'DATA_STREAM' | 'BRAIDED';
export type ThreadDimension = 'GLOWING_FIBERS' | 'ORIGAMI_RIBBON';
export type ThreadAiState = 'IDLE' | 'LISTENING' | 'THINKING' | 'SPEAKING';

export interface ThreadGeometryPreset {
  p: number;
  q: number;
}

export interface ThreadAvatarConfig {
  /** Number of parallel interwoven strands. Range 4–24, default 12. */
  density: number;
  pattern: ThreadPattern;
  dimension: ThreadDimension;
  /** 0.0 (tightly bound) – 1.0 (loosely flowing). Default 0.12. */
  motionChaos: number;
  geometryPreset: ThreadGeometryPreset;
  baseColor: string;
}

export const DEFAULT_THREAD_AVATAR_CONFIG: ThreadAvatarConfig = {
  density: 12,
  pattern: 'SOLID',
  dimension: 'GLOWING_FIBERS',
  motionChaos: 0.12,
  geometryPreset: {p: 3, q: 5},
  baseColor: '#FFE5B4',
};

export const THREAD_AVATAR_STORAGE_KEY = '@botmind/threadAvatarConfig/v1';

/** Steps per strand (spec: 120–150). 132 keeps the path cheap on Android. */
export const THREAD_KNOT_STEPS = 132;

/** Geometry presets offered in the customization sheet. */
export const GEOMETRY_PRESETS: Array<
  ThreadGeometryPreset & {label: string}
> = [
  {label: '3:5 Signature', p: 3, q: 5},
  {label: '2:3 Trefoil', p: 2, q: 3},
  {label: '4:7 Star', p: 4, q: 7},
];

export const DENSITY_MIN = 4;
export const DENSITY_MAX = 24;
export const CHAOS_MIN = 0;
export const CHAOS_MAX = 1;

const PATTERNS: ThreadPattern[] = ['SOLID', 'DASHED', 'DATA_STREAM', 'BRAIDED'];
const DIMENSIONS: ThreadDimension[] = ['GLOWING_FIBERS', 'ORIGAMI_RIBBON'];

const clampNumber = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
};

/**
 * Merge a partial / untrusted config (e.g. from storage) over the defaults,
 * clamping every numeric field into its documented range.
 */
export function clampThreadAvatarConfig(
  input?: Partial<ThreadAvatarConfig> | null,
): ThreadAvatarConfig {
  const fallback = DEFAULT_THREAD_AVATAR_CONFIG;
  const raw = input ?? {};
  const pattern = PATTERNS.includes(raw.pattern as ThreadPattern)
    ? (raw.pattern as ThreadPattern)
    : fallback.pattern;
  const dimension = DIMENSIONS.includes(raw.dimension as ThreadDimension)
    ? (raw.dimension as ThreadDimension)
    : fallback.dimension;
  const geometryPreset = {
    p: Math.round(
      clampNumber(raw.geometryPreset?.p, 1, 12, fallback.geometryPreset.p),
    ),
    q: Math.round(
      clampNumber(raw.geometryPreset?.q, 1, 12, fallback.geometryPreset.q),
    ),
  };
  const baseColor =
    typeof raw.baseColor === 'string' && raw.baseColor.length > 0
      ? raw.baseColor
      : fallback.baseColor;
  return {
    density: Math.round(
      clampNumber(raw.density, DENSITY_MIN, DENSITY_MAX, fallback.density),
    ),
    pattern,
    dimension,
    motionChaos: clampNumber(
      raw.motionChaos,
      CHAOS_MIN,
      CHAOS_MAX,
      fallback.motionChaos,
    ),
    geometryPreset,
    baseColor,
  };
}

/** dynamicChaos = motionChaos + audioAmplitude * 0.45 (spec), clamped 0–1. */
export function getDynamicChaos(
  config: ThreadAvatarConfig,
  audioAmplitude = 0,
): number {
  'worklet';
  return Math.min(
    1,
    Math.max(0, config.motionChaos + audioAmplitude * 0.45),
  );
}

/**
 * Effective amplitude for a frame. When the app has no live amplitude
 * stream (there is no TTS amplitude callback in the app today) and the
 * avatar is SPEAKING, synthesize a gentle pulse from time so the knot
 * still undulates with speech instead of sitting static. A supplied
 * amplitude always wins.
 */
export function getEffectiveAmplitude(
  aiState: ThreadAiState,
  audioAmplitude: number | undefined,
  time: number,
): number {
  'worklet';
  if (typeof audioAmplitude === 'number' && Number.isFinite(audioAmplitude)) {
    return Math.min(1, Math.max(0, audioAmplitude));
  }
  if (aiState === 'SPEAKING') {
    return 0.35 + 0.3 * Math.sin(time * 2.2);
  }
  return 0;
}

export interface ThreadStateParams {
  /** Rotation-speed multiplier applied to the time advance. */
  rotationSpeed: number;
  /** Multiplier on baseRadius (LISTENING expands +10%). */
  radiusScale: number;
  /** Dash-flow speed multiplier for strokeDashoffset. */
  dashSpeed: number;
}

export function getStateParams(aiState: ThreadAiState): ThreadStateParams {
  'worklet';
  switch (aiState) {
    case 'IDLE':
      return {rotationSpeed: 0.35, radiusScale: 1, dashSpeed: 0.5};
    case 'LISTENING':
      return {rotationSpeed: 0.5, radiusScale: 1.1, dashSpeed: 0.8};
    case 'THINKING':
      return {rotationSpeed: 1.6, radiusScale: 1, dashSpeed: 2.5};
    case 'SPEAKING':
      return {rotationSpeed: 0.9, radiusScale: 1, dashSpeed: 1.2};
    default:
      return {rotationSpeed: 0.35, radiusScale: 1, dashSpeed: 0.5};
  }
}

/** strokeDasharray per pattern (spec). SOLID is a continuous line. */
export function getPatternDash(pattern: ThreadPattern): string | undefined {
  switch (pattern) {
    case 'SOLID':
      return undefined;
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

/**
 * Animated dash offset for a strand at a given time. Flows along the
 * knot; THINKING and DATA_STREAM move fastest, BRAIDED is phase-shifted
 * per strand so neighbouring strands alternate.
 */
export function getPatternDashOffset(
  pattern: ThreadPattern,
  strandIndex: number,
  time: number,
  aiState: ThreadAiState,
): number {
  'worklet';
  const {dashSpeed} = getStateParams(aiState);
  const base = -time * 24 * dashSpeed;
  if (pattern === 'BRAIDED') {
    return base + strandIndex * 7;
  }
  if (pattern === 'DATA_STREAM') {
    return base * 1.6;
  }
  return base;
}

export interface StrandStroke {
  strokeWidth: number;
  strokeLinecap: 'round' | 'butt';
  strokeOpacity: number;
}

/**
 * Computes a 3D depth-shaded hex color for a given strand so interwoven
 * fibers and folded origami ribbons exhibit physical depth (deep warm
 * bronze in under-passing strands, warm champagne in mid-layers, and
 * incandescent ivory on top-lit strands — matching the reference sheet).
 */
export function getStrandDepthColor(
  baseColor: string,
  strandIndex: number,
  density: number,
  dimension: ThreadDimension = 'GLOWING_FIBERS',
): string {
  const safeDensity = Math.max(1, density);
  // Parse #RRGGBB if possible; fall back to default champagne RGB (255, 229, 180).
  const clean = baseColor.replace('#', '').trim();
  let r = 255;
  let g = 229;
  let b = 180;
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
  }

  if (dimension === 'ORIGAMI_RIBBON') {
    // Faceted Origami Ribbon: discrete 3-step bevel shading across planes
    // (sunlit ivory facet -> warm brushed champagne -> deep folded bronze).
    const facetScales = [0.62, 0.86, 1.06];
    const scale = facetScales[strandIndex % facetScales.length];
    const nr = Math.min(255, Math.max(0, Math.round(r * scale)));
    const ng = Math.min(255, Math.max(0, Math.round(g * scale)));
    const nb = Math.min(255, Math.max(0, Math.round(b * scale)));
    return (
      '#' +
      [nr, ng, nb].map(v => v.toString(16).padStart(2, '0')).join('')
    );
  }

  // GLOWING_FIBERS: smooth sinusoidal 3D depth shading from deep bronze
  // shadow (0.52x) through base champagne (1.0x) to bright specular (1.12x).
  const depth =
    (Math.sin((strandIndex / safeDensity) * Math.PI * 2 - Math.PI / 3) + 1) /
    2;
  const scale = 0.52 + depth * 0.56;
  const specularBoost = depth > 0.78 ? Math.round((depth - 0.78) * 110) : 0;
  const nr = Math.min(255, Math.max(0, Math.round(r * scale + specularBoost)));
  const ng = Math.min(255, Math.max(0, Math.round(g * scale + specularBoost)));
  const nb = Math.min(255, Math.max(0, Math.round(b * scale + specularBoost)));
  return (
    '#' + [nr, ng, nb].map(v => v.toString(16).padStart(2, '0')).join('')
  );
}

/** Stroke style per dimension (spec). Opacity varies per strand for fibers. */
export function getStrandStroke(
  config: ThreadAvatarConfig,
  strandIndex: number,
): StrandStroke {
  if (config.dimension === 'ORIGAMI_RIBBON') {
    return {
      strokeWidth: (24 / config.density) * 2.2,
      strokeLinecap: 'butt',
      strokeOpacity: 0.85,
    };
  }
  // GLOWING_FIBERS: thin rounded strokes, sine-varying opacity 0.3–1.0.
  const phase = (Math.sin(strandIndex * 0.9) + 1) / 2;
  return {
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeOpacity: 0.3 + 0.7 * phase,
  };
}

/** Glow strands: 2–3 background paths, wide + faint, no blur filters. */
export const GLOW_STRAND_WIDTH = 8;
export const GLOW_STRAND_OPACITY = 0.15;

export interface GenerateStrandOptions {
  audioAmplitude?: number;
  aiState?: ThreadAiState;
}

/**
 * SVG path data for one strand of the torus knot at a given time.
 * Deterministic: same config + strand + time + size always yields the
 * same string. `time` is already state-scaled by the caller (rotation
 * speed is applied when advancing time, not here).
 */
export function generateStrandPath(
  config: ThreadAvatarConfig,
  strandIndex: number,
  time: number,
  size: number,
  options: GenerateStrandOptions = {},
): string {
  'worklet';
  const aiState = options.aiState ?? 'IDLE';
  const {radiusScale} = getStateParams(aiState);
  const amplitude = getEffectiveAmplitude(aiState, options.audioAmplitude, time);
  const dynamicChaos = getDynamicChaos(config, amplitude);
  const density = config.density;
  const {p: knotP, q: knotQ} = config.geometryPreset;

  const center = size / 2;
  // LISTENING breathes gently on top of its +10% expansion.
  const breathing =
    aiState === 'LISTENING' ? 1 + 0.03 * Math.sin(time * 1.5) : 1;
  const baseRadius = size * 0.32 * radiusScale * breathing;
  const tubeRadius = size * 0.1;
  const strandOffset = (strandIndex / density - 0.5) * 0.35;

  const steps = THREAD_KNOT_STEPS;
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const pAngle = knotP * t + strandOffset + time * 0.5;
    const qAngle = knotQ * t + strandOffset * 2 - time;
    const waveDistortion =
      Math.sin(t * 6 + time * 3 + strandIndex * 0.2) *
      (baseRadius * 0.4 * dynamicChaos);
    const r =
      baseRadius + (tubeRadius + waveDistortion * 0.5) * Math.cos(qAngle);
    const x =
      center + r * Math.cos(pAngle) + waveDistortion * Math.sin(t * 3);
    const y =
      center + r * Math.sin(pAngle) + waveDistortion * Math.cos(t * 2);
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`;
  }
  return d + 'Z';
}

/** Indices of the strands reused as background glow paths (2–3 of them). */
export function getGlowStrandIndices(density: number): number[] {
  if (density < 6) {
    return [0];
  }
  return [0, Math.floor(density / 3), Math.floor((2 * density) / 3)];
}

// --- Persistence (AsyncStorage, the app's existing storage) ---------------

export async function loadThreadAvatarConfig(): Promise<ThreadAvatarConfig> {
  try {
    const raw = await AsyncStorage.getItem(THREAD_AVATAR_STORAGE_KEY);
    if (!raw) {
      return {...DEFAULT_THREAD_AVATAR_CONFIG};
    }
    return clampThreadAvatarConfig(JSON.parse(raw) as Partial<ThreadAvatarConfig>);
  } catch {
    return {...DEFAULT_THREAD_AVATAR_CONFIG};
  }
}

export async function saveThreadAvatarConfig(
  config: ThreadAvatarConfig,
): Promise<void> {
  await AsyncStorage.setItem(
    THREAD_AVATAR_STORAGE_KEY,
    JSON.stringify(clampThreadAvatarConfig(config)),
  );
}
