/**
 * Unified Optical Presence Sphere (`src/components/ThreadAvatar/ThreadAvatar.tsx`)
 *
 * One cohesive, lifelike, trustworthy companion anatomy across every screen:
 * 1. Back-hemisphere 3D Catmull-Rom torus filaments (`depth < 0.46`) receding behind the core.
 * 2. Translucent 3D obsidian-tinted Optical Glass Sphere (`coreDepth`) with dichroic rim
 *    refraction and physical upper-left glass dome specular reflection.
 * 3. Lifelike, calm, steady-contact ocular core (`advanceThreadSoul` dwell-gated gaze):
 *    layered iris bowl gradient, velvet dilating pupil, upper-lid contour, anchored
 *    window catchlights, natural synchronized blinks, and warm greet crescents.
 * 4. Front-hemisphere torus filaments (`depth >= 0.46`) cradling the optical sphere in
 *    true 3D depth occlusion, with physical surface finishes (Liquid Glass, Spun Silk,
 *    Stardust, Brushed Alloy, Bio-Plasma).
 *
 * Zero per-frame SVG path (`d`) regeneration — every frame mutates only transforms,
 * opacities, and dash offsets on the Reanimated UI thread.
 */
import * as React from 'react';
import {StyleSheet, TouchableOpacity, View} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import Reanimated, {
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
import {useAnimationGate} from './useAnimationGate';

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
  /** Explicit appearance for a preview; otherwise follows shared preferences. */
  config?: ThreadAvatarConfig;
  aiState?: ThreadAiState;
  audioAmplitude?: number;
  /** Optional external emote trigger (e.g. customization studio Greet / Spin / Glance). */
  emoteSignal?: ThreadEmoteTrigger;
  /** Pauses explicitly. Small avatars below 64dp are always static. */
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
  const counterRim = iridescentThreadStop(
    config.baseColor,
    0.92,
    0.1,
    0.48,
    config.accentColor,
  );
  const coreAccent =
    aiState === 'LISTENING'
      ? '#34D399'
      : aiState === 'ERROR'
        ? '#F59E0B'
        : primaryHighlight;

  const sphereCoreOpacity = 0.28 + config.coreDepth * 0.6;
  const sphereMidOpacity = 0.2 + config.coreDepth * 0.5;
  const domeHighlightOpacity = 0.14 + config.coreDepth * 0.3;

  const vbEyeW = THREAD_VIEWBOX_SIZE * 0.114 * config.eyeSize;
  const vbEyeH = THREAD_VIEWBOX_SIZE * 0.154 * config.eyeSize;
  const vbHalfGap = THREAD_VIEWBOX_SIZE * 0.072 * config.eyeSpacing;
  const vbEyeTop = THREAD_VIEWBOX_SIZE * 0.5 - vbEyeH * 0.52;
  const vbLeftEyeX = THREAD_VIEWBOX_SIZE * 0.5 - vbHalfGap - vbEyeW * 0.5;
  const vbRightEyeX = THREAD_VIEWBOX_SIZE * 0.5 + vbHalfGap - vbEyeW * 0.5;
  const eyeScaleX = vbEyeW / 40;
  const eyeScaleY = vbEyeH / 54;

  const renderStaticTwinEye = (side: 'left' | 'right') => (
    <G
      key={side}
      testID={`thread-eye-${side}`}
      transform={`translate(${side === 'left' ? vbLeftEyeX : vbRightEyeX}, ${vbEyeTop}) scale(${eyeScaleX}, ${eyeScaleY})`}>
      <Rect
        x={2}
        y={2}
        width={36}
        height={50}
        rx={18}
        fill={coreAccent}
        fillOpacity={0.22}
      />
      <Rect
        x={5}
        y={4}
        width={30}
        height={46}
        rx={15}
        fill={`url(#${gradientId}-iris)`}
      />
      <Path
        d="M 11,38 Q 20,46 29,38"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={2.4}
        strokeOpacity={0.42}
        strokeLinecap="round"
      />
      <Rect
        x={13.5}
        y={15.5}
        width={13}
        height={22}
        rx={6.5}
        fill="#040711"
        fillOpacity={0.82}
      />
      <Path
        d="M 7.5,13.5 Q 20,6.5 32.5,13.5"
        fill="none"
        stroke="#040711"
        strokeWidth={2.1}
        strokeOpacity={0.25}
        strokeLinecap="round"
      />
      <Circle cx={14.5} cy={16} r={4.1} fill="#FFFFFF" fillOpacity={0.98} />
      <Circle cx={25.2} cy={34} r={1.8} fill="#FFFFFF" fillOpacity={0.78} />
    </G>
  );

  const artwork = (
    <View style={{width: size, height: size}}>
      <Svg
        testID={`${testID}-svg`}
        width={size}
        height={size}
        viewBox={`0 0 ${THREAD_VIEWBOX_SIZE} ${THREAD_VIEWBOX_SIZE}`}>
        <Defs>
          {renderWeaveGradientDefs(
            [...backLayers, ...frontLayers],
            config,
            gradientId,
          )}
          <RadialGradient
            id={`${gradientId}-optical-body`}
            cx="46%"
            cy="42%"
            r="56%">
            <Stop
              offset="0"
              stopColor="#040711"
              stopOpacity={sphereCoreOpacity}
            />
            <Stop
              offset="0.64"
              stopColor={shadeThreadColor(config.baseColor, 0.18)}
              stopOpacity={sphereMidOpacity}
            />
            <Stop
              offset="0.9"
              stopColor={shadeThreadColor(config.baseColor, 0.55)}
              stopOpacity={0.22 + config.coreDepth * 0.24}
            />
            <Stop
              offset="1"
              stopColor={primaryHighlight}
              stopOpacity={0.14 + config.glow * 0.16}
            />
          </RadialGradient>
          <LinearGradient
            id={`${gradientId}-optical-rim`}
            x1="0.15"
            y1="0.1"
            x2="0.85"
            y2="0.9">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.55} />
            <Stop
              offset="0.45"
              stopColor={primaryHighlight}
              stopOpacity={0.35}
            />
            <Stop offset="1" stopColor={counterRim} stopOpacity={0.28} />
          </LinearGradient>
          <RadialGradient id={`${gradientId}-inner-aura`}>
            <Stop
              offset="0"
              stopColor={coreAccent}
              stopOpacity={0.24 + config.glow * 0.2}
            />
            <Stop
              offset="0.7"
              stopColor={config.baseColor}
              stopOpacity={0.08}
            />
            <Stop offset="1" stopColor={config.baseColor} stopOpacity={0} />
          </RadialGradient>
          {config.eyeStyle === 'EXPRESSIVE_PAIR' ? (
            <LinearGradient
              id={`${gradientId}-iris`}
              x1="0.5"
              y1="0"
              x2="0.5"
              y2="1">
              <Stop offset="0" stopColor={irisUpperTone} stopOpacity={0.96} />
              <Stop
                offset="0.52"
                stopColor={primaryHighlight}
                stopOpacity={0.98}
              />
              <Stop offset="1" stopColor={coreAccent} stopOpacity={1} />
            </LinearGradient>
          ) : null}
          {config.eyeStyle === 'SOUL_IRIS' ? (
            <RadialGradient id={`${gradientId}-mono-iris`}>
              <Stop offset="0.25" stopColor={irisUpperTone} />
              <Stop offset="0.78" stopColor={primaryHighlight} />
              <Stop offset="1" stopColor={coreAccent} />
            </RadialGradient>
          ) : null}
        </Defs>

        {/* Back-hemisphere weave */}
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

        {/* Optical glass sphere */}
        <G testID="thread-optical-sphere">
          <Circle
            cx={100}
            cy={100}
            r={47}
            fill={`url(#${gradientId}-optical-body)`}
          />
          <Circle
            cx={100}
            cy={102}
            r={38}
            fill={`url(#${gradientId}-inner-aura)`}
          />
          <Circle
            cx={100}
            cy={100}
            r={46.5}
            fill="none"
            stroke={`url(#${gradientId}-optical-rim)`}
            strokeWidth={1.15}
          />
        </G>

        {/* Eye core */}
        {config.eyeStyle === 'EXPRESSIVE_PAIR' ? (
          <G testID="thread-twin-eyes">
            {renderStaticTwinEye('left')}
            {renderStaticTwinEye('right')}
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

        {/* Glass dome highlight */}
        <Path
          d="M 67,79 A 40,40 0 0 1 124,65"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={1.8}
          strokeOpacity={domeHighlightOpacity}
          strokeLinecap="round"
        />
        <Path
          d="M 78,134 A 40,40 0 0 0 129,127"
          fill="none"
          stroke={counterRim}
          strokeWidth={1.1}
          strokeOpacity={domeHighlightOpacity * 0.55}
          strokeLinecap="round"
        />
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
  aiState,
  audioAmplitude,
  emoteSignal,
  paused,
  onPress,
  onLongPress,
  testID,
}) => {
  const shouldAnimate = useAnimationGate({
    onBackground: () => {
      void threadAvatarPreferences.flush();
    },
  });

  // Appearance-only changes do not rebuild the projected 3D torus knot.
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
  const pokeImpulse = useSharedValue(0);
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
        attentivenessShared.value,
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
      attentivenessShared,
    ],
  );

  const frame = useFrameCallback(onFrame, false);
  const animate = !paused && shouldAnimate && config.motionSpeed > 0;

  React.useEffect(() => {
    frame.setActive(animate);
    return () => frame.setActive(false);
  }, [animate, frame]);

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
      1 + Math.sin(m.breathPhase) * 0.016 + s.pokePulse * 0.045;
    return {
      transform: [
        {translateX: s.driftX * size * 0.022 + s.gazeX * size * 0.012},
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
      Math.sin(m.breathPhase * 1.3) * 0.024 +
      s.curiosity * 0.04 +
      s.pokePulse * 0.08;
    return {
      opacity: 0.92 + s.curiosity * 0.06 + s.pokePulse * 0.02,
      transform: [
        {translateX: s.driftX * size * 0.022 + s.gazeX * size * 0.056},
        {translateY: s.driftY * size * 0.028 + s.gazeY * size * 0.052},
        {rotate: `${s.headTilt * 0.68}deg`},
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
    opacity: Math.max(0, 1 - soul.value.happySquint * 1.15),
  }));

  const happyCrescentStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, soul.value.happySquint * 1.25),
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
    const pokeBounce =
      1 + Math.sin(s.pokePulse * Math.PI * 3.2) * 0.065 * s.pokePulse;
    const baseScale =
      current.expansion * (1 + wave * 0.018 + s.curiosity * 0.016) * pokeBounce;
    const tiltSquashX = 1 - Math.abs(s.gazeX) * 0.028;
    const tiltSquashY = 1 - Math.abs(s.gazeY) * 0.028;
    const organicAngle =
      current.phase +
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
  const counterRim = iridescentThreadStop(
    config.baseColor,
    0.92,
    0.1,
    0.48,
    config.accentColor,
  );
  const coreAccent =
    aiState === 'LISTENING'
      ? '#34D399'
      : aiState === 'ERROR'
        ? '#F59E0B'
        : primaryHighlight;

  const eyeWidth = size * 0.114 * config.eyeSize;
  const eyeHeight = size * 0.154 * config.eyeSize;
  const halfEyeGap = size * 0.072 * config.eyeSpacing;
  const eyeTop = size * 0.5 - eyeHeight * 0.52;
  const leftEyeLeft = size * 0.5 - halfEyeGap - eyeWidth * 0.5;
  const rightEyeLeft = size * 0.5 + halfEyeGap - eyeWidth * 0.5;

  const sphereCoreOpacity = 0.28 + config.coreDepth * 0.6;
  const sphereMidOpacity = 0.2 + config.coreDepth * 0.5;
  const domeHighlightOpacity = 0.14 + config.coreDepth * 0.3;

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
      {/* Lifelike Multi-Layer Optical Eye (Iris Bowl + Velvet Pupil + Window Catchlight) */}
      <Reanimated.View style={[StyleSheet.absoluteFill, openIrisFadeStyle]}>
        <Svg width={eyeWidth} height={eyeHeight} viewBox="0 0 40 54">
          <Defs>
            <LinearGradient
              id={`${gradientId}-iris-${side}`}
              x1="0.5"
              y1="0"
              x2="0.5"
              y2="1">
              <Stop offset="0" stopColor={irisUpperTone} stopOpacity={0.96} />
              <Stop
                offset="0.52"
                stopColor={primaryHighlight}
                stopOpacity={0.98}
              />
              <Stop offset="1" stopColor={coreAccent} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          {/* Subsurface ocular glow */}
          <Rect
            x={2}
            y={2}
            width={36}
            height={50}
            rx={18}
            fill={coreAccent}
            fillOpacity={0.22}
          />
          {/* Sculpted optical iris body */}
          <Rect
            x={5}
            y={4}
            width={30}
            height={46}
            rx={15}
            fill={`url(#${gradientId}-iris-${side})`}
          />
          {/* Lower iris caustic bowl reflection */}
          <Path
            d="M 11,38 Q 20,46 29,38"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={2.4}
            strokeOpacity={0.42}
            strokeLinecap="round"
          />
          {/* Velvet dilating pupil center for calm, trustworthy focal depth */}
          <Rect
            x={13.5}
            y={15.5}
            width={13}
            height={22}
            rx={6.5}
            fill="#040711"
            fillOpacity={0.82}
          />
          {/* Upper eyelid socket contour */}
          <Path
            d="M 7.5,13.5 Q 20,6.5 32.5,13.5"
            fill="none"
            stroke="#040711"
            strokeWidth={2.1}
            strokeOpacity={0.25}
            strokeLinecap="round"
          />
          {/* Anchored upper-left window catchlight + subtle lower-right bounce */}
          <Circle cx={14.5} cy={16} r={4.1} fill="#FFFFFF" fillOpacity={0.98} />
          <Circle cx={25.2} cy={34} r={1.8} fill="#FFFFFF" fillOpacity={0.78} />
        </Svg>
      </Reanimated.View>

      {/* Warm Greeting / Smile Crescent (^ ^) */}
      <Reanimated.View style={[StyleSheet.absoluteFill, happyCrescentStyle]}>
        <Svg width={eyeWidth} height={eyeHeight} viewBox="0 0 40 54">
          <Path
            d="M 6,34 Q 20,13 34,34"
            fill="none"
            stroke={primaryHighlight}
            strokeWidth={6.2}
            strokeLinecap="round"
          />
          <Path
            d="M 8.5,33.5 Q 20,16 31.5,33.5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeOpacity={0.92}
          />
        </Svg>
      </Reanimated.View>
    </Reanimated.View>
  );

  const artwork = (
    <View style={{width: size, height: size}}>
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
          <Defs>{renderWeaveGradientDefs(backLayers, config, gradientId)}</Defs>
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
        </Svg>
      </Reanimated.View>

      {/* Plane 2: Unified 3D Translucent Optical Glass Sphere */}
      <Reanimated.View
        pointerEvents="none"
        testID="thread-optical-sphere"
        style={[StyleSheet.absoluteFill, opticalSphereStyle]}>
        <Svg width={size} height={size} viewBox="0 0 200 200">
          <Defs>
            <RadialGradient
              id={`${gradientId}-optical-body`}
              cx="46%"
              cy="42%"
              r="56%">
              <Stop
                offset="0"
                stopColor="#040711"
                stopOpacity={sphereCoreOpacity}
              />
              <Stop
                offset="0.64"
                stopColor={shadeThreadColor(config.baseColor, 0.18)}
                stopOpacity={sphereMidOpacity}
              />
              <Stop
                offset="0.9"
                stopColor={shadeThreadColor(config.baseColor, 0.55)}
                stopOpacity={0.22 + config.coreDepth * 0.24}
              />
              <Stop
                offset="1"
                stopColor={primaryHighlight}
                stopOpacity={0.14 + config.glow * 0.16}
              />
            </RadialGradient>
            <LinearGradient
              id={`${gradientId}-optical-rim`}
              x1="0.15"
              y1="0.1"
              x2="0.85"
              y2="0.9">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.55} />
              <Stop
                offset="0.45"
                stopColor={primaryHighlight}
                stopOpacity={0.35}
              />
              <Stop offset="1" stopColor={counterRim} stopOpacity={0.28} />
            </LinearGradient>
            <RadialGradient id={`${gradientId}-inner-aura`}>
              <Stop
                offset="0"
                stopColor={coreAccent}
                stopOpacity={0.24 + config.glow * 0.2}
              />
              <Stop
                offset="0.7"
                stopColor={config.baseColor}
                stopOpacity={0.08}
              />
              <Stop offset="1" stopColor={config.baseColor} stopOpacity={0} />
            </RadialGradient>
          </Defs>

          {/* Translucent dark glass sphere occluding rear filaments */}
          <Circle
            cx={100}
            cy={100}
            r={47}
            fill={`url(#${gradientId}-optical-body)`}
          />
          {/* Soft internal bioluminescent depth pool */}
          <Circle
            cx={100}
            cy={102}
            r={38}
            fill={`url(#${gradientId}-inner-aura)`}
          />
          {/* Dichroic optical glass rim refraction */}
          <Circle
            cx={100}
            cy={100}
            r={46.5}
            fill="none"
            stroke={`url(#${gradientId}-optical-rim)`}
            strokeWidth={1.15}
          />
        </Svg>
      </Reanimated.View>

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

      {/* Plane 4: Front-Hemisphere Torus Weave + Subtle Specular Glass Dome */}
      <Reanimated.View
        testID={`${testID}-motion`}
        style={[StyleSheet.absoluteFill, animatedStyle]}>
        <Svg
          testID={`${testID}-svg`}
          width={size}
          height={size}
          viewBox={`0 0 ${THREAD_VIEWBOX_SIZE} ${THREAD_VIEWBOX_SIZE}`}>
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
        </Svg>
      </Reanimated.View>

      {/* Plane 5: Stationary Curved Glass Dome Highlight + Clean Greeting Ripple */}
      <Reanimated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, opticalSphereStyle]}>
        <Svg width={size} height={size} viewBox="0 0 200 200">
          <Path
            d="M 67,79 A 40,40 0 0 1 124,65"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={1.8}
            strokeOpacity={domeHighlightOpacity}
            strokeLinecap="round"
          />
          <Path
            d="M 78,134 A 40,40 0 0 0 129,127"
            fill="none"
            stroke={counterRim}
            strokeWidth={1.1}
            strokeOpacity={domeHighlightOpacity * 0.55}
            strokeLinecap="round"
          />
        </Svg>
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

  if (size < 64) {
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
  interactive: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
