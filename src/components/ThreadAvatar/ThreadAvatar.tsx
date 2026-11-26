/**
 * Living Sentient ThreadAvatar (`src/components/ThreadAvatar/ThreadAvatar.tsx`)
 *
 * Precomputed depth-layered Catmull-Rom 3D torus knot brought to life with a
 * 60–120fps UI-thread autonomous nervous system (`advanceThreadSoul`):
 * - Non-repeating Golden-Ratio Lissajous levitation & organic sway
 * - Spontaneous curiosity glances & 3D volumetric gaze parallax
 * - Sentient Soul Iris & catchlight nucleus inside the central aperture
 * - Dichroic iridescent strand shading + dual counter-streaming synaptic comets
 * - Orbiting bioluminescent firefly spores & tactile touch/poke physics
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
  getThreadMotionTarget,
  iridescentThreadStop,
  DEFAULT_THREAD_AVATAR_CONFIG,
  INITIAL_THREAD_MOTION,
  INITIAL_THREAD_SOUL,
  shadeThreadColor,
  THREAD_VIEWBOX_SIZE,
  type ThreadAiState,
  type ThreadAvatarConfig,
  type ThreadGeometryLayer,
  type ThreadMotion,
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
    const animatedProps = useAnimatedProps<{strokeDashoffset: number}>(() =>
      config.pattern === 'SOLID'
        ? {}
        : {
            strokeDashoffset: getPatternDashOffset(
              config.pattern,
              index,
              motion.value.flowPhase,
            ),
          },
    );
    const ribbon = config.dimension === 'ORIGAMI_RIBBON';
    if (ribbon) {
      return (
        <>
          <Path
            testID={`thread-ribbon-facet-${index}`}
            d={layer.surfaceD}
            fill={`url(#${gradientId}-${index})`}
            stroke={`url(#${gradientId}-${index})`}
            strokeWidth={0.32}
            strokeLinejoin="round"
          />
          {config.pattern !== 'SOLID' ? (
            <AnimatedPath
              d={layer.d}
              fill="none"
              stroke={iridescentThreadStop(config.baseColor, 1.15, 0.42, 0)}
              strokeWidth={stroke.strokeWidth * 0.72}
              strokeOpacity={0.85}
              strokeDasharray={getPatternDash(config.pattern)}
              animatedProps={animatedProps}
            />
          ) : null}
        </>
      );
    }
    return (
      <>
        <Path
          d={layer.d}
          fill="none"
          stroke={shadeThreadColor(config.baseColor, 0.16 + layer.depth * 0.14)}
          strokeWidth={stroke.strokeWidth + 0.12}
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
          strokeDasharray={getPatternDash(config.pattern)}
          strokeDashoffset={config.pattern === 'BRAIDED' ? index * 7 : 0}
          animatedProps={animatedProps}
        />
      </>
    );
  },
);

const SynapticComets = React.memo(
  ({
    glowD,
    baseColor,
    glow,
    soul,
  }: {
    glowD: string;
    baseColor: string;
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
    const cyanCrest = iridescentThreadStop(baseColor, 1.25, 0.65, 0);
    const violetTail = iridescentThreadStop(baseColor, 1.1, 0.1, 0.58);

    return (
      <>
        <AnimatedPath
          d={glowD}
          fill="none"
          stroke={cyanCrest}
          strokeWidth={1.15 + glow * 0.9}
          strokeOpacity={0.32 + glow * 0.46}
          strokeLinecap="round"
          strokeDasharray="22, 146"
          animatedProps={primaryCometProps}
        />
        <AnimatedPath
          d={glowD}
          fill="none"
          stroke={violetTail}
          strokeWidth={0.95 + glow * 0.65}
          strokeOpacity={0.24 + glow * 0.36}
          strokeLinecap="round"
          strokeDasharray="12, 156"
          animatedProps={counterCometProps}
        />
      </>
    );
  },
);

export interface ThreadAvatarProps {
  size?: number;
  /** Explicit appearance for a preview; otherwise follows shared preferences. */
  config?: ThreadAvatarConfig;
  aiState?: ThreadAiState;
  audioAmplitude?: number;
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
  const aiStateShared = useSharedValue<ThreadAiState>(aiState);
  const speedShared = useSharedValue(config.motionSpeed);
  const target = useSharedValue(
    getThreadMotionTarget(config, aiState, audioAmplitude),
  );

  React.useEffect(() => {
    aiStateShared.value = aiState;
    speedShared.value = config.motionSpeed;
    target.value = getThreadMotionTarget(config, aiState, audioAmplitude);
  }, [
    config,
    aiState,
    audioAmplitude,
    target,
    aiStateShared,
    speedShared,
  ]);

  const triggerPoke = React.useCallback(() => {
    pokeImpulse.value = 1;
    try {
      ReactNativeHapticFeedback?.trigger?.('impactLight', {
        enableVibrateFallback: false,
        ignoreAndroidSystemSettings: false,
      });
    } catch {
      // Haptics unavailable in test/unsupported environments
    }
  }, [pokeImpulse]);

  const onFrame = React.useCallback(
    (info: FrameInfo) => {
      'worklet';
      const dt = (info.timeSincePreviousFrame ?? 0) / 1000;
      const impulse = pokeImpulse.value;
      if (impulse > 0) {
        pokeImpulse.value = 0;
      }
      motion.value = advanceThreadMotion(motion.value, dt, target.value);
      soul.value = advanceThreadSoul(
        soul.value,
        dt,
        aiStateShared.value,
        speedShared.value,
        impulse,
      );
    },
    [motion, soul, pokeImpulse, target, aiStateShared, speedShared],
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
    const heightScale = 1 - s.driftY * 0.16 + s.pokePulse * 0.12;
    return {
      opacity: Math.min(
        1,
        Math.max(0.35, 0.78 - s.driftY * 0.22 + s.curiosity * 0.2),
      ),
      transform: [
        {translateX: s.driftX * size * 0.022},
        {scaleX: heightScale},
      ],
    };
  });

  // Plane 1: Sentient Soul Iris inside the knot's central aperture (magnified 3D gaze parallax)
  const coreParallaxStyle = useAnimatedStyle(() => {
    const s = soul.value;
    const m = motion.value;
    const pulseBoost =
      1 +
      Math.sin(m.breathPhase * 1.5) * 0.06 +
      s.curiosity * 0.12 +
      s.pokePulse * 0.18;
    return {
      opacity: 0.78 + s.curiosity * 0.16 + s.pokePulse * 0.06,
      transform: [
        {translateX: s.driftX * size * 0.026 + s.gazeX * size * 0.068},
        {translateY: s.driftY * size * 0.034 + s.gazeY * size * 0.068},
        {scale: pulseBoost},
      ],
    };
  });

  const irisSpinStyle = useAnimatedStyle(() => ({
    transform: [{rotate: `${soul.value.irisPhase}deg`}],
  }));

  // Plane 2: Main 9-layer Torus Knot with organic sway, levitation, 3D tilt & poke bounce
  const animatedStyle = useAnimatedStyle(() => {
    const current = motion.value;
    const s = soul.value;
    const wave = Math.sin(current.breathPhase) * (0.25 + current.energy * 0.75);
    const pokeBounce =
      1 + Math.sin(s.pokePulse * Math.PI * 3.5) * 0.072 * s.pokePulse;
    const baseScale =
      current.expansion *
      (1 + wave * 0.022 + s.curiosity * 0.018) *
      pokeBounce;
    const tiltSquashX = 1 - Math.abs(s.gazeX) * 0.036;
    const tiltSquashY = 1 - Math.abs(s.gazeY) * 0.036;
    const organicAngle =
      current.phase +
      Math.sin(s.bioTime * 0.85) * (6 + s.curiosity * 9) +
      s.pokePulse * 18;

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
    const expand = 1 + s.curiosity * 0.05 + s.pokePulse * 0.14;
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

  const gradientId = `thread-${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const l10n = React.useContext(L10nContext);
  const labels =
    (l10n.components as {threadAvatar?: typeof en.components.threadAvatar})
      .threadAvatar ?? en.components.threadAvatar;
  const interactive = Boolean(onPress || onLongPress);
  const isHero = size >= 64;

  const coreAccent =
    aiState === 'LISTENING'
      ? '#22C55E'
      : aiState === 'ERROR'
        ? '#F59E0B'
        : iridescentThreadStop(config.baseColor, 1.15, 0.38, 0.08);
  const cyanHighlight = iridescentThreadStop(config.baseColor, 1.22, 0.55, 0);
  const violetRim = iridescentThreadStop(config.baseColor, 0.95, 0, 0.48);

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
                  stopColor={cyanHighlight}
                  stopOpacity={Math.min(0.65, config.glow * 0.42)}
                />
                <Stop
                  offset="0.5"
                  stopColor={config.baseColor}
                  stopOpacity={config.glow * 0.22}
                />
                <Stop
                  offset="1"
                  stopColor={config.baseColor}
                  stopOpacity={0}
                />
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

      {/* Plane 3 (deep orbital layer): Bioluminescent Firefly Spores */}
      {isHero && config.glow > 0 ? (
        <Reanimated.View
          pointerEvents="none"
          testID="thread-firefly-satellites"
          style={[StyleSheet.absoluteFill, satelliteStyle]}>
          <Svg width={size} height={size} viewBox="0 0 200 200">
            <Circle
              cx={100}
              cy={16}
              r={2.4}
              fill={cyanHighlight}
              fillOpacity={0.9}
            />
            <Circle
              cx={100}
              cy={16}
              r={5.5}
              fill={cyanHighlight}
              fillOpacity={0.18}
            />
            <Circle
              cx={181}
              cy={74}
              r={1.9}
              fill={violetRim}
              fillOpacity={0.85}
            />
            <Circle
              cx={153}
              cy={169}
              r={2.2}
              fill={coreAccent}
              fillOpacity={0.85}
            />
            <Circle
              cx={47}
              cy={169}
              r={1.8}
              fill={cyanHighlight}
              fillOpacity={0.75}
            />
            <Circle
              cx={19}
              cy={74}
              r={2.3}
              fill={coreAccent}
              fillOpacity={0.88}
            />
            <Circle
              cx={19}
              cy={74}
              r={5}
              fill={coreAccent}
              fillOpacity={0.16}
            />
          </Svg>
        </Reanimated.View>
      ) : null}

      {/* Plane 1: Sentient 3D Soul Iris & Catchlight Nucleus */}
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
                  stopColor={cyanHighlight}
                  stopOpacity={0.42 + config.glow * 0.28}
                />
                <Stop
                  offset="0.45"
                  stopColor={coreAccent}
                  stopOpacity={0.18 + config.glow * 0.16}
                />
                <Stop offset="1" stopColor={config.baseColor} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle
              cx={100}
              cy={100}
              r={52}
              fill={`url(#${gradientId}-soul-nebula)`}
            />
            {/* Living Plasma Pupil */}
            <Circle
              cx={100}
              cy={100}
              r={11.5}
              fill={coreAccent}
              fillOpacity={0.28}
            />
            <Circle
              cx={100}
              cy={100}
              r={6.2}
              fill={cyanHighlight}
              fillOpacity={0.72}
            />
            {/* Sentient Specular Catchlight Glint */}
            <Circle
              cx={96.5}
              cy={96}
              r={2.4}
              fill="#FFFFFF"
              fillOpacity={0.92}
            />
          </Svg>
          <Reanimated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, irisSpinStyle]}>
            <Svg width={size} height={size} viewBox="0 0 200 200">
              <Circle
                cx={100}
                cy={100}
                r={21}
                fill="none"
                stroke={cyanHighlight}
                strokeWidth={1.1}
                strokeOpacity={0.52}
                strokeDasharray="6, 8, 2, 8"
              />
              <Circle
                cx={100}
                cy={100}
                r={27}
                fill="none"
                stroke={violetRim}
                strokeWidth={0.8}
                strokeOpacity={0.36}
                strokeDasharray="14, 18"
              />
            </Svg>
          </Reanimated.View>
        </Reanimated.View>
      ) : null}

      {/* Plane 2: 9-Layer Dichroic Torus Knot + Synaptic Comets */}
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
              const cyanCrest =
                config.material === 'BRUSHED'
                  ? 0.48
                  : config.material === 'SATIN'
                    ? 0.2
                    : 0.38 * layer.depth;
              const violetCounter =
                config.material === 'SATIN' ? 0.14 : 0.3 * (1 - layer.depth * 0.5);
              return (
                <LinearGradient
                  key={index}
                  id={`${gradientId}-${index}`}
                  gradientUnits="userSpaceOnUse"
                  x1={16}
                  y1={6}
                  x2={180}
                  y2={192}>
                  <Stop
                    offset="0"
                    stopColor={iridescentThreadStop(
                      config.baseColor,
                      shade,
                      0.12,
                      0.06,
                    )}
                  />
                  <Stop
                    offset="0.38"
                    stopColor={iridescentThreadStop(
                      config.baseColor,
                      Math.min(1.25, shade + 0.34),
                      cyanCrest,
                      0,
                    )}
                  />
                  <Stop
                    offset="0.68"
                    stopColor={iridescentThreadStop(
                      config.baseColor,
                      shade * 0.78,
                      0,
                      violetCounter,
                    )}
                  />
                  <Stop
                    offset="1"
                    stopColor={iridescentThreadStop(
                      config.baseColor,
                      shade + 0.14,
                      0.16,
                      0.12,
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
              strokeWidth={6 + config.glow * 3.5}
              strokeOpacity={config.glow * 0.055}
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
              glow={config.glow}
              soul={soul}
            />
          ) : null}
        </Svg>
      </Reanimated.View>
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
