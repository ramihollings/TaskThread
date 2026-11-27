/** Static, depth-layered geometry, surface texture shaders, and UI-thread sentient soul integrator. */
export type ThreadPattern = 'SOLID' | 'DASHED' | 'DATA_STREAM' | 'BRAIDED';
export type ThreadDimension = 'GLOWING_FIBERS' | 'ORIGAMI_RIBBON';
export type ThreadMaterial = 'LUMINOUS' | 'BRUSHED' | 'SATIN';
export type ThreadPersonality = 'CURIOUS' | 'PLAYFUL' | 'ZEN' | 'ENERGETIC';
export type ThreadEyeStyle =
  'EXPRESSIVE_PAIR' | 'SOUL_IRIS' | 'STAR_CORE' | 'MINIMAL_VOID';
export type ThreadTexture =
  | 'LIQUID_GLASS'
  | 'SILK_WEAVE'
  | 'STARDUST_GRAIN'
  | 'BRUSHED_ALLOY'
  | 'BIO_PLASMA';
/** 0 = none, 1 = pet/happy squint, 2 = celebratory 360 spin-hop, 3 = curious head-tilt + double-blink */
export type ThreadEmoteCode = 0 | 1 | 2 | 3;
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
  personality?: ThreadPersonality;
  eyeStyle?: ThreadEyeStyle;
  texture?: ThreadTexture;
  textureIntensity?: number;
  accentColor?: string;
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
  personality: 'CURIOUS',
  eyeStyle: 'EXPRESSIVE_PAIR',
  texture: 'LIQUID_GLASS',
  textureIntensity: 0.72,
  accentColor: '#38BDF8',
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
  {label: 'Crown rosette', p: 5, q: 8},
  {label: 'Infinity halo', p: 3, q: 4},
];
export const THREAD_PALETTES = [
  {label: 'Supr Cobalt', color: '#1456F0'},
  {label: 'Biolume Cyan', color: '#38BDF8'},
  {label: 'Nebula Violet', color: '#8B5CF6'},
  {label: 'Rose Quartz', color: '#F472B6'},
  {label: 'Emerald Pulse', color: '#34D399'},
  {label: 'Solar Amber', color: '#FBBF24'},
  {label: 'Champagne', color: '#FFE5B4'},
  {label: 'Pearl', color: '#E9E5DF'},
  {label: 'Copper', color: '#E8AE8B'},
  {label: 'Sage', color: '#B9D4BC'},
  {label: 'Glacier', color: '#B7DDF2'},
  {label: 'Lavender', color: '#D7C3F1'},
];
export const THREAD_ACCENT_PALETTES = [
  {label: 'Cyan Spark', color: '#38BDF8'},
  {label: 'Cobalt Core', color: '#1456F0'},
  {label: 'Violet Aura', color: '#8B5CF6'},
  {label: 'Rose Prism', color: '#F472B6'},
  {label: 'Solar Gold', color: '#FBBF24'},
  {label: 'Mint Biolume', color: '#34D399'},
  {label: 'Ivory Pearl', color: '#FFF8EB'},
];
export const THREAD_STYLE_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
  config: Partial<ThreadAvatarConfig>;
}> = [
  {
    id: 'muse-sprite',
    label: 'Muse twin-sprite',
    description:
      'Playful twin light-eyes, spun silk micro-weave, and joyful spin-hops.',
    config: {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      baseColor: '#1456F0',
      accentColor: '#38BDF8',
      personality: 'PLAYFUL',
      eyeStyle: 'EXPRESSIVE_PAIR',
      texture: 'SILK_WEAVE',
      textureIntensity: 0.88,
      pattern: 'BRAIDED',
      material: 'LUMINOUS',
      density: 18,
      glow: 0.82,
      strandWidth: 0.95,
      depth: 0.84,
      motionSpeed: 1.05,
      motionChaos: 0.38,
    },
  },
  {
    id: 'supr-plasma',
    label: 'Supr living plasma',
    description:
      'Electric cobalt bio-plasma tendrils, hyper-synaptic gaze, and violet rim.',
    config: {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      baseColor: '#1456F0',
      accentColor: '#8B5CF6',
      personality: 'ENERGETIC',
      eyeStyle: 'EXPRESSIVE_PAIR',
      texture: 'BIO_PLASMA',
      textureIntensity: 0.9,
      pattern: 'DATA_STREAM',
      material: 'LUMINOUS',
      density: 18,
      glow: 0.88,
      strandWidth: 0.88,
      depth: 0.84,
      motionSpeed: 1.15,
      motionChaos: 0.42,
    },
  },
  {
    id: 'stardust-oracle',
    label: 'Stardust oracle',
    description:
      'Celestial 4-point nova core dusted in sparkling diamond grain.',
    config: {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      baseColor: '#8B5CF6',
      accentColor: '#F472B6',
      personality: 'CURIOUS',
      eyeStyle: 'STAR_CORE',
      texture: 'STARDUST_GRAIN',
      textureIntensity: 0.92,
      geometryPreset: {p: 5, q: 8},
      density: 16,
      glow: 0.8,
      strandWidth: 0.85,
      depth: 0.86,
      motionSpeed: 0.85,
      motionChaos: 0.3,
    },
  },
  {
    id: 'supr-origami',
    label: 'Cobalt origami',
    description:
      'Sculpted liquid-glass ribbons with caustic highlights and living iris.',
    config: {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      baseColor: '#4378F3',
      accentColor: '#38BDF8',
      personality: 'CURIOUS',
      eyeStyle: 'SOUL_IRIS',
      texture: 'LIQUID_GLASS',
      textureIntensity: 0.85,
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
    description: 'Fine luminous fibers, expressive eyes and curious poise.',
    config: {...DEFAULT_THREAD_AVATAR_CONFIG},
  },
  {
    id: 'silk',
    label: 'Pearl silk',
    description: 'Soft spun-silk strands with serene Zen breathing.',
    config: {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      baseColor: '#E9E5DF',
      accentColor: '#FFF8EB',
      personality: 'ZEN',
      eyeStyle: 'EXPRESSIVE_PAIR',
      texture: 'SILK_WEAVE',
      textureIntensity: 0.82,
      material: 'SATIN',
      density: 20,
      glow: 0.22,
      strandWidth: 0.72,
      motionSpeed: 0.45,
    },
  },
  {
    id: 'ribbon',
    label: 'Folded champagne',
    description: 'Sculpted anodized alloy ribbons with brushed ivory ridges.',
    config: {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      dimension: 'ORIGAMI_RIBBON',
      material: 'BRUSHED',
      texture: 'BRUSHED_ALLOY',
      textureIntensity: 0.85,
      accentColor: '#FFF8EB',
      density: 6,
      strandWidth: 1.1,
      depth: 0.9,
      glow: 0.16,
    },
  },
  {
    id: 'signal',
    label: 'Glacier signal',
    description: 'A flowing liquid-glass weave with cool bioluminescent glow.',
    config: {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      baseColor: '#B7DDF2',
      accentColor: '#38BDF8',
      texture: 'LIQUID_GLASS',
      pattern: 'DATA_STREAM',
      density: 12,
      motionSpeed: 1.1,
      motionChaos: 0.3,
    },
  },
  {
    id: 'flow',
    label: 'Open flow',
    description: 'A playful looser trefoil with room to breathe and bounce.',
    config: {
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      personality: 'PLAYFUL',
      texture: 'SILK_WEAVE',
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

const isHexColor = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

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
    baseColor: isHexColor(raw.baseColor) ? raw.baseColor : fallback.baseColor,
    material: (['LUMINOUS', 'BRUSHED', 'SATIN'] as ThreadMaterial[]).includes(
      raw.material as ThreadMaterial,
    )
      ? raw.material!
      : fallback.material,
    motionSpeed: bounded(raw.motionSpeed, 0, 2, fallback.motionSpeed),
    glow: bounded(raw.glow, 0, 1, fallback.glow),
    strandWidth: bounded(raw.strandWidth, 0.4, 2, fallback.strandWidth),
    depth: bounded(raw.depth, 0, 1, fallback.depth),
    personality: (
      ['CURIOUS', 'PLAYFUL', 'ZEN', 'ENERGETIC'] as ThreadPersonality[]
    ).includes(raw.personality as ThreadPersonality)
      ? raw.personality!
      : fallback.personality,
    eyeStyle: (
      [
        'EXPRESSIVE_PAIR',
        'SOUL_IRIS',
        'STAR_CORE',
        'MINIMAL_VOID',
      ] as ThreadEyeStyle[]
    ).includes(raw.eyeStyle as ThreadEyeStyle)
      ? raw.eyeStyle!
      : fallback.eyeStyle,
    texture: (
      [
        'LIQUID_GLASS',
        'SILK_WEAVE',
        'STARDUST_GRAIN',
        'BRUSHED_ALLOY',
        'BIO_PLASMA',
      ] as ThreadTexture[]
    ).includes(raw.texture as ThreadTexture)
      ? raw.texture!
      : fallback.texture,
    textureIntensity: bounded(
      raw.textureIntensity,
      0,
      1,
      fallback.textureIntensity,
    ),
    accentColor: isHexColor(raw.accentColor)
      ? raw.accentColor
      : fallback.accentColor,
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
/**
 * Surface micro-texture dash patterns. Every period (4, 42, 14, 16, 24)
 * divides 336 evenly so animated surface grain wraps with zero seam.
 */
export interface ThreadTextureSpec {
  dashArray: string;
  widthScale: number;
  opacity: number;
  specularBoost: number;
  counterFlow: boolean;
}
export function getTextureOverlaySpec(
  texture: ThreadTexture,
  intensity: number,
  layerDepth: number,
): ThreadTextureSpec {
  const amt = Math.max(0, Math.min(1, intensity));
  const frontBias = 0.45 + layerDepth * 0.55;
  switch (texture) {
    case 'SILK_WEAVE':
      return {
        dashArray: '2, 2',
        widthScale: 0.68,
        opacity: amt * 0.52 * frontBias,
        specularBoost: 0.22,
        counterFlow: false,
      };
    case 'STARDUST_GRAIN':
      return {
        dashArray: '1, 6, 2, 5',
        widthScale: 0.62,
        opacity: amt * 0.85 * frontBias,
        specularBoost: 0.55,
        counterFlow: true,
      };
    case 'BRUSHED_ALLOY':
      return {
        dashArray: '10, 2, 2, 2',
        widthScale: 0.46,
        opacity: amt * 0.62 * frontBias,
        specularBoost: 0.48,
        counterFlow: false,
      };
    case 'BIO_PLASMA':
      return {
        dashArray: '4, 8, 2, 10',
        widthScale: 0.82,
        opacity: amt * 0.72 * frontBias,
        specularBoost: 0.42,
        counterFlow: true,
      };
    case 'LIQUID_GLASS':
    default:
      return {
        dashArray: '20, 8, 4, 10',
        widthScale: 0.34,
        opacity: amt * 0.68 * frontBias,
        specularBoost: 0.62,
        counterFlow: false,
      };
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

/** Seamless 336-periodic offset for surface texture grain overlays. */
export function getTextureDashOffset(
  strandIndex: number,
  flowPhase: number,
  counterFlow: boolean,
): number {
  'worklet';
  return (counterFlow ? flowPhase : -flowPhase) + strandIndex * 6;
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
  /** Eyelid openness: 1 = open, 0.06 = closed blink */
  blinkOpen: number;
  /** 0 = calm oval, 1 = beaming happy crescent (^ ^) */
  happySquint: number;
  /** Expressive head-tilt angle in degrees (-18..+18) */
  headTilt: number;
  /** Celebratory spin offset (0..360) and angular velocity */
  emoteSpin: number;
  spinVelocity: number;
  /** Pupil / eye dilation factor (0.85..1.22) */
  pupilScale: number;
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
  blinkOpen: 1,
  happySquint: 0,
  headTilt: 0,
  emoteSpin: 0,
  spinVelocity: 0,
  pupilScale: 1,
};

/**
 * Autonomous UI-thread bio-simulation giving ThreadAvatar rich character & life:
 * - Personality-tuned Golden-Ratio Lissajous levitation & head-tilts
 * - Natural eyelid blinking + spontaneous inquisitive double-blinks
 * - Joyful crescent eye-squints (`^ ^`), celebratory 360° spin-hops, and pupil dilation
 * - Counter-streaming synaptic comets & tactile poke/pet ripples
 */
export function advanceThreadSoul(
  current: ThreadSoulState,
  deltaSeconds: number,
  aiState: ThreadAiState,
  motionSpeed: number,
  pokeImpulse: number,
  personality: ThreadPersonality = 'CURIOUS',
  emoteCode: number = 0,
): ThreadSoulState {
  'worklet';
  const dt = Number.isFinite(deltaSeconds)
    ? Math.min(0.05, Math.max(0, deltaSeconds))
    : 0;
  const validImpulse = Number.isFinite(pokeImpulse) ? pokeImpulse : 0;
  if (dt === 0) {
    if (validImpulse > current.pokePulse || emoteCode > 0) {
      return {
        ...current,
        pokePulse: Math.min(
          1,
          Math.max(current.pokePulse, validImpulse, emoteCode > 0 ? 0.95 : 0),
        ),
        spinVelocity: emoteCode === 2 ? 540 : current.spinVelocity,
      };
    }
    return current;
  }

  const isPlayful = personality === 'PLAYFUL';
  const isZen = personality === 'ZEN';
  const isEnergetic = personality === 'ENERGETIC';
  const isCurious = personality === 'CURIOUS';

  const tempoMult = isZen ? 0.62 : isPlayful ? 1.24 : isEnergetic ? 1.48 : 1.0;
  const driftMult = isZen ? 0.72 : isPlayful ? 1.28 : isEnergetic ? 0.96 : 1.04;
  const gazeMult = isZen ? 0.55 : isEnergetic ? 1.22 : 1.06;
  const tiltAmp = isZen ? 4.5 : isPlayful ? 15.5 : isCurious ? 14 : 10;
  const blinkFreq = isZen ? 0.15 : isPlayful ? 0.27 : isEnergetic ? 0.31 : 0.23;

  const speedScale = Math.max(0.25, Math.min(2, motionSpeed)) * tempoMult;
  const t = (current.bioTime + dt * speedScale) % 3600;

  // Non-repeating Golden-Ratio Lissajous levitation + playful figure-8 bounce
  const targetDriftX =
    (Math.sin(t * 0.73) * 0.65 + Math.cos(t * 1.61) * 0.35) * driftMult;
  const targetDriftY =
    (Math.cos(t * 1.18) * 0.68 +
      Math.sin(t * 2.09) * 0.32 -
      (isPlayful ? Math.abs(Math.sin(t * 1.9)) * 0.22 : 0)) *
    driftMult;

  // Spontaneous curiosity waves & state-aware gaze saccades
  const rawSpark = Math.max(0, Math.sin(t * 0.62) * Math.sin(t * 1.43 + 0.9));
  const idleCuriosity = rawSpark * rawSpark * (isCurious ? 0.95 : 0.75);

  let targetGazeX = 0;
  let targetGazeY = 0;
  let targetCuriosity = idleCuriosity;
  let targetPupil = 1;
  let targetTilt = Math.sin(t * 0.68) * (tiltAmp * 0.45);

  if (aiState === 'LISTENING') {
    targetGazeX = Math.sin(t * 0.9) * 0.16;
    targetGazeY = -0.1 + Math.cos(t * 1.2) * 0.08;
    targetCuriosity = 0.72;
    targetPupil = 1.18;
    targetTilt = Math.sin(t * 0.95) * 9;
  } else if (aiState === 'THINKING') {
    targetGazeX = Math.sin(t * 2.45) * 0.74;
    targetGazeY = -0.32 + Math.cos(t * 1.85) * 0.28;
    targetCuriosity = 1;
    targetPupil = 0.9;
    targetTilt = -11 + Math.cos(t * 1.4) * 7;
  } else if (aiState === 'SPEAKING') {
    targetGazeX = Math.sin(t * 1.35) * 0.28;
    targetGazeY = Math.sin(t * 2.65) * 0.22;
    targetCuriosity = 0.8;
    targetPupil = 1.08 + Math.sin(t * 5.2) * 0.08;
    targetTilt = Math.sin(t * 2.1) * 8;
  } else if (aiState === 'ERROR') {
    targetGazeX = Math.sin(t * 4.5) * 0.18;
    targetGazeY = 0.18;
    targetCuriosity = 0.2;
    targetPupil = 0.88;
    targetTilt = Math.sin(t * 5.5) * 10;
  } else {
    const saccadeX =
      Math.sin(t * 0.47) +
      0.62 * Math.sin(t * 1.31 + 1.7) +
      0.34 * Math.cos(t * 2.83);
    const saccadeY =
      Math.cos(t * 0.53) +
      0.55 * Math.sin(t * 1.49 + 0.6) +
      0.28 * Math.sin(t * 2.61);
    targetGazeX = Math.max(-0.92, Math.min(0.92, saccadeX * 0.48 * gazeMult));
    targetGazeY = Math.max(-0.82, Math.min(0.82, saccadeY * 0.42 * gazeMult));
    targetPupil = 1 + idleCuriosity * 0.16;
    targetTilt += targetGazeX * (tiltAmp * 0.65);
  }

  // Triggered poke / studio emote reactions
  const decayedPoke = current.pokePulse * Math.exp(-dt / 0.72);
  const impulseBoost = Math.max(validImpulse, emoteCode > 0 ? 1 : 0);
  const pokePulse = Math.min(1, Math.max(decayedPoke, impulseBoost));

  if (emoteCode === 3) {
    targetTilt = 16;
    targetCuriosity = 1;
    targetPupil = 1.2;
  }

  // Celebratory spin-hop velocity (triggered by emoteCode === 2 or playful poke)
  let spinVelocity = current.spinVelocity * Math.exp(-dt / 0.42);
  if (emoteCode === 2 || (isPlayful && validImpulse > 0.5)) {
    spinVelocity = 560;
  }
  const emoteSpin = (current.emoteSpin + spinVelocity * dt) % 360;

  // Natural eyelid blink + spontaneous inquisitive double-blink
  const blinkPhase = (t * blinkFreq) % 1;
  const doubleBlinkGate = Math.sin(t * 0.37 + 1.1);
  let targetBlink = 1;
  if (blinkPhase < 0.042) {
    targetBlink = 1 - 0.94 * Math.sin((blinkPhase / 0.042) * Math.PI);
  } else if (
    (isCurious || isPlayful || emoteCode === 3) &&
    doubleBlinkGate > 0.1 &&
    blinkPhase >= 0.062 &&
    blinkPhase < 0.1
  ) {
    targetBlink = 1 - 0.92 * Math.sin(((blinkPhase - 0.062) / 0.038) * Math.PI);
  }

  // Joyful crescent squint (^ ^) when petted, speaking warmly, or playfully delighted
  const playfulJoyWave = isPlayful
    ? Math.max(0, Math.sin(t * 0.51 - 0.4) * Math.sin(t * 1.17)) * 0.55
    : 0;
  const targetSquint = Math.min(
    1,
    Math.max(
      pokePulse * 0.96,
      playfulJoyWave,
      aiState === 'SPEAKING' ? 0.24 : 0,
    ),
  );

  const easeDrift = 1 - Math.exp(-dt / 0.42);
  const easeGaze = 1 - Math.exp(-dt / 0.19);
  const easeCuriosity = 1 - Math.exp(-dt / 0.26);
  const easeFast = 1 - Math.exp(-dt / 0.055);
  const easeSquint = 1 - Math.exp(-dt / 0.16);

  const curiosity =
    current.curiosity + (targetCuriosity - current.curiosity) * easeCuriosity;
  const cometSpeed = (44 + curiosity * 96 + pokePulse * 175) * speedScale;
  const irisBase = aiState === 'THINKING' ? -82 : -26;
  const irisSpeed = (irisBase - curiosity * 38 - pokePulse * 120) * speedScale;

  const wiggleTilt =
    pokePulse > 0.12 ? Math.sin(pokePulse * Math.PI * 4) * 12 * pokePulse : 0;

  return {
    bioTime: t,
    driftX: current.driftX + (targetDriftX - current.driftX) * easeDrift,
    driftY:
      current.driftY +
      (targetDriftY - pokePulse * 0.35 - current.driftY) * easeDrift,
    gazeX: current.gazeX + (targetGazeX - current.gazeX) * easeGaze,
    gazeY: current.gazeY + (targetGazeY - current.gazeY) * easeGaze,
    curiosity,
    cometPhase: (current.cometPhase + cometSpeed * dt) % 336,
    irisPhase: (((current.irisPhase + irisSpeed * dt) % 360) + 360) % 360,
    pokePulse,
    blinkOpen: current.blinkOpen + (targetBlink - current.blinkOpen) * easeFast,
    happySquint:
      current.happySquint + (targetSquint - current.happySquint) * easeSquint,
    headTilt:
      current.headTilt +
      (targetTilt + wiggleTilt - current.headTilt) * easeGaze,
    emoteSpin,
    spinVelocity,
    pupilScale:
      current.pupilScale +
      (targetPupil + pokePulse * 0.14 - current.pupilScale) * easeCuriosity,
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
 * Computes polychromatic dual-tone dichroic stops blending `baseColor`,
 * user-selected `accentColor`, and harmonic counter-rims.
 */
export function iridescentThreadStop(
  color: string,
  brightness: number,
  accentMix = 0,
  counterMix = 0,
  accentColor?: string,
): string {
  const safeBase = clampThreadAvatarConfig({baseColor: color}).baseColor;
  const safeAccent = isHexColor(accentColor) ? accentColor : '#60E8FF';
  const rgb = [1, 3, 5].map(offset =>
    parseInt(safeBase.slice(offset, offset + 2), 16),
  );
  const accentRgb = [1, 3, 5].map(offset =>
    Math.min(
      255,
      Math.round(parseInt(safeAccent.slice(offset, offset + 2), 16) * 1.08),
    ),
  );
  // Complementary aurora counter-rim shifted smoothly from accentColor
  const counterRgb = [
    Math.min(255, Math.round(accentRgb[2] * 0.65 + 75)),
    Math.min(255, Math.round(accentRgb[0] * 0.45 + 55)),
    Math.min(255, Math.round(accentRgb[1] * 0.8 + 90)),
  ];
  const mixTotal = Math.min(1, Math.max(0, accentMix + counterMix));
  const baseWeight = 1 - mixTotal;
  return (
    '#' +
    rgb
      .map((value, index) => {
        const blended =
          value * brightness * baseWeight +
          accentRgb[index] * accentMix +
          counterRgb[index] * counterMix;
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
