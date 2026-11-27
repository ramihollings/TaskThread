/**
 * Living Sentient ThreadAvatar (`src/components/ThreadAvatar/ThreadAvatar.tsx`)
 *
 * Precomputed depth-layered Catmull-Rom 3D torus knot brought to life with a
 * 60–120fps UI-thread character soul (`advanceThreadSoul`) and physical SVG
 * surface textures:
 * - Personality temperaments (`CURIOUS`, `PLAYFUL`, `ZEN`, `ENERGETIC`)
 * - Natural eyelid blinking, inquisitive double-blinks, asymmetric thinking
 *   squints, and beaming happy crescent eyes (`^ ^`) when petted
 * - 4 selectable Soul/Eye styles (`EXPRESSIVE_PAIR`, `SOUL_IRIS`, `STAR_CORE`, `MINIMAL_VOID`)
 * - 5 physical surface textures (`LIQUID_GLASS`, `SILK_WEAVE`, `STARDUST_GRAIN`,
 *   `BRUSHED_ALLOY`, `BIO_PLASMA`) + dual-tone dichroic color pairing
 * - Tactile touch/poke shockwave ripples & celebratory 360° spin-hops
 *
 * Zero per-frame path (`d`) regeneration — every frame mutates only transforms,
 * opacities, and dash offsets on the Reanimated UI thread.
 */
import * as React from 'react';
import {
  AccessibilityInfo,
  AppState,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {NavigationContext} from '@react-navigation/native';
import Reanimated, {
  useAnimatedProps,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
  type FrameInfo,
} from 'react-native-reanimated';
import {L10nContext} from '../../utils';
import en from '../../locales/en.json';
import {
  advanceThreadMotion,
  advanceThreadSoul,
  buildThreadGeometry,
  clampThreadAvatarConfig,
  getPatternDash,
  getPatternDashOffset,
  getStrandStroke,
  getTextureDashOffset,
  getTextureOverlaySpec,
  getThreadMotionTarget,
  iridescentThreadStop,
  DEFAULT_THREAD_AVATAR_CONFIG,
  INITIAL_THREAD_MOTION,
  INITIAL_THREAD_SOUL,
  shadeThreadColor,
  THREAD_VIEWBOX_SIZE,
  type ThreadAiState,
  type ThreadAvatarConfig,
  type ThreadEmoteCode,
  type ThreadGeometryLayer,
  type ThreadMotion,
  type ThreadPersonality,
  type ThreadSoulState,
  type ResolvedThreadAvatarConfig,
} from './threadKnot';
import {
  threadAvatarPreferences,
  useThreadAvatarConfig,
} from './avatarPreferences';

const AnimatedPath = Reanimated.createAnimatedComponent(Path);

const DepthLayer = React.memo(
  ({
    layer,
    index,
    config,
    gradientId,
    motion,
  }: {
    layer: ThreadGeometryLayer;
    index: number;
    config: ResolvedThreadAvatarConfig;
    gradientId: string;
    motion: SharedValue<ThreadMotion>;
  }) => {
    const stroke = getStrandStroke(config);
    const {
      pattern,
      dimension,
      baseColor,
      accentColor,
      texture,
      textureIntensity,
    } = config;

    const texSpec = getTextureOverlaySpec(
      texture,
      textureIntensity,
      layer.depth,
    );
    const counterFlow = texSpec.counterFlow;

    const animatedProps = useAnimatedProps<{strokeDashoffset: number}>(() =>
      pattern === 'SOLID'
        ? {}
        : {
            strokeDashoffset: getPatternDashOffset(
              pattern,
              index,
              motion.value.flowPhase,
            ),
          },
    );

    const textureAnimatedProps = useAnimatedProps<{strokeDashoffset: number}>(
      () => ({
        strokeDashoffset: getTextureDashOffset(
          index,
          motion.value.flowPhase,
          counterFlow,
        ),
      }),
    );

    const textureTint =
      texture === 'LIQUID_GLASS'
        ? '#FFFFFF'
        : texture === 'SILK_WEAVE'
          ? shadeThreadColor(baseColor, 1.15, 0.55)
          : iridescentThreadStop(
              baseColor,
              1.25,
              texSpec.specularBoost,
              0.08,
              accentColor,
            );

    const showTexture = textureIntensity > 0.05 && texSpec.opacity > 0.02;
    const ribbon = dimension === 'ORIGAMI_RIBBON';

    if (ribbon) {
      return (
        <>
          <Path
            testID={`thread-ribbon-facet-${index}`}
            d={layer.surfaceD}
            fill={`url(#${gradientId}-${index})`}
            stroke={shadeThreadColor(baseColor, 0.25 + layer.depth * 0.35)}
            strokeWidth={0.36}
            strokeLinejoin="round"
          />
          {layer.edgeD ? (
            <Path
              d={layer.edgeD}
              fill="none"
              stroke={textureTint}
              strokeWidth={0.42 + textureIntensity * 0.35}
              strokeOpacity={0.28 + layer.depth * 0.44 * textureIntensity}
              strokeLinecap="round"
            />
          ) : null}
          {showTexture ? (
            <AnimatedPath
              d={layer.d}
              fill="none"
              stroke={textureTint}
              strokeWidth={Math.max(
                0.35,
                stroke.strokeWidth * texSpec.widthScale * 0.55,
              )}
              strokeOpacity={texSpec.opacity * 0.72}
              strokeLinecap="round"
              strokeDasharray={texSpec.dashArray}
              animatedProps={textureAnimatedProps}
            />
          ) : null}
          {pattern !== 'SOLID' ? (
            <AnimatedPath
              d={layer.d}
              fill="none"
              stroke={iridescentThreadStop(
                baseColor,
                1.18,
                0.48,
                0,
                accentColor,
              )}
              strokeWidth={stroke.strokeWidth * 0.68}
              strokeOpacity={0.85}
              strokeDasharray={getPatternDash(pattern)}
              animatedProps={animatedProps}
            />
          ) : null}
        </>
      );
    }

    return (
      <>
        {/* Cord relief under-shadow gives crossing fibers physical separation */}
        <Path
          d={layer.d}
          fill="none"
          stroke={shadeThreadColor(baseColor, 0.14 + layer.depth * 0.14)}
          strokeWidth={stroke.strokeWidth + 0.16}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <AnimatedPath
          testID={`thread-depth-layer-${index}`}
          d={layer.d}
          fill="none"
          stroke={`url(#${gradientId}-${index})`}
          strokeWidth={stroke.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity={stroke.strokeOpacity}
          strokeDasharray={getPatternDash(pattern)}
          strokeDashoffset={pattern === 'BRAIDED' ? index * 7 : 0}
          animatedProps={animatedProps}
        />
        {/* Physical micro-texture shader layer (Silk Weave / Liquid Glass / Stardust / Alloy / Plasma) */}
        {showTexture ? (
          <AnimatedPath
            d={layer.d}
            fill="none"
            stroke={textureTint}
            strokeWidth={Math.max(
              0.16,
              stroke.strokeWidth * texSpec.widthScale,
            )}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={texSpec.opacity}
            strokeDasharray={texSpec.dashArray}
            animatedProps={textureAnimatedProps}
          />
        ) : null}
      </>
    );
  },
);

const SynapticComets = React.memo(
  ({
    glowD,
    baseColor,
    accentColor,
    glow,
    soul,
  }: {
    glowD: string;
    baseColor: string;
    accentColor: string;
    glow: number;
    soul: SharedValue<ThreadSoulState>;
  }) => {
    const primaryCometProps = useAnimatedProps<{strokeDashoffset: number}>(
      () => ({
        strokeDashoffset: -soul.value.cometPhase,
      }),
    );
    const counterCometProps = useAnimatedProps<{strokeDashoffset: number}>(
      () => ({
        strokeDashoffset: soul.value.cometPhase * 1.5 + 84,
      }),
    );
    const primaryCrest = iridescentThreadStop(
      baseColor,
      1.25,
      0.72,
      0,
      accentColor,
    );
    const counterTail = iridescentThreadStop(
      baseColor,
      1.1,
      0.12,
      0.62,
      accentColor,
    );

    return (
      <>
        <AnimatedPath
          d={glowD}
          fill="none"
          stroke={primaryCrest}
          strokeWidth={1.15 + glow * 0.92}
          strokeOpacity={0.34 + glow * 0.46}
          strokeLinecap="round"
          strokeDasharray="22, 146"
          animatedProps={primaryCometProps}
        />
        <AnimatedPath
          d={glowD}
          fill="none"
          stroke={counterTail}
          strokeWidth={0.95 + glow * 0.65}
          strokeOpacity={0.26 + glow * 0.38}
          strokeLinecap="round"
          strokeDasharray="12, 156"
          animatedProps={counterCometProps}
        />
      </>
    );
  },
);

export interface ThreadEmoteTrigger {
  id: number;
  code: ThreadEmoteCode;
}

export interface ThreadAvatarProps {
  size?: number;
  /** Explicit appearance for a preview; otherwise follows shared preferences. */
  config?: ThreadAvatarConfig;
  aiState?: ThreadAiState;
  audioAmplitude?: number;
  /** Optional external emote trigger (e.g. customization studio Pet / Spin / Tilt buttons). */
  emoteSignal?: ThreadEmoteTrigger;
  /** Pauses explicitly. Small avatars below 64dp are always static. */
  paused?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  testID?: string;
}

export const ThreadAvatar: React.FC<ThreadAvatarProps> = ({
  size = 96,
  config: configProp,
  aiState = 'IDLE',
  audioAmplitude,
  emoteSignal,
  paused = false,
  onPress,
  onLongPress,
  testID = 'thread-avatar',
}) => {
  const {config: savedConfig} = useThreadAvatarConfig();
  const rawConfig = configProp ?? savedConfig;
  const config = React.useMemo(
    () => clampThreadAvatarConfig(rawConfig),
    [rawConfig],
  );
  const navigation = React.useContext(NavigationContext);
  const subscribeToFocus = React.useCallback(
    (callback: () => void) => {
      const focus = navigation?.addListener('focus', callback);
      const blur = navigation?.addListener('blur', callback);
      return () => {
        focus?.();
        blur?.();
      };
    },
    [navigation],
  );
  const getFocused = React.useCallback(
    () => navigation?.isFocused() ?? true,
    [navigation],
  );
  const screenFocused = React.useSyncExternalStore(
    subscribeToFocus,
    getFocused,
    getFocused,
  );
  const [reducedMotion, setReducedMotion] = React.useState(true);
  const [appActive, setAppActive] = React.useState(
    AppState.currentState === 'active',
  );
  React.useEffect(() => {
    let mounted = true;
    let changed = false;
    const preference = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      enabled => {
        changed = true;
        setReducedMotion(enabled);
      },
    );
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (mounted && !changed) {
          setReducedMotion(enabled);
        }
      })
      .catch(() => {});
    const lifecycle = AppState.addEventListener('change', state => {
      setAppActive(state === 'active');
      if (state !== 'active') {
        void threadAvatarPreferences.flush();
      }
    });
    return () => {
      mounted = false;
      preference.remove();
      lifecycle.remove();
    };
  }, []);

  // Appearance-only changes do not rebuild the projected shape.
  const {density, dimension, strandWidth, depth} = config;
  const knotP = config.geometryPreset.p;
  const knotQ = config.geometryPreset.q;
  const geometry = React.useMemo(
    () =>
      buildThreadGeometry({
        ...DEFAULT_THREAD_AVATAR_CONFIG,
        density,
        dimension,
        strandWidth,
        depth,
        geometryPreset: {p: knotP, q: knotQ},
      }),
    [density, dimension, strandWidth, depth, knotP, knotQ],
  );

  const motion = useSharedValue({...INITIAL_THREAD_MOTION});
  const soul = useSharedValue({...INITIAL_THREAD_SOUL});
  const pokeImpulse = useSharedValue(0);
  const emoteCodeShared = useSharedValue<number>(0);
  const aiStateShared = useSharedValue<ThreadAiState>(aiState);
  const speedShared = useSharedValue(config.motionSpeed);
  const personalityShared = useSharedValue<ThreadPersonality>(
    config.personality,
  );
  const target = useSharedValue(
    getThreadMotionTarget(config, aiState, audioAmplitude),
  );

  React.useEffect(() => {
    aiStateShared.value = aiState;
    speedShared.value = config.motionSpeed;
    personalityShared.value = config.personality;
    target.value = getThreadMotionTarget(config, aiState, audioAmplitude);
  }, [
    config,
    aiState,
    audioAmplitude,
    target,
    aiStateShared,
    speedShared,
    personalityShared,
  ]);

  React.useEffect(() => {
    if (emoteSignal && emoteSignal.id > 0 && emoteSignal.code > 0) {
      pokeImpulse.value = 1;
      emoteCodeShared.value = emoteSignal.code;
      try {
        ReactNativeHapticFeedback?.trigger?.('impactLight', {
          enableVibrateFallback: false,
          ignoreAndroidSystemSettings: false,
        });
      } catch {
        // Haptics unavailable in test/unsupported environments
      }
    }
  }, [emoteSignal, pokeImpulse, emoteCodeShared]);

  const triggerPoke = React.useCallback(() => {
    pokeImpulse.value = 1;
    emoteCodeShared.value = 1;
    try {
      ReactNativeHapticFeedback?.trigger?.('impactLight', {
        enableVibrateFallback: false,
        ignoreAndroidSystemSettings: false,
      });
    } catch {
      // Haptics unavailable in test/unsupported environments
    }
  }, [pokeImpulse, emoteCodeShared]);

  const onFrame = React.useCallback(
    (info: FrameInfo) => {
      'worklet';
      const dt = (info.timeSincePreviousFrame ?? 0) / 1000;
      const impulse = pokeImpulse.value;
      const emote = emoteCodeShared.value;
      if (impulse > 0) {
        pokeImpulse.value = 0;
      }
      if (emote > 0) {
        emoteCodeShared.value = 0;
      }
      motion.value = advanceThreadMotion(motion.value, dt, target.value);
      soul.value = advanceThreadSoul(
        soul.value,
        dt,
        aiStateShared.value,
        speedShared.value,
        impulse,
        personalityShared.value,
        emote,
      );
    },
    [
      motion,
      soul,
      pokeImpulse,
      emoteCodeShared,
      target,
      aiStateShared,
      speedShared,
      personalityShared,
    ],
  );

  const frame = useFrameCallback(onFrame, false);
  const animate =
    size >= 64 &&
    !paused &&
    !reducedMotion &&
    appActive &&
    screenFocused &&
    config.motionSpeed > 0;

  React.useEffect(() => {
    frame.setActive(animate);
    return () => frame.setActive(false);
  }, [animate, frame]);

  // Plane 0: Floor reflection breathes inversely as the creature levitates
  const floorAnimatedStyle = useAnimatedStyle(() => {
    const s = soul.value;
    const heightScale = 1 - s.driftY * 0.16 + s.pokePulse * 0.15;
    return {
      opacity: Math.min(
        1,
        Math.max(0.32, 0.78 - s.driftY * 0.22 + s.curiosity * 0.2),
      ),
      transform: [{translateX: s.driftX * size * 0.022}, {scaleX: heightScale}],
    };
  });

  // Plane 1: Sentient Soul Stage inside the central aperture (3D gaze parallax + head tilt)
  const coreParallaxStyle = useAnimatedStyle(() => {
    const s = soul.value;
    const m = motion.value;
    const pulseBoost =
      1 +
      Math.sin(m.breathPhase * 1.5) * 0.05 +
      s.curiosity * 0.08 +
      s.pokePulse * 0.14;
    return {
      opacity: 0.85 + s.curiosity * 0.1 + s.pokePulse * 0.05,
      transform: [
        {translateX: s.driftX * size * 0.026 + s.gazeX * size * 0.068},
        {translateY: s.driftY * size * 0.034 + s.gazeY * size * 0.064},
        {rotate: `${s.headTilt * 0.75}deg`},
        {scale: pulseBoost},
      ],
    };
  });

  // Expressive Left & Right Eye Eyelid Blink + Inquisitive Asymmetry
  const leftEyeAnimStyle = useAnimatedStyle(() => {
    const s = soul.value;
    const inquisitiveLift =
      aiStateShared.value === 'THINKING' ? 1.07 : 1 + s.curiosity * 0.05;
    const openScale = Math.max(
      0.06,
      s.blinkOpen * (1 - s.happySquint * 0.35) * s.pupilScale * inquisitiveLift,
    );
    return {
      transform: [
        {scaleX: s.pupilScale * (1 + s.happySquint * 0.08)},
        {scaleY: openScale},
      ],
    };
  });

  const rightEyeAnimStyle = useAnimatedStyle(() => {
    const s = soul.value;
    // Subtle Pixar inquisitive squint on right eye during deep thinking / curiosity
    const inquisitiveNarrow =
      aiStateShared.value === 'THINKING'
        ? 0.82
        : 1 - Math.max(0, s.curiosity - 0.45) * 0.18;
    const openScale = Math.max(
      0.06,
      s.blinkOpen *
        (1 - s.happySquint * 0.35) *
        s.pupilScale *
        inquisitiveNarrow,
    );
    return {
      transform: [
        {scaleX: s.pupilScale * (1 + s.happySquint * 0.08)},
        {scaleY: openScale},
      ],
    };
  });

  const openIrisFadeStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - soul.value.happySquint * 1.15),
  }));

  const happyCrescentStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, soul.value.happySquint * 1.25),
    transform: [{translateY: -soul.value.happySquint * 1.5}],
  }));

  const singleIrisBlinkStyle = useAnimatedStyle(() => {
    const s = soul.value;
    return {
      transform: [
        {scaleX: s.pupilScale},
        {scaleY: Math.max(0.08, s.blinkOpen * s.pupilScale)},
      ],
    };
  });

  const irisSpinStyle = useAnimatedStyle(() => ({
    transform: [{rotate: `${soul.value.irisPhase}deg`}],
  }));

  // Plane 2: Main 9-layer Torus Knot with organic sway, head-tilt, celebratory spin & poke bounce
  const animatedStyle = useAnimatedStyle(() => {
    const current = motion.value;
    const s = soul.value;
    const wave = Math.sin(current.breathPhase) * (0.25 + current.energy * 0.75);
    const pokeBounce =
      1 + Math.sin(s.pokePulse * Math.PI * 3.5) * 0.08 * s.pokePulse;
    const baseScale =
      current.expansion * (1 + wave * 0.022 + s.curiosity * 0.02) * pokeBounce;
    const tiltSquashX = 1 - Math.abs(s.gazeX) * 0.036;
    const tiltSquashY = 1 - Math.abs(s.gazeY) * 0.036;
    const organicAngle =
      current.phase +
      s.headTilt * 0.65 +
      s.emoteSpin +
      Math.sin(s.bioTime * 0.85) * (5 + s.curiosity * 8);

    return {
      transform: [
        {translateX: s.driftX * size * 0.026 + s.gazeX * size * 0.018},
        {translateY: s.driftY * size * 0.034 + s.gazeY * size * 0.018},
        {rotate: `${organicAngle}deg`},
        {scaleX: baseScale * (1 + wave * 0.022) * tiltSquashX},
        {scaleY: baseScale * (1 - wave * 0.014) * tiltSquashY},
      ],
    };
  });

  // Plane 3: Orbiting Firefly Satellites (counter-tilted background parallax)
  const satelliteStyle = useAnimatedStyle(() => {
    const s = soul.value;
    const expand = 1 + s.curiosity * 0.06 + s.pokePulse * 0.16;
    return {
      opacity: 0.58 + s.curiosity * 0.28 + s.pokePulse * 0.14,
      transform: [
        {translateX: s.driftX * size * 0.018 - s.gazeX * size * 0.024},
        {translateY: s.driftY * size * 0.024 - s.gazeY * size * 0.024},
        {rotate: `${-s.irisPhase * 0.55}deg`},
        {scale: expand},
      ],
    };
  });

  // Plane 4: Tactile Touch / Emote Shockwave Ring
  const pokeRippleStyle = useAnimatedStyle(() => {
    const p = soul.value.pokePulse;
    return {
      opacity: p > 0.02 ? p * 0.72 : 0,
      transform: [{scale: 0.56 + (1 - p) * 0.52}],
    };
  });

  const gradientId = `thread-${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const l10n = React.useContext(L10nContext);
  const labels =
    (l10n.components as {threadAvatar?: typeof en.components.threadAvatar})
      .threadAvatar ?? en.components.threadAvatar;
  const interactive = Boolean(onPress || onLongPress);
  const isHero = size >= 64;

  const primaryHighlight = iridescentThreadStop(
    config.baseColor,
    1.22,
    0.62,
    0,
    config.accentColor,
  );
  const counterRim = iridescentThreadStop(
    config.baseColor,
    0.95,
    0.08,
    0.54,
    config.accentColor,
  );
  const coreAccent =
    aiState === 'LISTENING'
      ? '#22C55E'
      : aiState === 'ERROR'
        ? '#F59E0B'
        : primaryHighlight;

  const eyeWidth = size * 0.115;
  const eyeHeight = size * 0.165;
  const eyeTop = size * 0.418;
  const leftEyeLeft = size * 0.372;
  const rightEyeLeft = size * 0.513;

  const renderTwinEye = (side: 'left' | 'right') => (
    <Reanimated.View
      pointerEvents="none"
      testID={`thread-eye-${side}`}
      style={[
        {
          position: 'absolute',
          left: side === 'left' ? leftEyeLeft : rightEyeLeft,
          top: eyeTop,
          width: eyeWidth,
          height: eyeHeight,
        },
        side === 'left' ? leftEyeAnimStyle : rightEyeAnimStyle,
      ]}>
      {/* Open Luminous Soul Eye */}
      <Reanimated.View style={[StyleSheet.absoluteFill, openIrisFadeStyle]}>
        <Svg width={eyeWidth} height={eyeHeight} viewBox="0 0 32 46">
          <Rect
            x={3}
            y={2}
            width={26}
            height={42}
            rx={13}
            fill={coreAccent}
            fillOpacity={0.28}
          />
          <Rect
            x={6}
            y={5}
            width={20}
            height={36}
            rx={10}
            fill={primaryHighlight}
            fillOpacity={0.95}
          />
          <Rect
            x={9}
            y={9}
            width={14}
            height={26}
            rx={7}
            fill="#FFFFFF"
            fillOpacity={0.34}
          />
          {/* Dual Pixar Specular Catchlights */}
          <Circle cx={12.5} cy={14} r={3.6} fill="#FFFFFF" fillOpacity={0.98} />
          <Circle cx={19.5} cy={29} r={1.7} fill="#FFFFFF" fillOpacity={0.82} />
        </Svg>
      </Reanimated.View>

      {/* Joyful Crescent Squint (^ ^) on Pet / Poke / Playful Joy */}
      <Reanimated.View style={[StyleSheet.absoluteFill, happyCrescentStyle]}>
        <Svg width={eyeWidth} height={eyeHeight} viewBox="0 0 32 46">
          <Path
            d="M4,29 Q16,10 28,29"
            fill="none"
            stroke={primaryHighlight}
            strokeWidth={5.4}
            strokeLinecap="round"
          />
          <Path
            d="M6,28.5 Q16,12.5 26,28.5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={2.3}
            strokeLinecap="round"
            strokeOpacity={0.92}
          />
        </Svg>
      </Reanimated.View>
    </Reanimated.View>
  );

  const artwork = (
    <View style={{width: size, height: size}}>
      {/* Plane 0: Living Floor Reflection */}
      {isHero && config.glow > 0 ? (
        <Reanimated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, floorAnimatedStyle]}>
          <Svg
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
            width={size}
            height={size}
            viewBox="0 0 200 200"
            testID="thread-floor-bloom">
            <Defs>
              <RadialGradient id={`${gradientId}-floor`}>
                <Stop
                  offset="0"
                  stopColor={primaryHighlight}
                  stopOpacity={Math.min(0.68, config.glow * 0.44)}
                />
                <Stop
                  offset="0.5"
                  stopColor={config.baseColor}
                  stopOpacity={config.glow * 0.22}
                />
                <Stop offset="1" stopColor={config.baseColor} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse
              cx={100}
              cy={185}
              rx={46}
              ry={6.5}
              fill={`url(#${gradientId}-floor)`}
            />
          </Svg>
        </Reanimated.View>
      ) : null}

      {/* Plane 3 (deep orbital layer): Bioluminescent Firefly Spores + Atmospheric Grain Ring */}
      {isHero && config.glow > 0 ? (
        <Reanimated.View
          pointerEvents="none"
          testID="thread-firefly-satellites"
          style={[StyleSheet.absoluteFill, satelliteStyle]}>
          <Svg width={size} height={size} viewBox="0 0 200 200">
            {config.textureIntensity > 0.2 ? (
              <Circle
                cx={100}
                cy={100}
                r={88}
                fill="none"
                stroke={primaryHighlight}
                strokeWidth={0.9}
                strokeOpacity={0.18 * config.textureIntensity}
                strokeLinecap="round"
                strokeDasharray="1, 9"
              />
            ) : null}
            <Circle
              cx={100}
              cy={15}
              r={2.5}
              fill={primaryHighlight}
              fillOpacity={0.92}
            />
            <Circle
              cx={100}
              cy={15}
              r={5.8}
              fill={primaryHighlight}
              fillOpacity={0.18}
            />
            <Circle
              cx={182}
              cy={74}
              r={2}
              fill={counterRim}
              fillOpacity={0.85}
            />
            <Circle
              cx={153}
              cy={170}
              r={2.2}
              fill={coreAccent}
              fillOpacity={0.85}
            />
            <Circle
              cx={47}
              cy={170}
              r={1.9}
              fill={primaryHighlight}
              fillOpacity={0.78}
            />
            <Circle
              cx={18}
              cy={74}
              r={2.3}
              fill={coreAccent}
              fillOpacity={0.88}
            />
            <Circle
              cx={18}
              cy={74}
              r={5.2}
              fill={coreAccent}
              fillOpacity={0.16}
            />
          </Svg>
        </Reanimated.View>
      ) : null}

      {/* Plane 1: Sentient Soul Stage (Twin Eyes / Living Iris / Star Core / Minimal Void) */}
      {isHero ? (
        <Reanimated.View
          pointerEvents="none"
          testID="thread-soul-core"
          style={[StyleSheet.absoluteFill, coreParallaxStyle]}>
          <Svg width={size} height={size} viewBox="0 0 200 200">
            <Defs>
              <RadialGradient id={`${gradientId}-soul-nebula`}>
                <Stop
                  offset="0"
                  stopColor={primaryHighlight}
                  stopOpacity={0.38 + config.glow * 0.28}
                />
                <Stop
                  offset="0.48"
                  stopColor={coreAccent}
                  stopOpacity={0.16 + config.glow * 0.16}
                />
                <Stop offset="1" stopColor={config.baseColor} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle
              cx={100}
              cy={100}
              r={50}
              fill={`url(#${gradientId}-soul-nebula)`}
            />
          </Svg>

          {config.eyeStyle === 'EXPRESSIVE_PAIR' ? (
            <View
              pointerEvents="none"
              testID="thread-twin-eyes"
              style={StyleSheet.absoluteFill}>
              {renderTwinEye('left')}
              {renderTwinEye('right')}
            </View>
          ) : null}

          {config.eyeStyle === 'SOUL_IRIS' ? (
            <Reanimated.View
              pointerEvents="none"
              testID="thread-single-iris"
              style={[StyleSheet.absoluteFill, singleIrisBlinkStyle]}>
              <Svg width={size} height={size} viewBox="0 0 200 200">
                <Circle
                  cx={100}
                  cy={100}
                  r={17}
                  fill={coreAccent}
                  fillOpacity={0.22}
                />
                {/* Fine radial iris fiber texture */}
                <Circle
                  cx={100}
                  cy={100}
                  r={13.5}
                  fill="none"
                  stroke={primaryHighlight}
                  strokeWidth={4.5}
                  strokeOpacity={0.55}
                  strokeDasharray="1.2, 2.4"
                />
                <Circle
                  cx={100}
                  cy={100}
                  r={7.2}
                  fill={primaryHighlight}
                  fillOpacity={0.9}
                />
                <Circle
                  cx={96.2}
                  cy={95.5}
                  r={2.8}
                  fill="#FFFFFF"
                  fillOpacity={0.96}
                />
                <Circle
                  cx={103.5}
                  cy={103.5}
                  r={1.3}
                  fill="#FFFFFF"
                  fillOpacity={0.78}
                />
              </Svg>
            </Reanimated.View>
          ) : null}

          {config.eyeStyle === 'STAR_CORE' ? (
            <Reanimated.View
              pointerEvents="none"
              testID="thread-star-core"
              style={[StyleSheet.absoluteFill, singleIrisBlinkStyle]}>
              <Svg width={size} height={size} viewBox="0 0 200 200">
                <Path
                  d="M100,74 Q103,97 126,100 Q103,103 100,126 Q97,103 74,100 Q97,97 100,74 Z"
                  fill={primaryHighlight}
                  fillOpacity={0.92}
                />
                <Path
                  d="M86,86 Q100,97 114,86 Q103,100 114,114 Q100,103 86,114 Q97,100 86,86 Z"
                  fill="#FFFFFF"
                  fillOpacity={0.68}
                />
                <Circle cx={100} cy={100} r={3.5} fill="#FFFFFF" />
              </Svg>
            </Reanimated.View>
          ) : null}

          {config.eyeStyle !== 'MINIMAL_VOID' ? (
            <Reanimated.View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, irisSpinStyle]}>
              <Svg width={size} height={size} viewBox="0 0 200 200">
                <Circle
                  cx={100}
                  cy={100}
                  r={26}
                  fill="none"
                  stroke={primaryHighlight}
                  strokeWidth={1.05}
                  strokeOpacity={0.44}
                  strokeDasharray="5, 9, 1.8, 9"
                />
                <Circle
                  cx={100}
                  cy={100}
                  r={32}
                  fill="none"
                  stroke={counterRim}
                  strokeWidth={0.8}
                  strokeOpacity={0.32}
                  strokeDasharray="12, 18"
                />
              </Svg>
            </Reanimated.View>
          ) : null}
        </Reanimated.View>
      ) : null}

      {/* Plane 2: 9-Layer Dichroic Textured Torus Knot + Synaptic Comets */}
      <Reanimated.View
        testID={`${testID}-motion`}
        style={[{width: size, height: size}, animatedStyle]}>
        <Svg
          testID={`${testID}-svg`}
          width={size}
          height={size}
          viewBox={`0 0 ${THREAD_VIEWBOX_SIZE} ${THREAD_VIEWBOX_SIZE}`}>
          <Defs>
            {geometry.layers.map((layer, index) => {
              const shade =
                config.dimension === 'ORIGAMI_RIBBON'
                  ? 0.64 + layer.depth * 0.45
                  : 0.36 + layer.depth * 0.66;
              const isAlloy =
                config.texture === 'BRUSHED_ALLOY' ||
                config.material === 'BRUSHED';
              const isSilk =
                config.texture === 'SILK_WEAVE' || config.material === 'SATIN';
              const accentBoost = isAlloy
                ? 0.54
                : isSilk
                  ? 0.24
                  : 0.42 * (0.35 + layer.depth * 0.65);
              const counterBoost = isSilk
                ? 0.16
                : 0.34 * (1 - layer.depth * 0.45);
              return (
                <LinearGradient
                  key={index}
                  id={`${gradientId}-${index}`}
                  gradientUnits="userSpaceOnUse"
                  x1={14}
                  y1={8}
                  x2={184}
                  y2={192}>
                  <Stop
                    offset="0"
                    stopColor={iridescentThreadStop(
                      config.baseColor,
                      isAlloy ? shade * 0.68 : shade,
                      0.14,
                      0.06,
                      config.accentColor,
                    )}
                  />
                  <Stop
                    offset="0.34"
                    stopColor={iridescentThreadStop(
                      config.baseColor,
                      Math.min(1.28, shade + (isAlloy ? 0.46 : 0.34)),
                      accentBoost,
                      0,
                      config.accentColor,
                    )}
                  />
                  <Stop
                    offset="0.54"
                    stopColor={
                      config.texture === 'LIQUID_GLASS'
                        ? shadeThreadColor(config.baseColor, shade + 0.25, 0.38)
                        : iridescentThreadStop(
                            config.baseColor,
                            shade * 0.92,
                            0.22,
                            0.14,
                            config.accentColor,
                          )
                    }
                  />
                  <Stop
                    offset="0.76"
                    stopColor={iridescentThreadStop(
                      config.baseColor,
                      isAlloy ? shade * 0.62 : shade * 0.8,
                      0,
                      counterBoost,
                      config.accentColor,
                    )}
                  />
                  <Stop
                    offset="1"
                    stopColor={iridescentThreadStop(
                      config.baseColor,
                      shade + 0.16,
                      0.24,
                      0.12,
                      config.accentColor,
                    )}
                  />
                </LinearGradient>
              );
            })}
          </Defs>
          {config.glow > 0 ? (
            <Path
              testID="thread-halo"
              d={geometry.glowD}
              stroke={coreAccent}
              strokeWidth={6 + config.glow * 3.8}
              strokeOpacity={config.glow * 0.06}
              fill="none"
              strokeLinecap="round"
            />
          ) : null}
          {geometry.layers.map((layer, index) => (
            <DepthLayer
              key={index}
              layer={layer}
              index={index}
              config={config}
              gradientId={gradientId}
              motion={motion}
            />
          ))}
          {isHero && config.glow > 0 ? (
            <SynapticComets
              glowD={geometry.glowD}
              baseColor={config.baseColor}
              accentColor={config.accentColor}
              glow={config.glow}
              soul={soul}
            />
          ) : null}
        </Svg>
      </Reanimated.View>

      {/* Plane 4: Tactile Touch / Emote Shockwave Ring */}
      {isHero ? (
        <Reanimated.View
          pointerEvents="none"
          testID="thread-poke-ripple"
          style={[StyleSheet.absoluteFill, pokeRippleStyle]}>
          <Svg width={size} height={size} viewBox="0 0 200 200">
            <Circle
              cx={100}
              cy={100}
              r={78}
              fill="none"
              stroke={primaryHighlight}
              strokeWidth={1.6}
              strokeDasharray="10, 6"
            />
          </Svg>
        </Reanimated.View>
      ) : null}
    </View>
  );

  if (interactive) {
    return (
      <TouchableOpacity
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={labels.customizeLabel}
        onPressIn={triggerPoke}
        onPress={onPress}
        onLongPress={onLongPress}
        activeOpacity={0.94}
        style={styles.interactive}>
        {artwork}
      </TouchableOpacity>
    );
  }
  return (
    <View testID={testID} accessible={false} onTouchStart={triggerPoke}>
      {artwork}
    </View>
  );
};

const styles = StyleSheet.create({
  interactive: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
