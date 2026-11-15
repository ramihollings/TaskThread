/** Precomputed depth-layered filaments, animated with transforms and dash flow.
 * No frame callback calculates geometry, serializes coordinates or updates d. */
import * as React from 'react';
import {
  AccessibilityInfo,
  AppState,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, {
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';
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
  buildThreadGeometry,
  clampThreadAvatarConfig,
  getPatternDash,
  getPatternDashOffset,
  getStrandStroke,
  getThreadMotionTarget,
  DEFAULT_THREAD_AVATAR_CONFIG,
  INITIAL_THREAD_MOTION,
  shadeThreadColor,
  THREAD_VIEWBOX_SIZE,
  type ThreadAiState,
  type ThreadAvatarConfig,
  type ThreadGeometryLayer,
  type ThreadMotion,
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
            strokeWidth={0.3}
            strokeLinejoin="round"
          />
          {config.pattern !== 'SOLID' ? (
            <AnimatedPath
              d={layer.d}
              fill="none"
              stroke={shadeThreadColor(config.baseColor, 1.1, 0.5)}
              strokeWidth={stroke.strokeWidth * 0.72}
              strokeOpacity={0.8}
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
          stroke={shadeThreadColor(config.baseColor, 0.19 + layer.depth * 0.12)}
          strokeWidth={stroke.strokeWidth + 0.1}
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
  const target = useSharedValue(
    getThreadMotionTarget(config, aiState, audioAmplitude),
  );
  React.useEffect(() => {
    target.value = getThreadMotionTarget(config, aiState, audioAmplitude);
  }, [config, aiState, audioAmplitude, target]);
  const onFrame = React.useCallback(
    (info: FrameInfo) => {
      'worklet';
      motion.value = advanceThreadMotion(
        motion.value,
        (info.timeSincePreviousFrame ?? 0) / 1000,
        target.value,
      );
    },
    [motion, target],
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
  const animatedStyle = useAnimatedStyle(() => {
    const current = motion.value;
    const wave = Math.sin(current.breathPhase) * current.energy;
    const scale = current.expansion * (1 + wave * 0.014);
    return {
      transform: [
        {rotate: `${current.phase}deg`},
        {scaleX: scale * (1 + wave * 0.018)},
        {scaleY: scale * (1 - wave * 0.01)},
      ],
    };
  });
  const gradientId = `thread-${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const l10n = React.useContext(L10nContext);
  const labels =
    (l10n.components as {threadAvatar?: typeof en.components.threadAvatar})
      .threadAvatar ?? en.components.threadAvatar;
  const interactive = Boolean(onPress || onLongPress);
  const artwork = (
    <View style={{width: size, height: size}}>
      {size >= 64 && config.glow > 0 ? (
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
                stopColor={config.baseColor}
                stopOpacity={config.glow * 0.3}
              />
              <Stop offset="1" stopColor={config.baseColor} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse
            cx={100}
            cy={184}
            rx={42}
            ry={5.5}
            fill={`url(#${gradientId}-floor)`}
          />
        </Svg>
      ) : null}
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
                  : 0.35 + layer.depth * 0.64;
              const specular =
                config.material === 'BRUSHED'
                  ? 0.55
                  : config.material === 'SATIN'
                    ? 0.18
                    : 0.4;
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
                    stopColor={shadeThreadColor(config.baseColor, shade, 0.1)}
                  />
                  <Stop
                    offset="0.4"
                    stopColor={shadeThreadColor(
                      config.baseColor,
                      Math.min(1.2, shade + 0.3),
                      specular,
                    )}
                  />
                  <Stop
                    offset="0.66"
                    stopColor={shadeThreadColor(config.baseColor, shade * 0.7)}
                  />
                  <Stop
                    offset="1"
                    stopColor={shadeThreadColor(
                      config.baseColor,
                      shade + 0.1,
                      0.1,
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
              stroke={config.baseColor}
              strokeWidth={6 + config.glow * 3}
              strokeOpacity={config.glow * 0.035}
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
        onPress={onPress}
        onLongPress={onLongPress}
        activeOpacity={0.85}
        style={styles.interactive}>
        {artwork}
      </TouchableOpacity>
    );
  }
  return (
    <View testID={testID} accessible={false}>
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
