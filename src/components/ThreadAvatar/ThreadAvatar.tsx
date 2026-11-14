/**
 * <ThreadAvatar /> — "The Thread" procedural avatar.
 *
 * A 2D projection of a 3D multi-strand torus knot, rendered as SVG paths
 * from the parametric equations in `threadKnot.ts`. No video files, no
 * Lottie, no 3D engine, no SVG blur filters — the glow is 2–3 wide,
 * faint background paths (the cheap-on-Android approach).
 *
 * Animation: Reanimated timing advances a shared time value on the UI thread; each strand is an `AnimatedPath` whose
 * `useAnimatedProps` worklet recomputes its `d` on the UI thread, so
 * frames never trigger React re-renders. When `paused` is set (off-screen)
 * the loop stops entirely; IDLE just runs slow (rotationSpeed 0.35).
 *
 * In Jest the Reanimated mock returns `{}` for `useAnimatedProps`, so
 * each strand also carries its time-0 `d` as a plain prop and renders
 * statically — the component stays testable without the animation loop.
 */
import * as React from 'react';
import {
  AccessibilityInfo,
  AppState,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, {Ellipse, G, Path} from 'react-native-svg';
import {NavigationContext} from '@react-navigation/native';
import {L10nContext} from '../../utils';
import en from '../../locales/en.json';
import Reanimated, {
  cancelAnimation,
  Easing,
  withRepeat,
  withTiming,
  useAnimatedProps,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import {
  DEFAULT_THREAD_AVATAR_CONFIG,
  GLOW_STRAND_OPACITY,
  GLOW_STRAND_WIDTH,
  getGlowStrandIndices,
  getPatternDash,
  getPatternDashOffset,
  getStateParams,
  getStrandDepthColor,
  getStrandStroke,
  generateStrandPath,
  loadThreadAvatarConfig,
  type ThreadAiState,
  type ThreadAvatarConfig,
} from './threadKnot';

const AnimatedPath = Reanimated.createAnimatedComponent(Path);

interface StrandShared {
  config: SharedValue<ThreadAvatarConfig>;
  time: SharedValue<number>;
  aiState: SharedValue<ThreadAiState>;
  amplitude: SharedValue<number | undefined>;
}

interface ThreadStrandProps {
  strandIndex: number;
  size: number;
  config: ThreadAvatarConfig;
  aiState: ThreadAiState;
  audioAmplitude?: number;
  shared: StrandShared;
  /** Rendered as a background glow strand (wide, faint, no dash). */
  glow?: boolean;
  /** Rendered as a dark bevel/track under-layer for Origami Ribbon or Patterned strands. */
  underlay?: 'RIBBON_EDGE' | 'PATTERN_TRACK';
}

const ThreadStrand: React.FC<ThreadStrandProps> = React.memo(
  ({
    strandIndex,
    size,
    config,
    aiState,
    audioAmplitude,
    shared,
    glow,
    underlay,
  }) => {
    const stroke = getStrandStroke(config, strandIndex);
    const fiberScale =
      config.dimension === 'GLOWING_FIBERS'
        ? Math.max(0.28, size / 180)
        : Math.max(0.3, size / 112);
    const dash = glow || underlay ? undefined : getPatternDash(config.pattern);
    const shadedColor = React.useMemo(
      () =>
        glow
          ? config.baseColor
          : getStrandDepthColor(
              config.baseColor,
              strandIndex,
              config.density,
              config.dimension,
            ),
      [config.baseColor, config.density, config.dimension, glow, strandIndex],
    );
    // Static first frame (what Jest renders, and the pre-animation frame).
    const initialD = React.useMemo(
      () =>
        generateStrandPath(config, strandIndex, 0, size, {
          aiState,
          audioAmplitude,
        }),
      [config, strandIndex, size, aiState, audioAmplitude],
    );

    const animatedProps = useAnimatedProps(() => {
      'worklet';
      const cfg = shared.config.value;
      const t = shared.time.value;
      const state = shared.aiState.value;
      return {
        d: generateStrandPath(cfg, strandIndex, t, size, {
          aiState: state,
          audioAmplitude: shared.amplitude.value,
        }),
        strokeDashoffset:
          glow || underlay
            ? 0
            : getPatternDashOffset(cfg.pattern, strandIndex, t, state),
      };
    });

    if (underlay === 'RIBBON_EDGE') {
      return (
        <AnimatedPath
          testID={`thread-ribbon-edge-${strandIndex}`}
          d={initialD}
          animatedProps={animatedProps}
          fill="none"
          stroke="#0A0C10"
          strokeWidth={(stroke.strokeWidth + 1.4) * fiberScale}
          strokeLinecap="butt"
          strokeOpacity={0.78}
        />
      );
    }

    if (underlay === 'PATTERN_TRACK') {
      return (
        <AnimatedPath
          testID={`thread-track-${strandIndex}`}
          d={initialD}
          animatedProps={animatedProps}
          fill="none"
          stroke="#1E1B18"
          strokeWidth={(stroke.strokeWidth + 0.6) * fiberScale}
          strokeLinecap="round"
          strokeOpacity={0.72}
        />
      );
    }

    return (
      <AnimatedPath
        testID={
          glow ? `thread-glow-${strandIndex}` : `thread-strand-${strandIndex}`
        }
        d={initialD}
        animatedProps={animatedProps}
        fill="none"
        stroke={shadedColor}
        strokeWidth={
          (glow ? GLOW_STRAND_WIDTH : stroke.strokeWidth) * fiberScale
        }
        strokeLinecap={glow ? 'round' : stroke.strokeLinecap}
        strokeOpacity={glow ? GLOW_STRAND_OPACITY : stroke.strokeOpacity}
        strokeDasharray={dash}
        strokeDashoffset={
          glow
            ? 0
            : getPatternDashOffset(config.pattern, strandIndex, 0, aiState)
        }
      />
    );
  },
);
ThreadStrand.displayName = 'ThreadStrand';

export interface ThreadAvatarProps {
  size?: number;
  /** Overrides the persisted config when supplied. */
  config?: ThreadAvatarConfig;
  aiState?: ThreadAiState;
  /** 0–1 live voice amplitude when the caller has one; otherwise a
   * synthetic pulse is used while SPEAKING (see threadKnot). */
  audioAmplitude?: number;
  /** Stop the animation loop entirely (avatar off-screen). */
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
  // Optional context keeps standalone previews usable outside a navigator.
  const navigation = React.useContext(NavigationContext);
  const subscribeToFocus = React.useCallback(
    (callback: () => void) => {
      const removeFocus = navigation?.addListener('focus', callback);
      const removeBlur = navigation?.addListener('blur', callback);
      return () => {
        removeFocus?.();
        removeBlur?.();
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
  const l10n = React.useContext(L10nContext);
  const avatarLabels =
    (
      l10n.components as {
        threadAvatar?: typeof en.components.threadAvatar;
      }
    ).threadAvatar ?? en.components.threadAvatar;
  const [persistedConfig, setPersistedConfig] =
    React.useState<ThreadAvatarConfig>(DEFAULT_THREAD_AVATAR_CONFIG);

  React.useEffect(() => {
    if (configProp) {
      return;
    }
    let mounted = true;
    void loadThreadAvatarConfig().then(loaded => {
      if (mounted) {
        setPersistedConfig(loaded);
      }
    });
    return () => {
      mounted = false;
    };
  }, [configProp]);

  const config = configProp ?? persistedConfig;

  // Shared values are the worklets' source of truth; plain props above
  // drive the static first frame. Kept in sync on every render commit.
  const configSV = useSharedValue<ThreadAvatarConfig>(config);
  const timeSV = useSharedValue(0);
  const aiStateSV = useSharedValue<ThreadAiState>(aiState);
  const amplitudeSV = useSharedValue<number | undefined>(audioAmplitude);
  React.useEffect(() => {
    configSV.value = config;
    aiStateSV.value = aiState;
    amplitudeSV.value = audioAmplitude;
  }, [config, aiState, audioAmplitude, configSV, aiStateSV, amplitudeSV]);

  // Start conservatively until the system motion preference is known.
  const [reducedMotion, setReducedMotion] = React.useState(true);
  const [appActive, setAppActive] = React.useState(
    AppState.currentState === 'active',
  );
  React.useEffect(() => {
    let mounted = true;
    let preferenceChanged = false;
    const motion = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      enabled => {
        preferenceChanged = true;
        setReducedMotion(enabled);
      },
    );
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (mounted && !preferenceChanged) {
          setReducedMotion(enabled);
        }
      })
      .catch(() => {});
    const lifecycle = AppState.addEventListener('change', state => {
      setAppActive(state === 'active');
    });
    return () => {
      mounted = false;
      motion.remove();
      lifecycle.remove();
    };
  }, []);

  React.useEffect(() => {
    cancelAnimation(timeSV);
    if (paused || reducedMotion || !appActive || !screenFocused) {
      return;
    }
    // Reanimated drives the shared clock on the UI thread. Each very long
    // cycle bounds the clock without a JS frame callback or React renders.
    const speed = getStateParams(aiState).rotationSpeed;
    timeSV.value = withRepeat(
      withTiming(timeSV.value + 3600, {
        duration: (3600 / speed) * 1000,
        easing: Easing.linear,
      }),
      -1,
      false,
    );
    return () => cancelAnimation(timeSV);
  }, [paused, reducedMotion, appActive, screenFocused, aiState, timeSV]);

  const shared: StrandShared = React.useMemo(
    () => ({
      config: configSV,
      time: timeSV,
      aiState: aiStateSV,
      amplitude: amplitudeSV,
    }),
    [configSV, timeSV, aiStateSV, amplitudeSV],
  );

  const strandIndices = React.useMemo(
    () => Array.from({length: config.density}, (_, i) => i),
    [config.density],
  );
  const glowIndices = React.useMemo(
    () => getGlowStrandIndices(config.density),
    [config.density],
  );
  const showGlow = config.dimension === 'GLOWING_FIBERS';
  const showRibbonEdges = config.dimension === 'ORIGAMI_RIBBON';
  const showPatternTrack =
    config.dimension === 'GLOWING_FIBERS' && config.pattern !== 'SOLID';
  const showFloorBloom = size >= 56;

  const svg = (
    <Svg
      testID={`${testID}-svg`}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}>
      {showFloorBloom ? (
        <G testID="thread-floor-bloom">
          <Ellipse
            cx={size * 0.5}
            cy={size * 0.91}
            rx={size * 0.34}
            ry={size * 0.045}
            fill={config.baseColor}
            fillOpacity={0.07}
          />
          <Ellipse
            cx={size * 0.5}
            cy={size * 0.91}
            rx={size * 0.21}
            ry={size * 0.028}
            fill={config.baseColor}
            fillOpacity={0.14}
          />
          <Ellipse
            cx={size * 0.5}
            cy={size * 0.91}
            rx={size * 0.1}
            ry={size * 0.014}
            fill="#FFF6E5"
            fillOpacity={0.26}
          />
        </G>
      ) : null}
      {showGlow
        ? glowIndices.map(i => (
            <ThreadStrand
              key={`glow-${i}`}
              strandIndex={i}
              size={size}
              config={config}
              aiState={aiState}
              audioAmplitude={audioAmplitude}
              shared={shared}
              glow
            />
          ))
        : null}
      {showPatternTrack
        ? strandIndices.map(i => (
            <ThreadStrand
              key={`track-${i}`}
              strandIndex={i}
              size={size}
              config={config}
              aiState={aiState}
              audioAmplitude={audioAmplitude}
              shared={shared}
              underlay="PATTERN_TRACK"
            />
          ))
        : null}
      {strandIndices.map(i => (
        <React.Fragment key={i}>
          {showRibbonEdges ? (
            <ThreadStrand
              strandIndex={i}
              size={size}
              config={config}
              aiState={aiState}
              audioAmplitude={audioAmplitude}
              shared={shared}
              underlay="RIBBON_EDGE"
            />
          ) : null}
          <ThreadStrand
            strandIndex={i}
            size={size}
            config={config}
            aiState={aiState}
            audioAmplitude={audioAmplitude}
            shared={shared}
          />
        </React.Fragment>
      ))}
    </Svg>
  );

  if (onPress || onLongPress) {
    return (
      <TouchableOpacity
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={avatarLabels.customizeLabel}
        onPress={onPress}
        onLongPress={onLongPress}
        activeOpacity={0.85}
        style={{
          minWidth: 48,
          minHeight: 48,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        {svg}
      </TouchableOpacity>
    );
  }
  return (
    <View testID={testID} accessibilityLabel={avatarLabels.avatarLabel}>
      {svg}
    </View>
  );
};
