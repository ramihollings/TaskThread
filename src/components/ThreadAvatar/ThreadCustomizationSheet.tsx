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
  /** Optional custom sheet title (defaults to "Your Thread"). */
  title?: string;
  /** Optional status caption shown in the footer when editing a scoped persona. */
  statusText?: string;
  /** Optional label for the reset action (defaults to "Reset to defaults"). */
  resetLabel?: string;
  /** Optional reset callback for scoped per-Pal editing (clears override instead of global reset). */
  onReset?: () => void;
  /** When false, edits and resets stay scoped to onChange/onReset without mutating global preferences. */
  persistGlobal?: boolean;
}

type StudioTab = 'all' | 'soul' | 'texture' | 'sculpture';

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
                  ? supr.colors.brand
                  : supr.colors.surfaceRaised,
              },
            ]}>
            <Text
              style={{
                color: selected
                  ? supr.colors.brandForeground
                  : supr.colors.text,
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
> = ({
  visible,
  config: configProp,
  onChange,
  onClose,
  title = 'Your Thread',
  statusText,
  resetLabel = 'Reset to defaults',
  onReset,
  persistGlobal = true,
}) => {
  const supr = useSuprTheme();
  const {width} = useWindowDimensions();
  const {updateConfig, resetConfig, saving, error} = useThreadAvatarConfig();
  const config = clampThreadAvatarConfig(configProp);
  const [previewState, setPreviewState] = React.useState<ThreadAiState>('IDLE');
  const [studioTab, setStudioTab] = React.useState<StudioTab>('all');
  const [emoteSignal, setEmoteSignal] = React.useState<ThreadEmoteTrigger>({
    id: 0,
    code: 0,
  });

  const fireEmote = (code: ThreadEmoteCode) => {
    setEmoteSignal(prev => ({id: prev.id + 1, code}));
  };

  const update = (patch: Partial<ThreadAvatarConfig>) => {
    const next = clampThreadAvatarConfig({...config, ...patch});
    if (persistGlobal) {
      updateConfig(patch);
      if (onChange !== updateConfig) {
        onChange(next);
      }
    } else {
      onChange(next);
    }
  };

  const harmonizeCompanion = () => {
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
    if (persistGlobal) {
      void threadAvatarPreferences.flush();
    }
    onClose();
  };
  const reset = () => {
    if (onReset) {
      onReset();
      return;
    }
    if (persistGlobal) {
      resetConfig();
      if (onChange !== updateConfig) {
        onChange({...DEFAULT_THREAD_AVATAR_CONFIG});
      }
    } else {
      onChange({...DEFAULT_THREAD_AVATAR_CONFIG});
    }
  };

  const section = (headingTitle: string, description?: string) => (
    <View style={styles.sectionHeading}>
      <Text
        style={{
          color: supr.colors.text,
          fontSize: supr.typography.sizes.base.fontSize,
          lineHeight: supr.typography.sizes.base.lineHeight,
          fontWeight: supr.typography.weights.semibold,
        }}>
        {headingTitle}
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
    key: NumericSliderKey,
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
      showInput={false}
      debounceMs={0}
      onValueChange={next => update({[key]: next})}
    />
  );

  const showSoul = studioTab === 'all' || studioTab === 'soul';
  const showTexture = studioTab === 'all' || studioTab === 'texture';
  const showSculpture = studioTab === 'all' || studioTab === 'sculpture';

  return (
    <Sheet isVisible={visible} onClose={close} title={title}>
      <Sheet.ScrollView
        testID="thread-customization-content"
        contentContainerStyle={[
          styles.content,
          {backgroundColor: supr.colors.background},
        ]}>
        {/* Unified Optical Presence Preview Stage */}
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
          <Text
            style={[
              styles.eyebrow,
              {
                color: supr.colors.brand,
                fontWeight: supr.typography.weights.bold,
              },
            ]}>
            OPTICAL PRESENCE STUDIO
          </Text>
          <ThreadAvatar
            testID="thread-customization-preview-avatar"
            size={Math.min(212, width - 64)}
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
                fontWeight: supr.typography.weights.semibold,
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
                  backgroundColor: supr.colors.surfaceRaised,
                },
              ]}>
              <Text style={[styles.emotePillText, {color: supr.colors.text}]}>
                ✦ Greet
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
                  backgroundColor: supr.colors.surfaceRaised,
                },
              ]}>
              <Text style={[styles.emotePillText, {color: supr.colors.text}]}>
                ◔ Glance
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
                  backgroundColor: supr.colors.surfaceRaised,
                },
              ]}>
              <Text style={[styles.emotePillText, {color: supr.colors.text}]}>
                ↻ Celebrate
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="thread-randomize-button"
              accessibilityRole="button"
              accessibilityLabel="Harmonize appearance"
              onPress={harmonizeCompanion}
              style={[
                styles.emotePill,
                {
                  borderRadius: supr.radii.circular,
                  borderWidth: supr.borderWidth.thin,
                  borderColor: supr.colors.brand,
                  backgroundColor: supr.colors.brand,
                },
              ]}>
              <Text
                style={[
                  styles.emotePillText,
                  {color: supr.colors.brandForeground},
                ]}>
                ⚡ Harmonize
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <Choices
          value={previewState}
          options={states}
          onChange={value => setPreviewState(value as ThreadAiState)}
        />

        {/* Focus Filter Tabs */}
        <View style={styles.tabRow}>
          {(
            [
              {id: 'all', label: 'All studio'},
              {id: 'soul', label: 'Identity & gaze'},
              {id: 'texture', label: 'Optics & finish'},
              {id: 'sculpture', label: 'Weave & motion'},
            ] as const
          ).map(tab => {
            const active = studioTab === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{selected: active}}
                onPress={() => setStudioTab(tab.id)}
                style={[
                  styles.tabChip,
                  {
                    borderRadius: supr.radii.circular,
                    borderWidth: supr.borderWidth.thin,
                    backgroundColor: active
                      ? supr.colors.brand
                      : supr.colors.surface,
                    borderColor: active
                      ? supr.colors.brand
                      : supr.colors.border,
                  },
                ]}>
                <Text
                  style={{
                    color: active
                      ? supr.colors.brandForeground
                      : supr.colors.textMuted,
                    fontSize: supr.typography.sizes.xs.fontSize,
                    lineHeight: supr.typography.sizes.xs.lineHeight,
                    fontWeight: active
                      ? supr.typography.weights.semibold
                      : supr.typography.weights.medium,
                  }}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {showSoul ? (
          <>
            {section(
              'Companion archetypes',
              'Unified optical identities tuned for warmth, clarity, and trust.',
            )}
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
                      update(preset.config);
                      fireEmote(1);
                    }}
                    style={[
                      styles.preset,
                      {
                        borderRadius: supr.radii.extraRounded,
                        borderWidth: supr.borderWidth.thin,
                        backgroundColor: supr.colors.surface,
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
                        style={{
                          color: supr.colors.text,
                          fontSize: supr.typography.sizes.sm.fontSize,
                          lineHeight: supr.typography.sizes.sm.lineHeight,
                          fontWeight: supr.typography.weights.semibold,
                        }}>
                        {preset.label}
                      </Text>
                    </View>
                    <Text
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

            {section(
              'Demeanor',
              'Shapes breathing cadence, poised head-tilts, and blink rhythm.',
            )}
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

            {section(
              'Ocular architecture',
              'Choose how your companion holds gaze inside its 3D optical glass sphere.',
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
                    eyeStyle: eyeStyle as ThreadAvatarConfig['eyeStyle'],
                  });
                  fireEmote(1);
                }}
              />
            </View>

            {slider(
              'thread-attentiveness-slider',
              'Eye-contact steadiness',
              config.attentiveness,
              0,
              1,
              'attentiveness',
              'Steady, devoted eye contact vs calm contemplative glances',
            )}
            {slider(
              'thread-eye-size-slider',
              'Eye scale',
              config.eyeSize,
              0.75,
              1.3,
              'eyeSize',
              'Proportion of the iris and pupil within the glass core',
            )}
            {config.eyeStyle === 'EXPRESSIVE_PAIR'
              ? slider(
                  'thread-eye-spacing-slider',
                  'Eye balance',
                  config.eyeSpacing,
                  0.75,
                  1.3,
                  'eyeSpacing',
                  'Horizontal spacing between left and right optical irises',
                )
              : null}
            {slider(
              'thread-core-depth-slider',
              'Optical glass depth',
              config.coreDepth,
              0,
              1,
              'coreDepth',
              'Translucent obsidian lens richness and dome specular reflection',
            )}
          </>
        ) : null}

        {showTexture ? (
          <>
            {section(
              'Surface finish',
              'Physical filament relief — liquid glass caustics, spun silk, or stardust.',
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
                  update({texture: texture as ThreadAvatarConfig['texture']})
                }
              />
            </View>
            {slider(
              'thread-texture-slider',
              'Surface grain',
              config.textureIntensity,
              0,
              1,
              'textureIntensity',
              'Micro-weave, specular glint, and tactile surface relief',
            )}

            {section('Primary palette', 'Core filament and upper-iris hue.')}
            <View style={styles.choices}>
              {THREAD_PALETTES.map(palette => {
                const selected = config.baseColor === palette.color;
                return (
                  <TouchableOpacity
                    key={palette.color}
                    accessibilityRole="button"
                    accessibilityLabel={palette.label}
                    accessibilityState={{selected}}
                    onPress={() => update({baseColor: palette.color})}
                    style={[
                      styles.palette,
                      {
                        borderRadius: supr.radii.extraRounded,
                        borderWidth: supr.borderWidth.thin,
                        backgroundColor: supr.colors.surface,
                        borderColor: selected
                          ? supr.colors.brand
                          : supr.colors.border,
                      },
                    ]}>
                    <View
                      style={[styles.swatch, {backgroundColor: palette.color}]}
                    />
                    <Text
                      style={{
                        color: selected
                          ? supr.colors.text
                          : supr.colors.textMuted,
                        fontSize: supr.typography.sizes.xs.fontSize,
                        lineHeight: supr.typography.sizes.xs.lineHeight,
                        fontWeight: selected
                          ? supr.typography.weights.semibold
                          : supr.typography.weights.medium,
                      }}>
                      {palette.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {section(
              'Iris & dichroic rim accent',
              'Lower-iris bowl illumination and glass rim refraction.',
            )}
            <View style={styles.choices}>
              {THREAD_ACCENT_PALETTES.map(accent => {
                const selected = config.accentColor === accent.color;
                return (
                  <TouchableOpacity
                    key={accent.color}
                    accessibilityRole="button"
                    accessibilityLabel={accent.label}
                    accessibilityState={{selected}}
                    onPress={() => update({accentColor: accent.color})}
                    style={[
                      styles.palette,
                      {
                        borderRadius: supr.radii.extraRounded,
                        borderWidth: supr.borderWidth.thin,
                        backgroundColor: supr.colors.surface,
                        borderColor: selected
                          ? supr.colors.brand
                          : supr.colors.border,
                      },
                    ]}>
                    <View
                      style={[styles.swatch, {backgroundColor: accent.color}]}
                    />
                    <Text
                      style={{
                        color: selected
                          ? supr.colors.text
                          : supr.colors.textMuted,
                        fontSize: supr.typography.sizes.xs.fontSize,
                        lineHeight: supr.typography.sizes.xs.lineHeight,
                        fontWeight: selected
                          ? supr.typography.weights.semibold
                          : supr.typography.weights.medium,
                      }}>
                      {accent.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {section(
              'Material sheen',
              'Luminous transmission, brushed metallic highlights, or soft satin.',
            )}
            <Choices
              value={config.material}
              options={[
                {value: 'LUMINOUS', label: 'Luminous'},
                {value: 'BRUSHED', label: 'Brushed'},
                {value: 'SATIN', label: 'Satin'},
              ]}
              onChange={material =>
                update({material: material as ThreadAvatarConfig['material']})
              }
            />
            {slider(
              'thread-glow-slider',
              'Halo',
              config.glow,
              0,
              1,
              'glow',
              'Subsurface aura and caustic light stream around the sphere',
            )}
          </>
        ) : null}

        {showSculpture ? (
          <>
            {section(
              'Weave construction',
              'Fine optical filaments or sculpted 3D ribbons cradling the glass sphere.',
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
              description="Number of woven filaments cradling the optical core"
              value={config.density}
              min={DENSITY_MIN}
              max={DENSITY_MAX}
              step={1}
              precision={0}
              showInput={false}
              debounceMs={0}
              onValueChange={density => update({density})}
            />
            {slider(
              'thread-width-slider',
              'Strand weight',
              config.strandWidth,
              0.4,
              2,
              'strandWidth',
              'From delicate threads to a sculptural presence',
            )}
            {section('Weave pattern')}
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
                  update({pattern: pattern as ThreadAvatarConfig['pattern']})
                }
              />
            </View>
            {section('Knot topology')}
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
              'Sculpture depth',
              config.depth,
              0,
              1,
              'depth',
              'Dimensional curvature of the 3D torus cradle around the lens',
            )}
            {section(
              'Kinematics',
              'Speed and breathing energy are independent. Set speed to zero for stillness.',
            )}
            {slider(
              'thread-speed-slider',
              'Movement speed',
              config.motionSpeed,
              0,
              2,
              'motionSpeed',
              'How gently or briskly your companion turns and flows',
            )}
            {slider(
              'thread-motion-slider',
              'Movement energy',
              config.motionChaos,
              0,
              1,
              'motionChaos',
              'Breathing amplitude of the woven torus envelope',
            )}
          </>
        ) : null}

        <View
          testID="thread-avatar-save-status"
          accessibilityLiveRegion="polite"
          style={styles.saveStatus}>
          <Text
            style={{
              color:
                persistGlobal && error
                  ? supr.colors.danger
                  : supr.colors.textMuted,
              fontSize: supr.typography.sizes.xs.fontSize,
              lineHeight: supr.typography.sizes.xs.lineHeight,
            }}>
            {persistGlobal
              ? (error ??
                (saving
                  ? 'Saving appearance…'
                  : (statusText ??
                    'Your unified companion follows you across every screen.')))
              : (statusText ?? 'Custom look saved with this Thread.')}
          </Text>
          {persistGlobal && error ? (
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
        <Pressable
          testID="thread-reset-button"
          accessibilityRole="button"
          accessibilityLabel={resetLabel}
          onPress={reset}
          style={[
            styles.resetButton,
            {
              borderRadius: supr.radii.rounded,
              borderWidth: supr.borderWidth.thin,
              borderColor: supr.colors.border,
              backgroundColor: supr.colors.surface,
            },
          ]}>
          <Text
            style={{
              color: supr.colors.textMuted,
              fontSize: supr.typography.sizes.sm.fontSize,
              lineHeight: supr.typography.sizes.sm.lineHeight,
              fontWeight: supr.typography.weights.medium,
            }}>
            {resetLabel}
          </Text>
        </Pressable>
      </Sheet.ScrollView>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  content: {paddingHorizontal: 20, paddingBottom: 32, gap: 20},
  previewStage: {
    alignItems: 'center',
    paddingTop: 18,
    paddingBottom: 16,
    paddingHorizontal: 12,
    gap: 8,
  },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 1.6,
  },
  previewCaption: {
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  emoteBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  emotePill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  emotePillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  tabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tabChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  choices: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  choicePill: {
    flexGrow: 1,
    minWidth: 96,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeading: {gap: 4, marginTop: 6},
  presets: {gap: 10},
  preset: {
    padding: 15,
    minHeight: 74,
    gap: 6,
  },
  presetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  presetOrbDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  palette: {
    minWidth: 84,
    minHeight: 68,
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 8,
  },
  swatch: {width: 22, height: 22, borderRadius: 11},
  saveStatus: {gap: 8},
  retryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  resetButton: {
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
});
