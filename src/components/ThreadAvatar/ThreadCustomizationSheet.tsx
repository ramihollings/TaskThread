import * as React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import {useSuprTheme} from '../SuprSurface';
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
  THREAD_STYLE_PRESETS,
  type ThreadAiState,
  type ThreadAvatarConfig,
  type ThreadEmoteCode,
  type ThreadEyeStyle,
  type ThreadPattern,
  type ThreadPersonality,
  type ThreadTexture,
} from './threadKnot';

export interface ThreadCustomizationSheetProps {
  visible: boolean;
  config: ThreadAvatarConfig;
  onChange: (config: ThreadAvatarConfig) => void;
  onClose: () => void;
}

const SLIDER_DEBOUNCE_MS = 120;

const HARMONIC_COLOR_PAIRS: ReadonlyArray<{base: string; accent: string}> = [
  {base: '#1456F0', accent: '#729AF6'},
  {base: '#1456F0', accent: '#38BDF8'},
  {base: '#38BDF8', accent: '#729AF6'},
  {base: '#B7DDF2', accent: '#38BDF8'},
  {base: '#E9E5DF', accent: '#FFF8EB'},
  {base: '#FFE5B4', accent: '#FFF8EB'},
  {base: '#D7C3F1', accent: '#8B5CF6'},
  {base: '#8B5CF6', accent: '#F472B6'},
  {base: '#34D399', accent: '#38BDF8'},
  {base: '#E8AE8B', accent: '#FFF8EB'},
];

const Choices = ({
  value,
  options,
  onChange,
}: {
  value: string;
  options: Array<{value: string; label: string}>;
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
];

const PERSONALITY_LABELS: Record<ThreadPersonality, string> = {
  CURIOUS: 'Curious',
  PLAYFUL: 'Playful',
  ZEN: 'Zen',
  ENERGETIC: 'Energetic',
};

const TEXTURE_LABELS: Record<ThreadTexture, string> = {
  LIQUID_GLASS: 'Liquid glass',
  SILK_WEAVE: 'Spun silk',
  STARDUST_GRAIN: 'Stardust',
  BRUSHED_ALLOY: 'Brushed alloy',
  BIO_PLASMA: 'Bio-plasma',
};

const EYE_LABELS: Record<ThreadEyeStyle, string> = {
  EXPRESSIVE_PAIR: 'Twin eyes',
  SOUL_IRIS: 'Living iris',
  STAR_CORE: 'Star core',
  MINIMAL_VOID: 'Pure void',
};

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
  const {width} = useWindowDimensions();
  const {updateConfig, resetConfig, saving, error} = useThreadAvatarConfig();
  const config = clampThreadAvatarConfig(configProp);
  const [previewState, setPreviewState] = React.useState<ThreadAiState>('IDLE');
  const [showAdvanced, setShowAdvanced] = React.useState(false);
  const [emoteSignal, setEmoteSignal] = React.useState<ThreadEmoteTrigger>({
    id: 0,
    code: 0,
  });
  const pendingSliderPatchRef = React.useRef<Partial<ThreadAvatarConfig>>({});

  const fireEmote = (code: ThreadEmoteCode) => {
    setEmoteSignal(prev => ({id: prev.id + 1, code}));
  };

  const update = (patch: Partial<ThreadAvatarConfig>) => {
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

  const harmonizeCompanion = () => {
    pendingSliderPatchRef.current = {};
    const pick = <T,>(items: readonly T[]): T =>
      items[Math.floor(Math.random() * items.length)];
    const personalities: ThreadPersonality[] = [
      'CURIOUS',
      'PLAYFUL',
      'ZEN',
      'ENERGETIC',
    ];
    const eyes: ThreadEyeStyle[] = [
      'EXPRESSIVE_PAIR',
      'EXPRESSIVE_PAIR',
      'SOUL_IRIS',
      'STAR_CORE',
    ];
    const textures: ThreadTexture[] = [
      'LIQUID_GLASS',
      'SILK_WEAVE',
      'STARDUST_GRAIN',
      'BRUSHED_ALLOY',
      'BIO_PLASMA',
    ];
    const patterns: ThreadPattern[] = [
      'SOLID',
      'BRAIDED',
      'DASHED',
      'DATA_STREAM',
    ];
    const geo = pick(GEOMETRY_PRESETS);
    const pair = pick(HARMONIC_COLOR_PAIRS);
    const ribbon = Math.random() > 0.74;
    update({
      personality: pick(personalities),
      eyeStyle: pick(eyes),
      texture: pick(textures),
      textureIntensity: Number((0.55 + Math.random() * 0.35).toFixed(2)),
      baseColor: pair.base,
      accentColor: pair.accent,
      dimension: ribbon ? 'ORIGAMI_RIBBON' : 'GLOWING_FIBERS',
      pattern: pick(patterns),
      geometryPreset: {p: geo.p, q: geo.q},
      density: ribbon ? 8 : 14 + Math.floor(Math.random() * 8),
      glow: Number((0.4 + Math.random() * 0.4).toFixed(2)),
      motionSpeed: Number((0.5 + Math.random() * 0.55).toFixed(2)),
      motionChaos: Number((0.12 + Math.random() * 0.28).toFixed(2)),
      eyeSize: Number((0.92 + Math.random() * 0.22).toFixed(2)),
      eyeSpacing: Number((0.94 + Math.random() * 0.16).toFixed(2)),
      attentiveness: Number((0.72 + Math.random() * 0.24).toFixed(2)),
      coreDepth: Number((0.76 + Math.random() * 0.2).toFixed(2)),
    });
    fireEmote(1);
  };

  const close = () => {
    flushPendingSliders();
    void threadAvatarPreferences.flush();
    onClose();
  };

  const reset = () => {
    pendingSliderPatchRef.current = {};
    resetConfig();
    if (onChange !== updateConfig) {
      onChange({...DEFAULT_THREAD_AVATAR_CONFIG});
    }
  };

  const toggleAdvanced = () => {
    if (showAdvanced) {
      flushPendingSliders();
    }
    setShowAdvanced(prev => !prev);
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

  const slider = (
    id: string,
    label: string,
    value: number,
    min: number,
    max: number,
    key: Exclude<NumericSliderKey, 'density'>,
    description: string,
  ) => (
    <InputSlider
      testID={id}
      label={label}
      accessibilityLabel={label}
      description={description}
      value={value}
      min={min}
      max={max}
      step={0.05}
      precision={2}
      showInput={true}
      showRangeLabel={true}
      debounceMs={SLIDER_DEBOUNCE_MS}
      onImmediateChange={next => handleSliderImmediateChange(key, next)}
      onValueChange={next => handleSliderValueChange(key, next)}
    />
  );

  return (
    <Sheet isVisible={visible} onClose={close} title="Your Thread">
      {visible ? (
        <>
          <Sheet.ScrollView
            testID="thread-customization-content"
            contentContainerStyle={[
              styles.content,
              {backgroundColor: supr.colors.background},
            ]}>
            {/* Live Preview Stage */}
            <View
              testID="thread-customization-preview"
              style={[
                styles.previewStage,
                {
                  borderRadius: supr.radii.extraRounded,
                  backgroundColor: supr.colors.surface,
                  borderWidth: supr.borderWidth.thin,
                  borderColor: supr.colors.border,
                },
              ]}>
              <ThreadAvatar
                testID="thread-customization-preview-avatar"
                size={Math.min(184, width - 80)}
                config={config}
                aiState={previewState}
                emoteSignal={emoteSignal}
                paused={!visible}
                onPress={() => fireEmote(1)}
              />
              <Text
                style={[
                  styles.previewCaption,
                  {
                    color: supr.colors.textMuted,
                    fontSize: supr.typography.sizes.xs.fontSize,
                    lineHeight: supr.typography.sizes.xs.lineHeight,
                    fontWeight: supr.typography.weights.medium,
                  },
                ]}>
                {PERSONALITY_LABELS[config.personality]} ·{' '}
                {EYE_LABELS[config.eyeStyle]} · {TEXTURE_LABELS[config.texture]}
              </Text>
              <View style={styles.emoteBar}>
                <TouchableOpacity
                  testID="thread-emote-pet"
                  accessibilityRole="button"
                  accessibilityLabel="Greet avatar"
                  onPress={() => fireEmote(1)}
                  style={[
                    styles.emotePill,
                    {
                      borderRadius: supr.radii.circular,
                      borderWidth: supr.borderWidth.thin,
                      borderColor: supr.colors.border,
                      backgroundColor: supr.colors.surface,
                    },
                  ]}>
                  <Text
                    style={[styles.emotePillText, {color: supr.colors.text}]}>
                    Greet
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  testID="thread-emote-tilt"
                  accessibilityRole="button"
                  accessibilityLabel="Curious head tilt"
                  onPress={() => fireEmote(3)}
                  style={[
                    styles.emotePill,
                    {
                      borderRadius: supr.radii.circular,
                      borderWidth: supr.borderWidth.thin,
                      borderColor: supr.colors.border,
                      backgroundColor: supr.colors.surface,
                    },
                  ]}>
                  <Text
                    style={[styles.emotePillText, {color: supr.colors.text}]}>
                    Glance
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  testID="thread-emote-spin"
                  accessibilityRole="button"
                  accessibilityLabel="Spin avatar"
                  onPress={() => fireEmote(2)}
                  style={[
                    styles.emotePill,
                    {
                      borderRadius: supr.radii.circular,
                      borderWidth: supr.borderWidth.thin,
                      borderColor: supr.colors.border,
                      backgroundColor: supr.colors.surface,
                    },
                  ]}>
                  <Text
                    style={[styles.emotePillText, {color: supr.colors.text}]}>
                    Celebrate
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  testID="thread-randomize-button"
                  accessibilityRole="button"
                  accessibilityLabel="Shuffle appearance"
                  onPress={harmonizeCompanion}
                  style={[
                    styles.emotePill,
                    {
                      borderRadius: supr.radii.circular,
                      borderWidth: supr.borderWidth.thin,
                      borderColor: supr.colors.border,
                      backgroundColor: supr.colors.surface,
                    },
                  ]}>
                  <Text
                    style={[styles.emotePillText, {color: supr.colors.text}]}>
                    Shuffle
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* 1. Style Presets */}
            {section('Style', 'Pick a ready-made look for your Thread.')}
            <View style={styles.presets}>
              {THREAD_STYLE_PRESETS.map(preset => {
                const isSelected =
                  config.baseColor === preset.config.baseColor &&
                  config.eyeStyle === preset.config.eyeStyle &&
                  config.texture === preset.config.texture &&
                  config.dimension === preset.config.dimension;
                return (
                  <TouchableOpacity
                    key={preset.id}
                    testID={`thread-style-${preset.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={preset.label}
                    accessibilityState={{selected: isSelected}}
                    onPress={() => {
                      pendingSliderPatchRef.current = {};
                      update(preset.config);
                      fireEmote(1);
                    }}
                    style={[
                      styles.preset,
                      {
                        borderRadius: supr.radii.extraRounded,
                        borderWidth: supr.borderWidth.thin,
                        backgroundColor: isSelected
                          ? supr.colors.surfaceRaised
                          : supr.colors.surface,
                        borderColor: isSelected
                          ? supr.colors.brand
                          : supr.colors.border,
                      },
                    ]}>
                    <View style={styles.presetHeader}>
                      <View
                        style={[
                          styles.presetOrbDot,
                          {
                            backgroundColor:
                              preset.config.baseColor ??
                              DEFAULT_THREAD_AVATAR_CONFIG.baseColor,
                            borderColor:
                              preset.config.accentColor ??
                              DEFAULT_THREAD_AVATAR_CONFIG.accentColor,
                          },
                        ]}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.presetLabel,
                          {
                            color: supr.colors.text,
                            fontSize: supr.typography.sizes.sm.fontSize,
                            lineHeight: supr.typography.sizes.sm.lineHeight,
                            fontWeight: supr.typography.weights.semibold,
                          },
                        ]}>
                        {preset.label}
                      </Text>
                    </View>
                    <Text
                      numberOfLines={2}
                      style={{
                        color: supr.colors.textMuted,
                        fontSize: supr.typography.sizes.xs.fontSize,
                        lineHeight: supr.typography.sizes.xs.lineHeight,
                      }}>
                      {preset.description}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* 2. Personality */}
            {section('Personality')}
            <View testID="thread-personality-segmented">
              <Choices
                value={config.personality}
                options={[
                  {value: 'CURIOUS', label: 'Curious'},
                  {value: 'PLAYFUL', label: 'Playful'},
                  {value: 'ZEN', label: 'Zen'},
                  {value: 'ENERGETIC', label: 'Energetic'},
                ]}
                onChange={personality => {
                  update({
                    personality:
                      personality as ThreadAvatarConfig['personality'],
                  });
                  fireEmote(personality === 'PLAYFUL' ? 2 : 3);
                }}
              />
            </View>

            {/* 3. Primary color */}
            {section('Primary color')}
            <View style={styles.paletteGrid}>
              {THREAD_PALETTES.map(palette => {
                const selected = config.baseColor === palette.color;
                return (
                  <TouchableOpacity
                    key={palette.color}
                    accessibilityRole="button"
                    accessibilityLabel={palette.label}
                    accessibilityState={{selected}}
                    onPress={() => update({baseColor: palette.color})}
                    style={styles.paletteItem}>
                    <View
                      style={[
                        styles.swatchRing,
                        selected
                          ? {borderColor: supr.colors.brand}
                          : styles.swatchRingUnselected,
                      ]}>
                      <View
                        style={[
                          styles.swatch,
                          {backgroundColor: palette.color},
                        ]}
                      />
                    </View>
                    <Text
                      numberOfLines={2}
                      style={[
                        styles.paletteLabel,
                        {
                          color: selected
                            ? supr.colors.text
                            : supr.colors.textMuted,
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

            {/* 4. Progressive disclosure: Advanced expander */}
            <Pressable
              testID="thread-advanced-expander"
              accessibilityRole="button"
              accessibilityLabel="Advanced"
              accessibilityState={{expanded: showAdvanced}}
              onPress={toggleAdvanced}
              style={[
                styles.advancedToggle,
                {
                  borderRadius: supr.radii.extraRounded,
                  borderWidth: supr.borderWidth.thin,
                  borderColor: showAdvanced
                    ? supr.colors.brand
                    : supr.colors.border,
                  backgroundColor: showAdvanced
                    ? supr.colors.surfaceRaised
                    : supr.colors.surface,
                },
              ]}>
              <View style={styles.advancedToggleText}>
                <Text
                  style={{
                    color: supr.colors.text,
                    fontSize: supr.typography.sizes.base.fontSize,
                    lineHeight: supr.typography.sizes.base.lineHeight,
                    fontWeight: supr.typography.weights.semibold,
                  }}>
                  Advanced
                </Text>
                <Text
                  style={{
                    color: supr.colors.textMuted,
                    fontSize: supr.typography.sizes.xs.fontSize,
                    lineHeight: supr.typography.sizes.xs.lineHeight,
                  }}>
                  Eyes, finish, shape, and motion
                </Text>
              </View>
              <Text
                style={[
                  styles.advancedChevron,
                  {color: supr.colors.textMuted},
                ]}>
                {showAdvanced ? '▾' : '›'}
              </Text>
            </Pressable>

            {showAdvanced ? (
              <View
                testID="thread-advanced-controls"
                style={styles.advancedBody}>
                {section(
                  'Preview state',
                  'See how your Thread looks while listening, thinking, or speaking.',
                )}
                <Choices
                  value={previewState}
                  options={states}
                  onChange={value => setPreviewState(value as ThreadAiState)}
                />

                {section('Eyes', 'Choose how your Thread looks back at you.')}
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
                        eyeStyle: eyeStyle as ThreadAvatarConfig['eyeStyle'],
                      });
                      fireEmote(1);
                    }}
                  />
                </View>
                {slider(
                  'thread-attentiveness-slider',
                  'Eye contact',
                  config.attentiveness,
                  0,
                  1,
                  'attentiveness',
                  'How steadily your Thread holds your gaze',
                )}
                {slider(
                  'thread-eye-size-slider',
                  'Eye size',
                  config.eyeSize,
                  0.75,
                  1.3,
                  'eyeSize',
                  'Size of the eyes inside the center',
                )}
                {config.eyeStyle === 'EXPRESSIVE_PAIR'
                  ? slider(
                      'thread-eye-spacing-slider',
                      'Eye spacing',
                      config.eyeSpacing,
                      0.75,
                      1.3,
                      'eyeSpacing',
                      'Space between the left and right eyes',
                    )
                  : null}
                {slider(
                  'thread-core-depth-slider',
                  'Center depth',
                  config.coreDepth,
                  0,
                  1,
                  'coreDepth',
                  'Depth and gloss of the glass center',
                )}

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
                  config.textureIntensity,
                  0,
                  1,
                  'textureIntensity',
                  'Strength of the surface texture',
                )}

                {section(
                  'Accent color',
                  'Secondary highlight color for the glow and rim.',
                )}
                <View style={styles.paletteGrid}>
                  {THREAD_ACCENT_PALETTES.map(accent => {
                    const selected = config.accentColor === accent.color;
                    return (
                      <TouchableOpacity
                        key={accent.color}
                        accessibilityRole="button"
                        accessibilityLabel={accent.label}
                        accessibilityState={{selected}}
                        onPress={() => update({accentColor: accent.color})}
                        style={styles.paletteItem}>
                        <View
                          style={[
                            styles.swatchRing,
                            selected
                              ? {borderColor: supr.colors.brand}
                              : styles.swatchRingUnselected,
                          ]}>
                          <View
                            style={[
                              styles.swatch,
                              {backgroundColor: accent.color},
                            ]}
                          />
                        </View>
                        <Text
                          numberOfLines={2}
                          style={[
                            styles.paletteLabel,
                            {
                              color: selected
                                ? supr.colors.text
                                : supr.colors.textMuted,
                              fontSize: supr.typography.sizes.xs.fontSize,
                              lineHeight: supr.typography.sizes.xs.lineHeight,
                              fontWeight: selected
                                ? supr.typography.weights.semibold
                                : supr.typography.weights.medium,
                            },
                          ]}>
                          {accent.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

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
                  config.glow,
                  0,
                  1,
                  'glow',
                  'Soft light around the edges',
                )}

                {section(
                  'Shape',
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
                        dimension: dimension as ThreadAvatarConfig['dimension'],
                      })
                    }
                  />
                </View>
                <InputSlider
                  testID="thread-density-slider"
                  label="Density"
                  accessibilityLabel="Density"
                  description="Number of strands in the weave"
                  value={config.density}
                  min={DENSITY_MIN}
                  max={DENSITY_MAX}
                  step={1}
                  precision={0}
                  showInput={true}
                  showRangeLabel={true}
                  debounceMs={SLIDER_DEBOUNCE_MS}
                  onImmediateChange={density =>
                    handleSliderImmediateChange('density', density)
                  }
                  onValueChange={density =>
                    handleSliderValueChange('density', density)
                  }
                />
                {slider(
                  'thread-width-slider',
                  'Strand thickness',
                  config.strandWidth,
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
                  config.depth,
                  0,
                  1,
                  'depth',
                  'How rounded the weave looks',
                )}
                {section(
                  'Motion',
                  'Speed and energy work separately. Set speed to 0 for stillness.',
                )}
                {slider(
                  'thread-speed-slider',
                  'Movement speed',
                  config.motionSpeed,
                  0,
                  2,
                  'motionSpeed',
                  'How slowly or quickly your Thread turns',
                )}
                {slider(
                  'thread-motion-slider',
                  'Movement energy',
                  config.motionChaos,
                  0,
                  1,
                  'motionChaos',
                  'How lively the breathing motion feels',
                )}
              </View>
            ) : null}
          </Sheet.ScrollView>

          <Sheet.Actions
            style={[
              styles.footer,
              {
                backgroundColor: supr.colors.background,
                borderTopWidth: supr.borderWidth.thin,
                borderTopColor: supr.colors.border,
              },
            ]}>
            <View
              testID="thread-avatar-save-status"
              accessibilityLiveRegion="polite"
              style={styles.saveStatus}>
              <Text
                style={[
                  styles.saveStatusText,
                  {
                    color: error ? supr.colors.danger : supr.colors.textMuted,
                    fontSize: supr.typography.sizes.xs.fontSize,
                    lineHeight: supr.typography.sizes.xs.lineHeight,
                  },
                ]}>
                {error ??
                  (saving
                    ? 'Saving appearance…'
                    : 'Your companion follows you across every screen.')}
              </Text>
              {error ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void threadAvatarPreferences.flush();
                  }}
                  style={[
                    styles.retryButton,
                    {
                      borderRadius: supr.radii.rounded,
                      borderWidth: supr.borderWidth.thin,
                      borderColor: supr.colors.border,
                      backgroundColor: supr.colors.surfaceRaised,
                    },
                  ]}>
                  <Text
                    style={{
                      color: supr.colors.text,
                      fontSize: supr.typography.sizes.xs.fontSize,
                      fontWeight: supr.typography.weights.semibold,
                    }}>
                    Try again
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.footerButtons}>
              <Pressable
                testID="thread-reset-button"
                accessibilityRole="button"
                accessibilityLabel="Reset to defaults"
                onPress={reset}
                style={[
                  styles.footerButton,
                  {
                    borderRadius: supr.radii.rounded,
                    borderWidth: supr.borderWidth.thin,
                    borderColor: supr.colors.border,
                    backgroundColor: supr.colors.surface,
                  },
                ]}>
                <Text
                  style={{
                    color: supr.colors.text,
                    fontSize: supr.typography.sizes.sm.fontSize,
                    lineHeight: supr.typography.sizes.sm.lineHeight,
                    fontWeight: supr.typography.weights.semibold,
                  }}>
                  Reset to defaults
                </Text>
              </Pressable>
              <Pressable
                testID="thread-done-button"
                accessibilityRole="button"
                accessibilityLabel="Done"
                onPress={close}
                style={[
                  styles.footerButton,
                  {
                    borderRadius: supr.radii.rounded,
                    backgroundColor: supr.colors.brand,
                  },
                ]}>
                <Text
                  style={{
                    color: supr.colors.brandForeground,
                    fontSize: supr.typography.sizes.sm.fontSize,
                    lineHeight: supr.typography.sizes.sm.lineHeight,
                    fontWeight: supr.typography.weights.semibold,
                  }}>
                  Done
                </Text>
              </Pressable>
            </View>
          </Sheet.Actions>
        </>
      ) : null}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  content: {paddingHorizontal: 16, paddingBottom: 24, gap: 18},
  previewStage: {
    alignItems: 'center',
    paddingTop: 16,
    paddingBottom: 16,
    paddingHorizontal: 12,
    gap: 10,
  },
  previewCaption: {
    textAlign: 'center',
  },
  emoteBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
  emotePill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  emotePillText: {
    fontSize: 12,
    fontWeight: '500',
  },
  choices: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  choicePill: {
    flexGrow: 1,
    minWidth: 84,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeading: {gap: 4, marginTop: 4},
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  preset: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: 12,
    minHeight: 72,
    gap: 6,
  },
  presetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  presetOrbDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
  },
  presetLabel: {
    flex: 1,
  },
  paletteGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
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
  swatchRingUnselected: {
    borderColor: 'transparent',
  },
  swatch: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
  },
  paletteLabel: {
    textAlign: 'center',
  },
  advancedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  advancedToggleText: {
    flex: 1,
    gap: 2,
  },
  advancedChevron: {
    fontSize: 18,
    lineHeight: 20,
  },
  advancedBody: {
    gap: 18,
  },
  footer: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  saveStatus: {
    alignItems: 'center',
    gap: 6,
  },
  saveStatusText: {
    textAlign: 'center',
  },
  retryButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  footerButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  footerButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
});
