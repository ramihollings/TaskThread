// The weave moves behind an unobstructed face. Small chat icons use the same
// artwork in a single SVG without installing frame callbacks.
import * as React from 'react';
import {observer} from 'mobx-react-lite';
import {useThreadAvatarState} from './useThreadAvatarState';
import {
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
  type GestureResponderEvent,
} from 'react-native';
import {GravitySway, normalizedAxis} from './FiberMotion';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import Reanimated, {
  SensorType,
  withSpring,
  useAnimatedProps,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  type FrameInfo,
  type SharedValue,
} from 'react-native-reanimated';
import {L10nContext} from '../../utils';
import en from '../../locales/en.json';
import {
  isLoop,
  advanceThreadMotion,
  advanceThreadSoul,
  buildThreadGeometry,
  clampThreadAvatarConfig,
  DEFAULT_THREAD_AVATAR_CONFIG,
  getPatternDash,
  getPatternDashOffset,
  getStrandStroke,
  getTextureDashOffset,
  getTextureOverlaySpec,
  getThreadMotionTarget,
  getStateParams,
  INITIAL_THREAD_MOTION,
  INITIAL_THREAD_SOUL,
  iridescentThreadStop,
  shadeThreadColor,
  THREAD_VIEWBOX_SIZE,
  type ResolvedThreadAvatarConfig,
  type ThreadAiState,
  type ThreadAvatarConfig,
  type ThreadEmoteCode,
  type ThreadGeometryLayer,
  type ThreadMotion,
  type ThreadPersonality,
  type ThreadSoulState,
} from './threadKnot';
import {
  threadAvatarPreferences,
  useThreadAvatarConfig,
} from './avatarPreferences';
import {Pearl, PearlEye, Strand, Sparks} from './LivingFiber';
import {useAnimationGate} from './useAnimationGate';

import {
  CompanionShell,
  CompanionEye,
  Expression,
  eyeLayout,
  signalColor,
} from './CompanionFace';

const AnimatedPath = Reanimated.createAnimatedComponent(Path);

const BACK_HEMISPHERE_CUTOFF = 0.46;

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
              1.22,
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
              strokeWidth={0.4 + textureIntensity * 0.32}
              strokeOpacity={0.26 + layer.depth * 0.42 * textureIntensity}
              strokeLinecap="round"
            />
          ) : null}
          {showTexture ? (
            <AnimatedPath
              d={layer.d}
              fill="none"
              stroke={textureTint}
              strokeWidth={Math.max(
                0.32,
                stroke.strokeWidth * texSpec.widthScale * 0.5,
              )}
              strokeOpacity={texSpec.opacity * 0.65}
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
                1.16,
                0.45,
                0,
                accentColor,
              )}
              strokeWidth={stroke.strokeWidth * 0.64}
              strokeOpacity={0.82}
              strokeDasharray={getPatternDash(pattern)}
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
        {showTexture ? (
          <AnimatedPath
            d={layer.d}
            fill="none"
            stroke={textureTint}
            strokeWidth={Math.max(
              0.15,
              stroke.strokeWidth * texSpec.widthScale * 0.9,
            )}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={texSpec.opacity * 0.85}
            strokeDasharray={texSpec.dashArray}
            animatedProps={textureAnimatedProps}
          />
        ) : null}
      </>
    );
  },
);

const CausticLightStream = React.memo(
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
    const primaryCrest = iridescentThreadStop(
      baseColor,
      1.22,
      0.66,
      0,
      accentColor,
    );

    return (
      <AnimatedPath
        d={glowD}
        fill="none"
        stroke={primaryCrest}
        strokeWidth={0.95 + glow * 0.72}
        strokeOpacity={0.22 + glow * 0.34}
        strokeLinecap="round"
        strokeDasharray="28, 140"
        animatedProps={primaryCometProps}
      />
    );
  },
);

const renderWeaveGradientDefs = (
  layers: Array<{layer: ThreadGeometryLayer; index: number}>,
  config: ResolvedThreadAvatarConfig,
  gradientId: string,
) =>
  layers.map(({layer, index}) => {
    const shade =
      config.dimension === 'ORIGAMI_RIBBON'
        ? 0.64 + layer.depth * 0.45
        : 0.38 + layer.depth * 0.64;
    const isAlloy =
      config.texture === 'BRUSHED_ALLOY' || config.material === 'BRUSHED';
    const isSilk =
      config.texture === 'SILK_WEAVE' || config.material === 'SATIN';
    const accentBoost = isAlloy
      ? 0.5
      : isSilk
        ? 0.24
        : 0.4 * (0.35 + layer.depth * 0.65);
    const counterBoost = isSilk ? 0.14 : 0.28 * (1 - layer.depth * 0.45);
    return (
      <LinearGradient
        key={index}
        id={`${gradientId}-${index}`}
        gradientUnits="userSpaceOnUse"
        x1={16}
        y1={10}
        x2={184}
        y2={190}>
        <Stop
          offset="0"
          stopColor={iridescentThreadStop(
            config.baseColor,
            isAlloy ? shade * 0.7 : shade,
            0.14,
            0.05,
            config.accentColor,
          )}
        />
        <Stop
          offset="0.35"
          stopColor={iridescentThreadStop(
            config.baseColor,
            Math.min(1.26, shade + (isAlloy ? 0.44 : 0.32)),
            accentBoost,
            0,
            config.accentColor,
          )}
        />
        <Stop
          offset="0.55"
          stopColor={
            config.texture === 'LIQUID_GLASS'
              ? shadeThreadColor(config.baseColor, shade + 0.24, 0.34)
              : iridescentThreadStop(
                  config.baseColor,
                  shade * 0.94,
                  0.22,
                  0.12,
                  config.accentColor,
                )
          }
        />
        <Stop
          offset="0.78"
          stopColor={iridescentThreadStop(
            config.baseColor,
            isAlloy ? shade * 0.64 : shade * 0.82,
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
            0.1,
            config.accentColor,
          )}
        />
      </LinearGradient>
    );
  });

export interface ThreadEmoteTrigger {
  id: number;
  code: ThreadEmoteCode;
}

export interface ThreadAvatarProps {
  size?: number;
  /** Follow activity without animating every small icon. */
  live?: boolean;
  /** Explicit appearance for a preview; otherwise follows shared preferences. */
  config?: ThreadAvatarConfig;
  aiState?: ThreadAiState;
  audioAmplitude?: number;
  /** Optional external emote trigger (e.g. customization studio Greet / Spin / Glance). */
  emoteSignal?: ThreadEmoteTrigger;
  /** Pauses explicitly. Small avatars below 56dp are always static. */
  paused?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  testID?: string;
}

const StaticDepthLayer = ({
  layer,
  index,
  config,
  gradientId,
}: {
  layer: ThreadGeometryLayer;
  index: number;
  config: ResolvedThreadAvatarConfig;
  gradientId: string;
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
  const texSpec = getTextureOverlaySpec(texture, textureIntensity, layer.depth);
  const textureTint =
    texture === 'LIQUID_GLASS'
      ? '#FFFFFF'
      : texture === 'SILK_WEAVE'
        ? shadeThreadColor(baseColor, 1.15, 0.55)
        : iridescentThreadStop(
            baseColor,
            1.22,
            texSpec.specularBoost,
            0.08,
            accentColor,
          );
  const showTexture = textureIntensity > 0.05 && texSpec.opacity > 0.02;

  if (dimension === 'ORIGAMI_RIBBON') {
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
            strokeWidth={0.4 + textureIntensity * 0.32}
            strokeOpacity={0.26 + layer.depth * 0.42 * textureIntensity}
            strokeLinecap="round"
          />
        ) : null}
        {showTexture ? (
          <Path
            d={layer.d}
            fill="none"
            stroke={textureTint}
            strokeWidth={Math.max(
              0.32,
              stroke.strokeWidth * texSpec.widthScale * 0.5,
            )}
            strokeOpacity={texSpec.opacity * 0.65}
            strokeLinecap="round"
            strokeDasharray={texSpec.dashArray}
          />
        ) : null}
        {pattern !== 'SOLID' ? (
          <Path
            d={layer.d}
            fill="none"
            stroke={iridescentThreadStop(baseColor, 1.16, 0.45, 0, accentColor)}
            strokeWidth={stroke.strokeWidth * 0.64}
            strokeOpacity={0.82}
            strokeDasharray={getPatternDash(pattern)}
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
        stroke={shadeThreadColor(baseColor, 0.14 + layer.depth * 0.14)}
        strokeWidth={stroke.strokeWidth + 0.16}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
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
      />
      {showTexture ? (
        <Path
          d={layer.d}
          fill="none"
          stroke={textureTint}
          strokeWidth={Math.max(
            0.15,
            stroke.strokeWidth * texSpec.widthScale * 0.9,
          )}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity={texSpec.opacity * 0.85}
          strokeDasharray={texSpec.dashArray}
        />
      ) : null}
    </>
  );
};

interface ResolvedThreadAvatarInnerProps {
  size: number;
  config: ResolvedThreadAvatarConfig;
  aiState: ThreadAiState;
  audioAmplitude?: number;
  emoteSignal?: ThreadEmoteTrigger;
  paused: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  testID: string;
}

const StaticThreadAvatar: React.FC<
  Omit<
    ResolvedThreadAvatarInnerProps,
    'audioAmplitude' | 'emoteSignal' | 'paused'
  >
> = ({size, config, aiState, onPress, onLongPress, testID}) => {
  const {density, dimension, strandWidth, depth} = config;
  const loop = isLoop(config);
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

  const {backLayers, frontLayers} = React.useMemo(() => {
    const back: Array<{layer: ThreadGeometryLayer; index: number}> = [];
    const front: Array<{layer: ThreadGeometryLayer; index: number}> = [];
    geometry.layers.forEach((layer, index) => {
      if (layer.depth < BACK_HEMISPHERE_CUTOFF) {
        back.push({layer, index});
      } else {
        front.push({layer, index});
      }
    });
    return {backLayers: back, frontLayers: front};
  }, [geometry.layers]);

  const gradientId = `thread-${React.useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const l10n = React.useContext(L10nContext);
  const labels =
    (l10n.components as {threadAvatar?: typeof en.components.threadAvatar})
      .threadAvatar ?? en.components.threadAvatar;
  const interactive = Boolean(onPress || onLongPress);

  const primaryHighlight = iridescentThreadStop(
    config.baseColor,
    1.2,
    0.6,
    0,
    config.accentColor,
  );
  const irisUpperTone = iridescentThreadStop(
    config.baseColor,
    0.76,
    0.22,
    0.08,
    config.accentColor,
  );
  const coreAccent = loop
    ? '#172841'
    : signalColor(aiState, config.accentColor);
  const fiber = (index: number) => (
    <Strand
      key={index}
      id={gradientId + '-fiber-' + index}
      config={config}
      state={aiState}
      index={index}
      d={geometry.layers[index].d}
      small={size < 56}
    />
  );
  const {gap, width, height, top} = eyeLayout(config);

  const orbitTransform =
    'translate(100 100) scale(' +
    (loop ? 1.18 * getStateParams(aiState).radiusScale : 1.23) +
    ') translate(-100 -100)';
  const renderStaticTwinEye = (side: 'left' | 'right') => (
    <G
      key={side}
      testID={`thread-eye-${side}`}
      transform={`translate(${100 + (side === 'left' ? -gap : gap) - width / 2},${top}) scale(${width / 40}, ${height / 54})`}>
      {loop ? (
        <PearlEye state={aiState} left={side === 'left'} />
      ) : (
        <CompanionEye id={gradientId + '-eye-' + side} signal={coreAccent} />
      )}
    </G>
  );

  const artwork = (
    <View
      style={[
        {width: size, height: size},
        aiState === 'STANDBY' && styles.standby,
      ]}>
      <Svg
        testID={`${testID}-svg`}
        width={size}
        height={size}
        viewBox={`0 0 ${THREAD_VIEWBOX_SIZE} ${THREAD_VIEWBOX_SIZE}`}>
        <Defs>
          {!loop &&
            renderWeaveGradientDefs(
              [...backLayers, ...frontLayers],
              config,
              gradientId,
            )}
          {config.eyeStyle === 'SOUL_IRIS' ? (
            <RadialGradient id={`${gradientId}-mono-iris`}>
              <Stop offset="0.25" stopColor={irisUpperTone} />
              <Stop offset="0.78" stopColor={primaryHighlight} />
              <Stop offset="1" stopColor={coreAccent} />
            </RadialGradient>
          ) : null}
        </Defs>

        <G transform={orbitTransform}>
          {loop ? (
            <>
              {fiber(0)}
              {fiber(1)}
            </>
          ) : (
            <>
              {config.glow > 0 ? (
                <Path
                  testID="thread-halo"
                  d={geometry.glowD}
                  stroke={coreAccent}
                  strokeWidth={6 + config.glow * 3.6}
                  strokeOpacity={config.glow * 0.065}
                  fill="none"
                  strokeLinecap="round"
                />
              ) : null}
              {backLayers.map(({layer, index}) => (
                <StaticDepthLayer
                  key={index}
                  layer={layer}
                  index={index}
                  config={config}
                  gradientId={gradientId}
                />
              ))}

              {/* Front-hemisphere weave */}
              {frontLayers.map(({layer, index}) => (
                <StaticDepthLayer
                  key={index}
                  layer={layer}
                  index={index}
                  config={config}
                  gradientId={gradientId}
                />
              ))}
            </>
          )}
        </G>
        {loop && size >= 64 ? <Sparks state={aiState} config={config} /> : null}
        <G testID="thread-optical-sphere">
          {loop ? (
            <Pearl id={gradientId} config={config} state={aiState} />
          ) : (
            <CompanionShell
              id={gradientId}
              config={config}
              signal={coreAccent}
            />
          )}
        </G>

        {loop ? <G transform={orbitTransform}>{fiber(2)}</G> : null}
        {/* Eye core */}
        {config.eyeStyle === 'EXPRESSIVE_PAIR' ? (
          <G testID="thread-twin-eyes">
            {renderStaticTwinEye('left')}
            {renderStaticTwinEye('right')}
            <G transform="translate(100 119)">
              <Expression state={aiState} signal={coreAccent} pearl={loop} />
            </G>
          </G>
        ) : null}

        {config.eyeStyle === 'SOUL_IRIS' ? (
          <G testID="thread-single-iris">
            <Circle
              cx={100}
              cy={100}
              r={19.5 * config.eyeSize}
              fill={coreAccent}
              fillOpacity={0.2}
            />
            <Circle
              cx={100}
              cy={100}
              r={16 * config.eyeSize}
              fill={`url(#${gradientId}-mono-iris)`}
              fillOpacity={0.96}
            />
            <Circle
              cx={100}
              cy={100}
              r={12.5 * config.eyeSize}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={0.9}
              strokeOpacity={0.32}
            />
            <Circle
              cx={100}
              cy={100}
              r={7.4 * config.eyeSize}
              fill="#040711"
              fillOpacity={0.86}
            />
            <Circle
              cx={95.5}
              cy={95}
              r={3.2 * config.eyeSize}
              fill="#FFFFFF"
              fillOpacity={0.98}
            />
            <Circle
              cx={104.5}
              cy={104.5}
              r={1.4 * config.eyeSize}
              fill="#FFFFFF"
              fillOpacity={0.78}
            />
          </G>
        ) : null}

        {config.eyeStyle === 'STAR_CORE' ? (
          <G testID="thread-star-core">
            <Circle
              cx={100}
              cy={100}
              r={19 * config.eyeSize}
              fill={coreAccent}
              fillOpacity={0.18}
            />
            <Path
              d="M100,76 Q103,97 124,100 Q103,103 100,124 Q97,103 76,100 Q97,97 100,76 Z"
              fill={primaryHighlight}
              fillOpacity={0.94}
            />
            <Path
              d="M89,89 Q100,97 111,89 Q103,100 111,111 Q100,103 89,111 Q97,100 89,89 Z"
              fill="#FFFFFF"
              fillOpacity={0.72}
            />
            <Circle cx={100} cy={100} r={3.4} fill="#FFFFFF" />
          </G>
        ) : null}
      </Svg>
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
        activeOpacity={0.94}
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

const AnimatedThreadAvatar: React.FC<ResolvedThreadAvatarInnerProps> = ({
  size,
  config,
  aiState: activity,
  audioAmplitude,
  emoteSignal,
  paused,
  onPress,
  onLongPress,
  testID,
}) => {
  const [pressed, setPressed] = React.useState(false);
  const aiState = pressed ? 'FOCUS' : activity;
  const tilt = useSharedValue(0);
  const gazeX = useSharedValue(0);
  const gazeY = useSharedValue(0);
  const shouldAnimate = useAnimationGate({
    activeSignal:
      activity === 'THINKING' ||
      activity === 'SPEAKING' ||
      activity === 'LISTENING',
    onBackground: () => {
      void threadAvatarPreferences.flush();
    },
  });

  // Appearance-only changes do not rebuild the projected 3D torus knot.
  const {density, dimension, strandWidth, depth} = config;
  const loop = isLoop(config);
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

  const {backLayers, frontLayers} = React.useMemo(() => {
    const back: Array<{layer: ThreadGeometryLayer; index: number}> = [];
    const front: Array<{layer: ThreadGeometryLayer; index: number}> = [];
    geometry.layers.forEach((layer, index) => {
      if (layer.depth < BACK_HEMISPHERE_CUTOFF) {
        back.push({layer, index});
      } else {
        front.push({layer, index});
      }
    });
    return {backLayers: back, frontLayers: front};
  }, [geometry.layers]);

  const motion = useSharedValue({...INITIAL_THREAD_MOTION});
  const soul = useSharedValue({...INITIAL_THREAD_SOUL});
  const animate = !paused && shouldAnimate && config.motionSpeed > 0;
  const emoteCodeShared = useSharedValue<number>(0);
  const aiStateShared = useSharedValue<ThreadAiState>(aiState);
  const speedShared = useSharedValue(config.motionSpeed);
  const attentivenessShared = useSharedValue(config.attentiveness);
  const personalityShared = useSharedValue<ThreadPersonality>(
    config.personality,
  );
  const target = useSharedValue(
    getThreadMotionTarget(config, aiState, audioAmplitude),
  );

  React.useEffect(() => {
    aiStateShared.value = aiState;
    speedShared.value = config.motionSpeed;
    attentivenessShared.value = config.attentiveness;
    personalityShared.value = config.personality;
    target.value = getThreadMotionTarget(config, aiState, audioAmplitude);
  }, [
    config,
    aiState,
    audioAmplitude,
    target,
    aiStateShared,
    speedShared,
    attentivenessShared,
    personalityShared,
  ]);

  const play = React.useCallback(
    (code: ThreadEmoteCode) => {
      if (!animate || !code) return;
      emoteCodeShared.value = code;
      try {
        ReactNativeHapticFeedback?.trigger?.('impactLight', {
          enableVibrateFallback: false,
          ignoreAndroidSystemSettings: false,
        });
      } catch {
        // Haptics are optional.
      }
    },
    [animate, emoteCodeShared],
  );

  const lastEmote = React.useRef(0);
  React.useEffect(() => {
    if (!emoteSignal || emoteSignal.id === lastEmote.current) return;
    // Don't replay a missed gesture when reduced motion or inference ends.
    lastEmote.current = emoteSignal.id;
    play(emoteSignal.code);
  }, [emoteSignal, play]);

  const follow = (event: GestureResponderEvent) => {
    if (!animate || !event?.nativeEvent) return;
    const {locationX, locationY} = event.nativeEvent;
    gazeX.value = withSpring(normalizedAxis((2 * locationX) / size - 1), {
      damping: 17,
    });
    gazeY.value = withSpring(normalizedAxis((2 * locationY) / size - 1), {
      damping: 17,
    });
  };
  const touch = (event: GestureResponderEvent) => {
    if (!paused) setPressed(true);
    follow(event);
    play(1);
  };
  const release = () => {
    setPressed(false);
    gazeX.value = animate ? withSpring(0) : 0;
    gazeY.value = animate ? withSpring(0) : 0;
  };
  const cadence = useSharedValue(0);

  const onFrame = React.useCallback(
    (info: FrameInfo) => {
      'worklet';
      // Keep the hot inference and sleep paths inexpensive.
      cadence.value += info.timeSincePreviousFrame ?? 0;
      const interval =
        aiStateShared.value === 'STANDBY'
          ? 83
          : aiStateShared.value === 'THINKING'
            ? 32
            : 0;
      if (cadence.value < interval) return;
      const dt = cadence.value / 1000;
      cadence.value = 0;
      const emote = emoteCodeShared.value;
      if (emote > 0) {
        emoteCodeShared.value = 0;
      }
      motion.value = advanceThreadMotion(motion.value, dt, target.value);
      soul.value = advanceThreadSoul(
        soul.value,
        dt,
        aiStateShared.value,
        speedShared.value,
        emote ? 1 : 0,
        personalityShared.value,
        emote,
        attentivenessShared.value,
      );
    },
    [
      cadence,
      motion,
      soul,
      emoteCodeShared,
      target,
      aiStateShared,
      speedShared,
      personalityShared,
      attentivenessShared,
    ],
  );

  const frame = useFrameCallback(onFrame, false);

  React.useEffect(() => {
    frame.setActive(animate);
    // Avoid freezing a wink or an open mouth when inference or reduced motion pauses us.
    if (!animate) {
      soul.value = {...INITIAL_THREAD_SOUL};
      motion.value = {...INITIAL_THREAD_MOTION};
      setPressed(false);
      gazeX.value = 0;
      gazeY.value = 0;
      cadence.value = 0;
      emoteCodeShared.value = 0;
    }
    return () => frame.setActive(false);
  }, [animate, frame, soul, motion, emoteCodeShared, gazeX, gazeY, cadence]);

  // Plane 0: Subtle grounded ambient light reflection beneath the sphere
  const floorAnimatedStyle = useAnimatedStyle(() => {
    const s = soul.value;
    const heightScale = 1 - s.driftY * 0.14 + s.pokePulse * 0.12;
    return {
      opacity: Math.min(
        0.92,
        Math.max(0.28, 0.68 - s.driftY * 0.18 + s.curiosity * 0.16),
      ),
      transform: [{translateX: s.driftX * size * 0.02}, {scaleX: heightScale}],
    };
  });

  // Plane 2: 3D Translucent Optical Glass Sphere body (buoyant levitation + gentle breath)
  const opticalSphereStyle = useAnimatedStyle(() => {
    const s = soul.value;
    const m = motion.value;
    const breathScale =
      1 +
      Math.sin(m.breathPhase) * 0.016 +
      s.pokePulse * 0.045 +
      m.voice * 0.038;
    return {
      transform: [
        {
          translateX:
            s.driftX * size * 0.022 +
            s.gazeX * size * 0.012 +
            tilt.value * size * 0.022,
        },
        {translateY: s.driftY * size * 0.028 + s.gazeY * size * 0.012},
        {scale: breathScale},
      ],
    };
  });

  // Plane 3: Lifelike Ocular Stage inside the Optical Glass Sphere (3D gaze parallax + poised tilt)
  const coreParallaxStyle = useAnimatedStyle(() => {
    const s = soul.value;
    const m = motion.value;
    const pulseBoost =
      1 +
      Math.sin(m.breathPhase + 0.32) * 0.024 +
      s.curiosity * 0.04 +
      s.pokePulse * 0.08;
    return {
      opacity: 0.92 + s.curiosity * 0.06 + s.pokePulse * 0.02,
      transform: [
        {
          translateX:
            s.driftX * size * 0.022 +
            s.gazeX * size * 0.046 +
            (tilt.value * 0.038 + gazeX.value * 0.049) * size,
        },
        {
          translateY:
            s.driftY * size * 0.028 +
            s.gazeY * size * 0.04 +
            gazeY.value * size * 0.043,
        },
        {rotate: `${s.headTilt * 0.68 + tilt.value * 6}deg`},
        {scale: pulseBoost},
      ],
    };
  });

  // Synchronized lifelike eyelids with subtle cognitive focus asymmetry during THINKING
  const leftEyeAnimStyle = useAnimatedStyle(() => {
    const s = soul.value;
    const focusLift =
      aiStateShared.value === 'THINKING' ? 1.04 : 1 + s.curiosity * 0.035;
    const openScale = Math.max(
      0.06,
      s.blinkOpen * (1 - s.happySquint * 0.34) * s.pupilScale * focusLift,
    );
    return {
      transform: [
        {scaleX: s.pupilScale * (1 + s.happySquint * 0.06)},
        {scaleY: openScale},
      ],
    };
  });

  const rightEyeAnimStyle = useAnimatedStyle(() => {
    const s = soul.value;
    const focusNarrow =
      aiStateShared.value === 'THINKING'
        ? 0.88
        : 1 - Math.max(0, s.curiosity - 0.55) * 0.12;
    const openScale = Math.max(
      0.06,
      s.blinkOpen * (1 - s.happySquint * 0.34) * s.pupilScale * focusNarrow,
    );
    return {
      transform: [
        {scaleX: s.pupilScale * (1 + s.happySquint * 0.06)},
        {scaleY: openScale},
      ],
    };
  });

  const openIrisFadeStyle = useAnimatedStyle(() => ({
    opacity: Math.max(
      0,
      Math.min(1, 1 - (soul.value.happySquint - 0.32) * 3.4),
    ),
  }));

  const happyCrescentStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, (soul.value.happySquint - 0.32) * 3.4)),
    transform: [{translateY: -soul.value.happySquint * 1.2}],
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

  // Back & Front Hemisphere Torus Weave transform (locked together on UI thread)
  const animatedStyle = useAnimatedStyle(() => {
    const current = motion.value;
    const s = soul.value;
    const wave = Math.sin(current.breathPhase) * (0.22 + current.energy * 0.68);
    const tremor =
      aiStateShared.value === 'ERROR'
        ? Math.sin(current.breathPhase * 19) * 2
        : 0;
    const pokeBounce =
      1 + Math.sin(s.pokePulse * Math.PI * 3.2) * 0.065 * s.pokePulse;
    const baseScale =
      (loop ? 1.18 : 1.23) *
      (animate ? current.expansion : target.value.expansion) *
      (1 + current.voice * 0.072) *
      (1 + wave * 0.018 + s.curiosity * 0.016) *
      pokeBounce;
    const tiltSquashX = 1 - Math.abs(s.gazeX) * 0.028;
    const tiltSquashY = 1 - Math.abs(s.gazeY) * 0.028;
    const organicAngle =
      current.phase +
      tilt.value * 9 +
      tremor +
      s.headTilt * 0.5 +
      s.emoteSpin +
      Math.sin(s.bioTime * 0.72) * (3.5 + s.curiosity * 5.5);

    return {
      transform: [
        {translateX: s.driftX * size * 0.022 + s.gazeX * size * 0.016},
        {translateY: s.driftY * size * 0.028 + s.gazeY * size * 0.016},
        {rotate: `${organicAngle}deg`},
        {scaleX: baseScale * (1 + wave * 0.018) * tiltSquashX},
        {scaleY: baseScale * (1 - wave * 0.012) * tiltSquashY},
      ],
    };
  });

  const resonance = useAnimatedStyle(() => {
    const beat = (1 + Math.sin(motion.value.breathPhase * 7)) * 0.5;
    const amp = motion.value.voice;
    return {
      opacity: 0.28 + amp * 0.55 + 0.15 * beat,
      transform: [
        {scaleX: 0.87 + 0.12 * beat + amp * 0.08},
        {scaleY: 0.48 + amp * 0.62 + beat * 0.25},
      ],
    };
  });
  const sparkStyle = useAnimatedStyle(() => {
    const t = motion.value.breathPhase;
    return {
      opacity: 0.75 + 0.24 * Math.sin(2 * t),
      transform: [
        {rotate: motion.value.phase * 2 + 'deg'},
        {scale: 1 + Math.sin(t) * 0.06 + motion.value.voice * 0.1},
      ],
    };
  });
  // Tactile Greeting / Touch Acoustic Ripple (clean smooth ring)
  const pokeRippleStyle = useAnimatedStyle(() => {
    const p = soul.value.pokePulse;
    return {
      opacity: p > 0.02 ? p * 0.58 : 0,
      transform: [{scale: 0.58 + (1 - p) * 0.46}],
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
    1.2,
    0.6,
    0,
    config.accentColor,
  );
  const irisUpperTone = iridescentThreadStop(
    config.baseColor,
    0.76,
    0.22,
    0.08,
    config.accentColor,
  );
  const coreAccent = loop
    ? '#172841'
    : signalColor(aiState, config.accentColor);
  const fiber = (index: number) => (
    <Strand
      key={index}
      id={gradientId + '-fiber-' + index}
      config={config}
      state={aiState}
      index={index}
      d={geometry.layers[index].d}
      small={size < 56}
    />
  );
  const layout = eyeLayout(config);
  const eyeWidth = (size * layout.width) / 200;
  const eyeHeight = (size * layout.height) / 200;
  const eyeTop = (size * layout.top) / 200;
  const leftEyeLeft = (size * (100 - layout.gap)) / 200 - eyeWidth / 2;
  const rightEyeLeft = (size * (100 + layout.gap)) / 200 - eyeWidth / 2;

  const expressionStyle = useAnimatedStyle(() => {
    const level = motion.value.voice;
    const speaking = aiStateShared.value === 'SPEAKING';
    return {
      transform: [
        {
          scaleY: speaking
            ? 0.34 + level * 1.36
            : 1 + soul.value.happySquint * 0.4,
        },
        {
          scaleX: speaking
            ? 1.18 - level * 0.36
            : 1 + soul.value.happySquint * 0.25,
        },
      ],
    };
  });

  const renderTwinEye = (side: 'left' | 'right') => (
    <Reanimated.View
      pointerEvents="none"
      testID={`thread-eye-${side}`}
      style={[
        styles.faceDetail,
        {
          left: side === 'left' ? leftEyeLeft : rightEyeLeft,
          top: eyeTop,
          width: eyeWidth,
          height: eyeHeight,
        },
        side === 'left' ? leftEyeAnimStyle : rightEyeAnimStyle,
      ]}>
      {/* Lifelike Multi-Layer Optical Eye (Iris Bowl + Velvet Pupil + Window Catchlight) */}
      <Reanimated.View style={[StyleSheet.absoluteFill, openIrisFadeStyle]}>
        <Svg width={eyeWidth} height={eyeHeight} viewBox="0 0 40 54">
          {loop ? (
            <PearlEye state={aiState} left={side === 'left'} />
          ) : (
            <CompanionEye
              id={gradientId + '-eye-' + side}
              signal={coreAccent}
            />
          )}
        </Svg>
      </Reanimated.View>

      {/* Warm Greeting / Smile Crescent (^ ^) */}
      <Reanimated.View style={[StyleSheet.absoluteFill, happyCrescentStyle]}>
        <Svg width={eyeWidth} height={eyeHeight} viewBox="0 0 40 54">
          <Path
            d="M 6,34 Q 20,13 34,34"
            fill="none"
            stroke={loop ? '#172841' : primaryHighlight}
            strokeWidth={6.2}
            strokeLinecap="round"
          />
          <Path
            d="M 8.5,33.5 Q 20,16 31.5,33.5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeOpacity={loop ? 0 : 0.92}
          />
        </Svg>
      </Reanimated.View>
    </Reanimated.View>
  );

  const artwork = (
    <View
      pointerEvents="none"
      style={[
        {width: size, height: size},
        aiState === 'STANDBY' && styles.standby,
      ]}>
      {animate &&
      size >= 84 &&
      SensorType?.GRAVITY != null &&
      !['THINKING', 'STANDBY'].includes(activity) ? (
        <GravitySway tilt={tilt} />
      ) : null}
      {aiState === 'SPEAKING' || aiState === 'LISTENING' ? (
        <Reanimated.View
          testID="thread-resonance"
          style={[StyleSheet.absoluteFill, resonance]}>
          <Svg width={size} height={size} viewBox="0 0 200 200">
            {[0, 1, 2].map(i => (
              <Path
                key={i}
                d={
                  'M' +
                  (8 + i * 7) +
                  ' 69 q-13 31 0 62 M' +
                  (192 - i * 7) +
                  ' 69 q13 31 0 62'
                }
                stroke={i === 1 ? config.accentColor : config.baseColor}
                strokeWidth={2.7}
                strokeLinecap="round"
                fill="none"
              />
            ))}
          </Svg>
        </Reanimated.View>
      ) : null}
      {/* Plane 0: Grounded Subsurface Floor Reflection */}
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
                  stopOpacity={Math.min(0.56, config.glow * 0.38)}
                />
                <Stop
                  offset="0.55"
                  stopColor={config.baseColor}
                  stopOpacity={config.glow * 0.18}
                />
                <Stop offset="1" stopColor={config.baseColor} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse
              cx={100}
              cy={186}
              rx={44}
              ry={5.5}
              fill={`url(#${gradientId}-floor)`}
            />
          </Svg>
        </Reanimated.View>
      ) : null}

      {/* Plane 1: Back-Hemisphere Torus Weave (recedes behind the 3D Optical Glass Sphere) */}
      <Reanimated.View
        pointerEvents="none"
        testID={`${testID}-back-motion`}
        style={[StyleSheet.absoluteFill, animatedStyle]}>
        <Svg
          width={size}
          height={size}
          viewBox={`0 0 ${THREAD_VIEWBOX_SIZE} ${THREAD_VIEWBOX_SIZE}`}>
          {loop ? (
            <>{fiber(0)}</>
          ) : (
            <>
              <Defs>
                {renderWeaveGradientDefs(backLayers, config, gradientId)}
              </Defs>
              {config.glow > 0 ? (
                <Path
                  testID="thread-halo"
                  d={geometry.glowD}
                  stroke={coreAccent}
                  strokeWidth={6 + config.glow * 3.6}
                  strokeOpacity={config.glow * 0.065}
                  fill="none"
                  strokeLinecap="round"
                />
              ) : null}
              {backLayers.map(({layer, index}) => (
                <DepthLayer
                  key={index}
                  layer={layer}
                  index={index}
                  config={config}
                  gradientId={gradientId}
                  motion={motion}
                />
              ))}
            </>
          )}
        </Svg>
      </Reanimated.View>

      {/* Near strands and light stream */}
      <Reanimated.View
        testID={`${testID}-motion`}
        style={[StyleSheet.absoluteFill, animatedStyle]}>
        <Svg
          testID={`${testID}-svg`}
          width={size}
          height={size}
          viewBox={`0 0 ${THREAD_VIEWBOX_SIZE} ${THREAD_VIEWBOX_SIZE}`}>
          {loop ? (
            <>{fiber(1)}</>
          ) : (
            <>
              <Defs>
                {renderWeaveGradientDefs(frontLayers, config, gradientId)}
              </Defs>
              {frontLayers.map(({layer, index}) => (
                <DepthLayer
                  key={index}
                  layer={layer}
                  index={index}
                  config={config}
                  gradientId={gradientId}
                  motion={motion}
                />
              ))}
              {isHero && config.glow > 0.12 ? (
                <CausticLightStream
                  glowD={geometry.glowD}
                  baseColor={config.baseColor}
                  accentColor={config.accentColor}
                  glow={config.glow}
                  soul={soul}
                />
              ) : null}
            </>
          )}
        </Svg>
      </Reanimated.View>
      {loop && isHero ? (
        <Reanimated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, sparkStyle]}>
          <Svg width={size} height={size} viewBox="0 0 200 200">
            <Sparks state={aiState} config={config} />
          </Svg>
        </Reanimated.View>
      ) : null}
      <Reanimated.View
        pointerEvents="none"
        testID="thread-optical-sphere"
        style={[StyleSheet.absoluteFill, opticalSphereStyle]}>
        <Svg width={size} height={size} viewBox="0 0 200 200">
          {loop ? (
            <Pearl id={gradientId} config={config} state={aiState} />
          ) : (
            <CompanionShell
              id={gradientId}
              config={config}
              signal={coreAccent}
            />
          )}
        </Svg>
      </Reanimated.View>

      {loop ? (
        <Reanimated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, animatedStyle]}>
          <Svg width={size} height={size} viewBox="0 0 200 200">
            {fiber(2)}
          </Svg>
        </Reanimated.View>
      ) : null}
      {/* Plane 3: Lifelike Ocular Stage inside the Optical Glass Sphere */}
      <Reanimated.View
        pointerEvents="none"
        testID="thread-soul-core"
        style={[StyleSheet.absoluteFill, coreParallaxStyle]}>
        {config.eyeStyle === 'EXPRESSIVE_PAIR' ? (
          <View
            pointerEvents="none"
            testID="thread-twin-eyes"
            style={StyleSheet.absoluteFill}>
            {renderTwinEye('left')}
            {renderTwinEye('right')}
            <Reanimated.View
              style={[
                styles.faceDetail,
                {
                  left: size * 0.42,
                  top: size * 0.55,
                  width: size * 0.16,
                  height: size * 0.09,
                },
                expressionStyle,
              ]}>
              <Svg
                width={size * 0.16}
                height={size * 0.09}
                viewBox="-16 -9 32 18">
                <Expression state={aiState} signal={coreAccent} pearl={loop} />
              </Svg>
            </Reanimated.View>
          </View>
        ) : null}

        {config.eyeStyle === 'SOUL_IRIS' ? (
          <Reanimated.View
            pointerEvents="none"
            testID="thread-single-iris"
            style={[StyleSheet.absoluteFill, singleIrisBlinkStyle]}>
            <Svg width={size} height={size} viewBox="0 0 200 200">
              <Defs>
                <RadialGradient id={`${gradientId}-mono-iris`}>
                  <Stop offset="0.25" stopColor={irisUpperTone} />
                  <Stop offset="0.78" stopColor={primaryHighlight} />
                  <Stop offset="1" stopColor={coreAccent} />
                </RadialGradient>
              </Defs>
              <Circle
                cx={100}
                cy={100}
                r={19.5 * config.eyeSize}
                fill={coreAccent}
                fillOpacity={0.2}
              />
              <Circle
                cx={100}
                cy={100}
                r={16 * config.eyeSize}
                fill={`url(#${gradientId}-mono-iris)`}
                fillOpacity={0.96}
              />
              <Circle
                cx={100}
                cy={100}
                r={12.5 * config.eyeSize}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={0.9}
                strokeOpacity={0.32}
              />
              <Circle
                cx={100}
                cy={100}
                r={7.4 * config.eyeSize}
                fill="#040711"
                fillOpacity={0.86}
              />
              <Circle
                cx={95.5}
                cy={95}
                r={3.2 * config.eyeSize}
                fill="#FFFFFF"
                fillOpacity={0.98}
              />
              <Circle
                cx={104.5}
                cy={104.5}
                r={1.4 * config.eyeSize}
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
              <Circle
                cx={100}
                cy={100}
                r={19 * config.eyeSize}
                fill={coreAccent}
                fillOpacity={0.18}
              />
              <Path
                d="M100,76 Q103,97 124,100 Q103,103 100,124 Q97,103 76,100 Q97,97 100,76 Z"
                fill={primaryHighlight}
                fillOpacity={0.94}
              />
              <Path
                d="M89,89 Q100,97 111,89 Q103,100 111,111 Q100,103 89,111 Q97,100 89,89 Z"
                fill="#FFFFFF"
                fillOpacity={0.72}
              />
              <Circle cx={100} cy={100} r={3.4} fill="#FFFFFF" />
            </Svg>
          </Reanimated.View>
        ) : null}
      </Reanimated.View>

      {isHero ? (
        <Reanimated.View
          pointerEvents="none"
          testID="thread-poke-ripple"
          style={[StyleSheet.absoluteFill, pokeRippleStyle]}>
          <Svg width={size} height={size} viewBox="0 0 200 200">
            <Circle
              cx={100}
              cy={100}
              r={76}
              fill="none"
              stroke={primaryHighlight}
              strokeWidth={1.3}
            />
          </Svg>
        </Reanimated.View>
      ) : null}
    </View>
  );

  if (interactive) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={labels.customizeLabel}
        onPressIn={touch}
        onTouchMove={follow}
        onPressOut={release}
        onPress={onPress}
        onLongPress={onLongPress}
        style={styles.interactive}>
        {artwork}
      </Pressable>
    );
  }
  return (
    <View
      testID={testID}
      accessible={false}
      onTouchStart={touch}
      onTouchMove={follow}
      onTouchEnd={release}
      onTouchCancel={release}>
      {artwork}
    </View>
  );
};

const LiveAvatar = observer((props: ThreadAvatarProps) => {
  const current = useThreadAvatarState(
    (props.size ?? 96) >= 56 && !props.paused,
  );
  return <AvatarArt {...props} {...current} />;
});

export const ThreadAvatar: React.FC<ThreadAvatarProps> = props =>
  props.live ? <LiveAvatar {...props} /> : <AvatarArt {...props} />;

const AvatarArt: React.FC<ThreadAvatarProps> = ({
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

  if (size < 56 || paused || config.motionSpeed === 0) {
    return (
      <StaticThreadAvatar
        size={size}
        config={config}
        aiState={aiState}
        onPress={onPress}
        onLongPress={onLongPress}
        testID={testID}
      />
    );
  }

  return (
    <AnimatedThreadAvatar
      size={size}
      config={config}
      aiState={aiState}
      audioAmplitude={audioAmplitude}
      emoteSignal={emoteSignal}
      paused={paused}
      onPress={onPress}
      onLongPress={onLongPress}
      testID={testID}
    />
  );
};

const styles = StyleSheet.create({
  standby: {opacity: 0.66},
  faceDetail: {position: 'absolute'},
  interactive: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
