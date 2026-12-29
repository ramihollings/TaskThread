import * as React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import {threadGlass} from '../../theme/threadGlass';
import {SuprButton, SuprSwitch, useSuprTheme} from '../SuprSurface';
import {FiberWings} from './LivingFiber';
import {InputSlider} from '../InputSlider';
import {Sheet} from '../Sheet';
import {ThreadAvatar, type ThreadEmoteTrigger} from './ThreadAvatar';
import {
  threadAvatarPreferences,
  useThreadAvatarConfig,
} from './avatarPreferences';
import {
  clampThreadAvatarConfig,
  DEFAULT_THREAD_AVATAR_CONFIG,
  DENSITY_MAX,
  DENSITY_MIN,
  GEOMETRY_PRESETS,
  THREAD_ACCENT_PALETTES,
  THREAD_PALETTES,
  THREAD_PERSONALITIES,
  THREAD_STYLE_PRESETS,
  type ThreadAiState,
  type ThreadAvatarConfig,
  type ThreadEmoteCode,
  type ThreadPersonality,
} from './threadKnot';

export interface ThreadCustomizationSheetProps {
  visible: boolean;
  config: ThreadAvatarConfig;
  onChange: (config: ThreadAvatarConfig) => void;
  onClose: () => void;
}

const SLIDER_DEBOUNCE_MS = 120;

const Choices = ({
  value,
  options,
  onChange,
}: {
  value: string;
  options: Array<{value: string; label: string; hint?: string}>;
  onChange: (value: string) => void;
}) => {
  const supr = useSuprTheme();
  return (
    <View style={styles.choices}>
      {options.map(option => {
        const selected = value === option.value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            accessibilityHint={option.hint}
            accessibilityState={{selected}}
            onPress={() => onChange(option.value)}
            style={[
              styles.choicePill,
              {
                borderRadius: supr.radii.rounded,
                borderWidth: supr.borderWidth.thin,
                borderColor: selected ? supr.colors.brand : supr.colors.border,
                backgroundColor: selected
                  ? supr.colors.surfaceRaised
                  : supr.colors.surface,
              },
            ]}>
            <Text
              style={{
                color: selected ? supr.colors.text : supr.colors.textMuted,
                fontSize: supr.typography.sizes.sm.fontSize,
                lineHeight: supr.typography.sizes.sm.lineHeight,
                fontWeight: selected
                  ? supr.typography.weights.semibold
                  : supr.typography.weights.medium,
              }}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

const states: Array<{value: ThreadAiState; label: string}> = [
  {value: 'IDLE', label: 'Idle'},
  {value: 'LISTENING', label: 'Listening'},
  {value: 'THINKING', label: 'Thinking'},
  {value: 'SPEAKING', label: 'Speaking'},
  {value: 'SUCCESS', label: 'Success'},
  {value: 'ERROR', label: 'Retry'},
  {value: 'STANDBY', label: 'Standby'},
  {value: 'FOCUS', label: 'Touch focus'},
];

const PERSONALITY_HINTS: Record<ThreadPersonality, string> = {
  CURIOUS: 'Tilts to listen and glances around between turns.',
  PLAYFUL: 'Bobs gently and spins when you greet it.',
  ZEN: 'Breathes slowly with a soft, steady gaze.',
  ENERGETIC: 'Moves with a quick pulse and lively glances.',
  FOCUSED: 'Holds eye contact and stays almost still.',
  DREAMY: 'Floats in a slow orbit until you start speaking.',
};
const personalities = THREAD_PERSONALITIES.map(value => ({
  value,
  label: value[0] + value.slice(1).toLowerCase(),
  hint: PERSONALITY_HINTS[value],
}));

const previewActions = [
  {
    id: 'emote-pet',
    label: 'Greet',
    accessibilityLabel: 'Greet avatar',
    code: 1,
  },
  {
    id: 'emote-tilt',
    label: 'Glance',
    accessibilityLabel: 'Curious head tilt',
    code: 3,
  },
  {
    id: 'emote-spin',
    label: 'Celebrate',
    accessibilityLabel: 'Spin avatar',
    code: 2,
  },
] as const;

const details = [
  'Movement',
  'Face',
  'Colors',
  'Finish',
  'Shape',
  'Expressions',
] as const;
type Detail = (typeof details)[number];
const sections = details.map(label => ({value: label, label}));

type NumericSliderKey =
  | 'density'
  | 'motionChaos'
  | 'motionSpeed'
  | 'glow'
  | 'strandWidth'
  | 'depth'
  | 'textureIntensity'
  | 'eyeSize'
  | 'eyeSpacing'
  | 'attentiveness'
  | 'coreDepth';

export const ThreadCustomizationSheet: React.FC<
  ThreadCustomizationSheetProps
> = ({visible, config: configProp, onChange, onClose}) => {
  const supr = useSuprTheme();
  const {width, height, fontScale} = useWindowDimensions();
  const glass = threadGlass[supr.mode];
  const previewId = 'preview' + React.useId().replace(/[^a-z0-9]/gi, '');
  const {colors, typography} = supr;
  const text = {
    color: colors.text,
    ...typography.sizes.base,
    fontWeight: typography.weights.medium,
  };
  const caption = {color: colors.textMuted, ...typography.sizes.sm};
  const {updateConfig, resetConfig, error} = useThreadAvatarConfig();
  const config = clampThreadAvatarConfig(configProp);
  const [previewIndex, setPreviewIndex] = React.useState(0);
  const {value: previewState, label: previewLabel} = states[previewIndex];
  const [detail, setDetail] = React.useState<Detail>();
  const avatarSize = Math.max(
    64,
    Math.min(detail ? 112 : 158, height * 0.2, width - 56),
  );
  const look = THREAD_STYLE_PRESETS.find(
    ({config: style}) =>
      config.geometryPreset.p === style.geometryPreset.p &&
      config.geometryPreset.q === style.geometryPreset.q &&
      config.baseColor === style.baseColor &&
      config.accentColor === style.accentColor &&
      config.eyeStyle === style.eyeStyle &&
      config.texture === style.texture &&
      config.dimension === style.dimension,
  );
  const resumeSpeed = React.useRef<number | undefined>(undefined);
  const [emoteSignal, setEmoteSignal] = React.useState<ThreadEmoteTrigger>({
    id: 0,
    code: 0,
  });
  const pendingSliderPatchRef = React.useRef<Partial<ThreadAvatarConfig>>({});

  const fireEmote = (code: ThreadEmoteCode) => {
    setEmoteSignal(prev => ({id: prev.id + 1, code}));
  };

  const update = (patch: Partial<ThreadAvatarConfig>) => {
    if (patch.motionSpeed === 0 && config.motionSpeed > 0) {
      resumeSpeed.current = config.motionSpeed;
    }
    const next = clampThreadAvatarConfig({...config, ...patch});
    updateConfig(patch);
    if (onChange !== updateConfig) {
      onChange(next);
    }
  };

  const flushPendingSliders = () => {
    const pending = pendingSliderPatchRef.current;
    if (Object.keys(pending).length > 0) {
      pendingSliderPatchRef.current = {};
      update(pending);
    }
  };

  const handleSliderImmediateChange = (key: NumericSliderKey, next: number) => {
    pendingSliderPatchRef.current = {
      ...pendingSliderPatchRef.current,
      [key]: next,
    };
  };

  const handleSliderValueChange = (key: NumericSliderKey, next: number) => {
    if (!(key in pendingSliderPatchRef.current)) {
      return;
    }
    const nextPending = {...pendingSliderPatchRef.current};
    delete nextPending[key];
    pendingSliderPatchRef.current = nextPending;
    update({[key]: next});
  };

  const applyLook = (style: ThreadAvatarConfig) => {
    resumeSpeed.current =
      style.motionSpeed || DEFAULT_THREAD_AVATAR_CONFIG.motionSpeed;
    const still =
      (pendingSliderPatchRef.current.motionSpeed ?? config.motionSpeed) === 0;
    pendingSliderPatchRef.current = {};
    update(still ? {...style, motionSpeed: 0} : style);
    fireEmote(1);
  };

  const shuffleLook = () => {
    const otherLooks = THREAD_STYLE_PRESETS.filter(
      preset => preset.config.baseColor !== config.baseColor,
    );
    applyLook(otherLooks[Math.floor(Math.random() * otherLooks.length)].config);
  };

  const close = () => {
    setDetail(undefined);
    setPreviewIndex(0);
    flushPendingSliders();
    setEmoteSignal({id: 0, code: 0});
    void threadAvatarPreferences.flush();
    onClose();
  };

  const reset = () => {
    setPreviewIndex(0);
    pendingSliderPatchRef.current = {};
    resumeSpeed.current = DEFAULT_THREAD_AVATAR_CONFIG.motionSpeed;
    resetConfig();
    if (onChange !== updateConfig) {
      onChange({...DEFAULT_THREAD_AVATAR_CONFIG});
    }
  };

  // A category switch unmounts the old sliders before their debounce fires.
  const show = (next?: Detail) => {
    flushPendingSliders();
    setDetail(next);
  };

  const section = (title: string, description?: string) => (
    <View style={styles.sectionHeading}>
      <Text
        style={{
          color: supr.colors.text,
          fontSize: supr.typography.sizes.base.fontSize,
          lineHeight: supr.typography.sizes.base.lineHeight,
          fontWeight: supr.typography.weights.semibold,
        }}>
        {title}
      </Text>
      {description ? (
        <Text
          style={{
            color: supr.colors.textMuted,
            fontSize: supr.typography.sizes.xs.fontSize,
            lineHeight: supr.typography.sizes.xs.lineHeight,
          }}>
          {description}
        </Text>
      ) : null}
    </View>
  );

  const paletteGrid = (
    key: 'baseColor' | 'accentColor',
    palettes: typeof THREAD_PALETTES,
  ) => (
    <View style={styles.paletteGrid}>
      {palettes.map(palette => {
        const selected = config[key] === palette.color;
        return (
          <TouchableOpacity
            key={palette.color}
            accessibilityRole="button"
            accessibilityLabel={palette.label}
            accessibilityState={{selected}}
            onPress={() => update({[key]: palette.color})}
            style={styles.paletteItem}>
            <View
              style={[
                styles.swatchRing,
                selected
                  ? {borderColor: supr.colors.brand}
                  : styles.swatchRingUnselected,
              ]}>
              <View style={[styles.swatch, {backgroundColor: palette.color}]} />
            </View>
            <Text
              numberOfLines={2}
              style={[
                styles.paletteLabel,
                {
                  color: selected ? supr.colors.text : supr.colors.textMuted,
                  fontSize: supr.typography.sizes.xs.fontSize,
                  lineHeight: supr.typography.sizes.xs.lineHeight,
                  fontWeight: selected
                    ? supr.typography.weights.semibold
                    : supr.typography.weights.medium,
                },
              ]}>
              {palette.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const slider = (
    id: string,
    label: string,
    min: number,
    max: number,
    key: NumericSliderKey,
    description: string,
  ) => (
    <InputSlider
      testID={id}
      label={label}
      accessibilityLabel={label}
      description={description}
      value={config[key]}
      min={min}
      max={max}
      step={key === 'density' ? 1 : 0.05}
      precision={key === 'density' ? 0 : 2}
      showInput={true}
      showRangeLabel={true}
      debounceMs={SLIDER_DEBOUNCE_MS}
      onImmediateChange={next => handleSliderImmediateChange(key, next)}
      onValueChange={next => handleSliderValueChange(key, next)}
    />
  );

  return (
    <Sheet
      isVisible={visible}
      onClose={close}
      title="Your avatar"
      showCloseButton={false}>
      {visible && (
        <>
          <Sheet.ScrollView
            testID="thread-customization-content"
            stickyHeaderIndices={
              detail && height >= 640 && fontScale <= 1.3 ? [0] : undefined
            }
            contentContainerStyle={styles.content}>
            <View style={{backgroundColor: colors.background}}>
              <Pressable
                testID="thread-next-expression"
                accessibilityRole="button"
                accessibilityLabel="Preview next expression"
                accessibilityValue={{
                  text:
                    previewLabel +
                    ', ' +
                    (previewIndex + 1) +
                    ' of ' +
                    states.length,
                }}
                onPress={() =>
                  setPreviewIndex(index => (index + 1) % states.length)
                }
                style={[
                  styles.previewStage,
                  {backgroundColor: glass.sky[1], borderColor: glass.edge},
                ]}>
                <View
                  testID="thread-customization-preview"
                  style={styles.stageArt}
                  pointerEvents="none">
                  <Svg
                    width="100%"
                    height="100%"
                    viewBox="0 0 400 200"
                    preserveAspectRatio="none">
                    <Defs>
                      <LinearGradient id={previewId} x2="100%" y2="65%">
                        <Stop offset="0" stopColor={glass.sky[0]} />
                        <Stop offset="0.5" stopColor={glass.sky[1]} />
                        <Stop offset="1" stopColor={glass.sky[2]} />
                      </LinearGradient>
                    </Defs>
                    <Rect
                      width={400}
                      height={200}
                      fill={'url(#' + previewId + ')'}
                    />
                    <FiberWings
                      id={previewId}
                      config={config}
                      state={previewState}
                      attention={false}
                      nodes={4}
                    />
                  </Svg>
                </View>
                <ThreadAvatar
                  testID="thread-customization-preview-avatar"
                  size={avatarSize}
                  config={config}
                  aiState={previewState}
                  audioAmplitude={
                    previewState === 'LISTENING' || previewState === 'SPEAKING'
                      ? 0.65
                      : undefined
                  }
                  emoteSignal={emoteSignal}
                />
                <Text
                  style={[
                    caption,
                    styles.previewCaption,
                    {color: colors.text},
                  ]}>
                  {previewIndex === 0 ? 'Tap to try expressions' : previewLabel}
                </Text>
              </Pressable>
            </View>
            {!detail ? (
              <View style={styles.basics}>
                <View style={styles.row}>
                  <Text style={text}>Look</Text>
                  <Text
                    style={[caption, styles.presetLabel]}
                    accessibilityLiveRegion="polite">
                    {look?.label ?? 'Custom'}
                  </Text>
                </View>
                <View style={styles.presets}>
                  {THREAD_STYLE_PRESETS.map(preset => {
                    const selected = look === preset;
                    return (
                      <Pressable
                        key={preset.id}
                        testID={'thread-style-' + preset.id}
                        accessibilityRole="button"
                        accessibilityLabel={preset.label}
                        accessibilityHint={preset.description}
                        accessibilityState={{selected}}
                        onPress={() => applyLook(preset.config)}
                        style={({pressed}) => [
                          styles.preset,
                          width < 348 && styles.narrow,
                          {
                            backgroundColor: selected
                              ? glass.selection
                              : pressed
                                ? colors.surfaceRaised
                                : 'transparent',
                            borderColor: selected
                              ? colors.brand
                              : 'transparent',
                          },
                        ]}>
                        <Svg
                          width={36}
                          height={36}
                          viewBox="0 0 36 36"
                          accessible={false}>
                          <Circle
                            cx={18}
                            cy={18}
                            r={18}
                            fill={threadGlass.dark.sky[1]}
                          />
                          <Ellipse
                            cx={18}
                            cy={18}
                            rx={15}
                            ry={8}
                            transform="rotate(-42 18 18)"
                            stroke={preset.config.baseColor}
                            strokeWidth={3}
                            fill="none"
                          />
                          <Ellipse
                            cx={18}
                            cy={18}
                            rx={15}
                            ry={8}
                            transform="rotate(42 18 18)"
                            stroke={preset.config.accentColor}
                            strokeWidth={3}
                            fill="none"
                          />
                          <Circle
                            cx={18}
                            cy={18}
                            r={7}
                            fill={threadGlass.light.sheet}
                          />
                          <Circle
                            cx={15.5}
                            cy={17}
                            r={1.25}
                            fill={threadGlass.dark.sky[1]}
                          />
                          <Circle
                            cx={20.5}
                            cy={17}
                            r={1.25}
                            fill={threadGlass.dark.sky[1]}
                          />
                        </Svg>
                      </Pressable>
                    );
                  })}
                </View>
                <View
                  style={[
                    styles.row,
                    styles.motion,
                    {borderTopColor: glass.edge},
                  ]}>
                  <Text style={text}>Motion</Text>
                  <SuprSwitch
                    testID="thread-motion-switch"
                    accessibilityLabel="Avatar motion"
                    checked={config.motionSpeed > 0}
                    onCheckedChange={enabled => {
                      update({
                        motionSpeed: enabled
                          ? (resumeSpeed.current ??
                            look?.config.motionSpeed ??
                            DEFAULT_THREAD_AVATAR_CONFIG.motionSpeed)
                          : 0,
                      });
                    }}
                  />
                </View>
              </View>
            ) : (
              <View
                testID="thread-advanced-controls"
                style={styles.advancedBody}>
                <Choices
                  value={detail}
                  options={sections}
                  onChange={value => show(value as Detail)}
                />
                {detail === 'Movement' && (
                  <>
                    <View
                      style={styles.personality}
                      testID="thread-personality-segmented">
                      {section(
                        'Personality',
                        config.motionSpeed === 0
                          ? 'Motion is paused. Increase the speed to preview.'
                          : PERSONALITY_HINTS[config.personality],
                      )}
                      <Choices
                        value={config.personality}
                        options={personalities}
                        onChange={value => {
                          const personality = value as ThreadPersonality;
                          update({personality});
                          if (personality === 'CURIOUS') fireEmote(3);
                          else if (
                            personality === 'PLAYFUL' ||
                            personality === 'ENERGETIC'
                          )
                            fireEmote(1);
                        }}
                      />
                    </View>
                    {section(
                      'Motion',
                      'Speed and energy work separately. Set speed to 0 for stillness.',
                    )}
                    {slider(
                      'thread-speed-slider',
                      'Movement speed',
                      0,
                      2,
                      'motionSpeed',
                      'How slowly or quickly your avatar turns',
                    )}
                    {slider(
                      'thread-motion-slider',
                      'Movement energy',
                      0,
                      1,
                      'motionChaos',
                      'How lively the breathing motion feels',
                    )}
                  </>
                )}
                {detail === 'Face' && (
                  <>
                    {section(
                      'Eyes',
                      'Choose how your avatar looks back at you.',
                    )}
                    <View testID="thread-eye-segmented">
                      <Choices
                        value={config.eyeStyle}
                        options={[
                          {value: 'EXPRESSIVE_PAIR', label: 'Twin eyes'},
                          {value: 'SOUL_IRIS', label: 'Living iris'},
                          {value: 'STAR_CORE', label: 'Star core'},
                          {value: 'MINIMAL_VOID', label: 'Pure void'},
                        ]}
                        onChange={eyeStyle => {
                          update({
                            eyeStyle:
                              eyeStyle as ThreadAvatarConfig['eyeStyle'],
                          });
                          fireEmote(1);
                        }}
                      />
                    </View>
                    {slider(
                      'thread-attentiveness-slider',
                      'Eye contact',
                      0,
                      1,
                      'attentiveness',
                      'How steadily your avatar holds your gaze',
                    )}
                    {slider(
                      'thread-eye-size-slider',
                      'Eye size',
                      0.75,
                      1.3,
                      'eyeSize',
                      'Size of the eyes inside the center',
                    )}
                    {config.eyeStyle === 'EXPRESSIVE_PAIR'
                      ? slider(
                          'thread-eye-spacing-slider',
                          'Eye spacing',
                          0.75,
                          1.3,
                          'eyeSpacing',
                          'Space between the left and right eyes',
                        )
                      : null}
                    {slider(
                      'thread-core-depth-slider',
                      'Center depth',
                      0,
                      1,
                      'coreDepth',
                      'Depth and gloss of the glass center',
                    )}
                  </>
                )}
                {detail === 'Colors' && (
                  <>
                    {section('Primary color')}
                    {paletteGrid('baseColor', THREAD_PALETTES)}
                    {section(
                      'Accent color',
                      'Secondary highlight color for the glow and rim.',
                    )}
                    {paletteGrid('accentColor', THREAD_ACCENT_PALETTES)}
                    <SuprButton
                      testID="thread-randomize-button"
                      variant="secondary"
                      accessibilityLabel="Shuffle appearance"
                      onPress={shuffleLook}>
                      Shuffle look
                    </SuprButton>
                  </>
                )}
                {detail === 'Finish' && (
                  <>
                    {section(
                      'Surface finish',
                      'Choose the look and feel of the strands.',
                    )}
                    <View testID="thread-texture-segmented">
                      <Choices
                        value={config.texture}
                        options={[
                          {value: 'LIQUID_GLASS', label: 'Liquid glass'},
                          {value: 'SILK_WEAVE', label: 'Spun silk'},
                          {value: 'STARDUST_GRAIN', label: 'Stardust'},
                          {value: 'BRUSHED_ALLOY', label: 'Brushed alloy'},
                          {value: 'BIO_PLASMA', label: 'Bio-plasma'},
                        ]}
                        onChange={texture =>
                          update({
                            texture: texture as ThreadAvatarConfig['texture'],
                          })
                        }
                      />
                    </View>
                    {slider(
                      'thread-texture-slider',
                      'Surface detail',
                      0,
                      1,
                      'textureIntensity',
                      'Strength of the surface texture',
                    )}
                    {section(
                      'Material',
                      'Choose a bright glow, brushed metal, or soft satin look.',
                    )}
                    <Choices
                      value={config.material}
                      options={[
                        {value: 'LUMINOUS', label: 'Luminous'},
                        {value: 'BRUSHED', label: 'Brushed'},
                        {value: 'SATIN', label: 'Satin'},
                      ]}
                      onChange={material =>
                        update({
                          material: material as ThreadAvatarConfig['material'],
                        })
                      }
                    />
                    {slider(
                      'thread-glow-slider',
                      'Glow',
                      0,
                      1,
                      'glow',
                      'Soft light around the edges',
                    )}
                  </>
                )}
                {detail === 'Shape' && (
                  <>
                    {section(
                      'Strands',
                      'Choose fine glowing strands or folded ribbons.',
                    )}
                    <View testID="thread-dimension-segmented">
                      <Choices
                        value={config.dimension}
                        options={[
                          {value: 'GLOWING_FIBERS', label: 'Glowing fibers'},
                          {value: 'ORIGAMI_RIBBON', label: 'Origami ribbon'},
                        ]}
                        onChange={dimension =>
                          update({
                            dimension:
                              dimension as ThreadAvatarConfig['dimension'],
                          })
                        }
                      />
                    </View>
                    {slider(
                      'thread-density-slider',
                      'Density',
                      DENSITY_MIN,
                      DENSITY_MAX,
                      'density',
                      'Number of strands in the weave',
                    )}
                    {slider(
                      'thread-width-slider',
                      'Strand thickness',
                      0.4,
                      2,
                      'strandWidth',
                      'From thin strands to bold ribbons',
                    )}
                    {section('Pattern')}
                    <View testID="thread-pattern-segmented">
                      <Choices
                        value={config.pattern}
                        options={[
                          {value: 'SOLID', label: 'Solid'},
                          {value: 'DASHED', label: 'Dashed'},
                          {value: 'DATA_STREAM', label: 'Data stream'},
                          {value: 'BRAIDED', label: 'Braided'},
                        ]}
                        onChange={pattern =>
                          update({
                            pattern: pattern as ThreadAvatarConfig['pattern'],
                          })
                        }
                      />
                    </View>
                    {section('Knot shape')}
                    <View testID="thread-geometry-segmented">
                      <Choices
                        value={`${config.geometryPreset.p}:${config.geometryPreset.q}`}
                        options={GEOMETRY_PRESETS.map(preset => ({
                          value: `${preset.p}:${preset.q}`,
                          label: preset.label,
                        }))}
                        onChange={value => {
                          const [p, q] = value.split(':').map(Number);
                          update({geometryPreset: {p, q}});
                        }}
                      />
                    </View>
                    {slider(
                      'thread-depth-slider',
                      '3D depth',
                      0,
                      1,
                      'depth',
                      'How rounded the weave looks',
                    )}
                  </>
                )}
                {detail === 'Expressions' && (
                  <>
                    {section(
                      'Preview state',
                      'Choose an expression for the preview above.',
                    )}
                    <Choices
                      value={previewState}
                      options={states}
                      onChange={value =>
                        setPreviewIndex(
                          states.findIndex(item => item.value === value),
                        )
                      }
                    />
                    {config.motionSpeed === 0 && (
                      <Text style={caption}>
                        Turn on Motion to try gestures.
                      </Text>
                    )}
                    <View style={styles.choices}>
                      {previewActions.map(
                        ({id, label, accessibilityLabel, code}) => (
                          <SuprButton
                            disabled={config.motionSpeed === 0}
                            key={id}
                            testID={'thread-' + id}
                            size="sm"
                            variant="secondary"
                            accessibilityLabel={accessibilityLabel}
                            onPress={() => fireEmote(code)}>
                            {label}
                          </SuprButton>
                        ),
                      )}
                    </View>
                  </>
                )}

                <SuprButton
                  testID="thread-reset-button"
                  variant="ghost"
                  onPress={reset}>
                  Reset to defaults
                </SuprButton>
              </View>
            )}
          </Sheet.ScrollView>

          <Sheet.Actions
            style={[styles.footer, {backgroundColor: colors.background}]}>
            {error && (
              <View
                testID="thread-avatar-save-status"
                accessibilityLiveRegion="polite">
                <Text style={[caption, {color: colors.danger}]}>{error}</Text>
                <SuprButton
                  variant="secondary"
                  onPress={() => {
                    void threadAvatarPreferences.flush();
                  }}>
                  Try again
                </SuprButton>
              </View>
            )}
            <View style={styles.footerButtons}>
              <Pressable
                testID="thread-advanced-expander"
                accessibilityRole="button"
                accessibilityState={{expanded: !!detail}}
                onPress={() => show(detail ? undefined : 'Movement')}
                style={styles.customize}>
                <Text
                  style={[text, styles.previewCaption, {color: colors.brand}]}>
                  {detail ? 'Back to looks' : 'Customize'}
                </Text>
              </Pressable>
              <View style={styles.done}>
                <SuprButton
                  testID="thread-done-button"
                  shape="pill"
                  onPress={close}>
                  Done
                </SuprButton>
              </View>
            </View>
          </Sheet.Actions>
        </>
      )}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  content: {paddingHorizontal: 16, paddingBottom: 10, gap: 14},
  previewStage: {
    alignItems: 'center',
    overflow: 'hidden',
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    paddingBottom: 12,
  },
  stageArt: {...StyleSheet.absoluteFillObject},
  previewCaption: {textAlign: 'center'},
  basics: {gap: 8},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 6,
  },
  motion: {paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth},
  presetLabel: {flexShrink: 1, textAlign: 'right'},
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 4,
  },
  preset: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    borderWidth: 2,
  },
  narrow: {marginHorizontal: '6%'},
  personality: {gap: 10},
  choices: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  choicePill: {
    flexGrow: 1,
    minWidth: 84,
    maxWidth: '100%',
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeading: {gap: 4, marginTop: 4},
  paletteGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  paletteItem: {
    width: '22%',
    minWidth: 68,
    flexGrow: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  swatchRing: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchRingUnselected: {borderColor: 'transparent'},
  swatch: {width: '100%', height: '100%', borderRadius: 16},
  paletteLabel: {textAlign: 'center'},
  advancedBody: {gap: 14},
  footer: {flexDirection: 'column', alignItems: 'stretch'},
  footerButtons: {flexDirection: 'row', gap: 10, alignItems: 'center'},
  customize: {flex: 1, minHeight: 48, justifyContent: 'center'},
  done: {flex: 1},
});
