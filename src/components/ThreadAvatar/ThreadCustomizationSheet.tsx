import * as React from 'react';
import {
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import {Button, Text} from 'react-native-paper';
import {useTheme} from '../../hooks';
import {InputSlider} from '../InputSlider';
import {Sheet} from '../Sheet';
import {ThreadAvatar, type ThreadEmoteTrigger} from './ThreadAvatar';
import {
  threadAvatarPreferences,
  useThreadAvatarConfig,
} from './avatarPreferences';
import {
  DEFAULT_THREAD_AVATAR_CONFIG,
  DENSITY_MAX,
  DENSITY_MIN,
  GEOMETRY_PRESETS,
  THREAD_ACCENT_PALETTES,
  THREAD_PALETTES,
  THREAD_STYLE_PRESETS,
  clampThreadAvatarConfig,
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

type StudioTab = 'all' | 'soul' | 'texture' | 'sculpture';

const Choices = ({
  value,
  options,
  onChange,
}: {
  value: string;
  options: Array<{value: string; label: string}>;
  onChange: (value: string) => void;
}) => (
  <View style={styles.choices}>
    {options.map(option => (
      <Button
        key={option.value}
        mode={value === option.value ? 'contained-tonal' : 'outlined'}
        accessibilityLabel={option.label}
        accessibilityState={{selected: value === option.value}}
        style={styles.choice}
        contentStyle={styles.buttonContent}
        onPress={() => onChange(option.value)}>
        {option.label}
      </Button>
    ))}
  </View>
);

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

export const ThreadCustomizationSheet: React.FC<
  ThreadCustomizationSheetProps
> = ({visible, config: configProp, onChange, onClose}) => {
  const theme = useTheme();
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
    updateConfig(patch);
    if (onChange !== updateConfig) {
      onChange(next);
    }
  };

  const randomizeCompanion = () => {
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
      'DASHED',
      'DATA_STREAM',
      'BRAIDED',
    ];
    const geo = pick(GEOMETRY_PRESETS);
    const primary = pick(THREAD_PALETTES);
    const accent = pick(THREAD_ACCENT_PALETTES);
    const ribbon = Math.random() > 0.72;
    update({
      personality: pick(personalities),
      eyeStyle: pick(eyes),
      texture: pick(textures),
      textureIntensity: Number((0.65 + Math.random() * 0.35).toFixed(2)),
      baseColor: primary.color,
      accentColor: accent.color,
      dimension: ribbon ? 'ORIGAMI_RIBBON' : 'GLOWING_FIBERS',
      pattern: pick(patterns),
      geometryPreset: {p: geo.p, q: geo.q},
      density: ribbon ? 8 : 12 + Math.floor(Math.random() * 10),
      glow: Number((0.55 + Math.random() * 0.4).toFixed(2)),
      motionSpeed: Number((0.65 + Math.random() * 0.75).toFixed(2)),
      motionChaos: Number((0.2 + Math.random() * 0.45).toFixed(2)),
    });
    fireEmote(2);
  };

  const close = () => {
    void threadAvatarPreferences.flush();
    onClose();
  };
  const reset = () => {
    resetConfig();
    if (onChange !== updateConfig) {
      onChange({...DEFAULT_THREAD_AVATAR_CONFIG});
    }
  };
  const section = (title: string, description?: string) => (
    <View style={styles.sectionHeading}>
      <Text variant="titleMedium">{title}</Text>
      {description ? (
        <Text
          variant="bodySmall"
          style={{color: theme.colors.onSurfaceVariant}}>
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
    key:
      | 'motionChaos'
      | 'motionSpeed'
      | 'glow'
      | 'strandWidth'
      | 'depth'
      | 'textureIntensity',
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
    <Sheet isVisible={visible} onClose={close} title="Your Thread">
      <Sheet.ScrollView
        testID="thread-customization-content"
        contentContainerStyle={styles.content}>
        {/* Interactive Companion Stage */}
        <View testID="thread-customization-preview" style={styles.previewStage}>
          <Text style={styles.eyebrow}>LIVING COMPANION STUDIO</Text>
          <ThreadAvatar
            testID="thread-customization-preview-avatar"
            size={Math.min(220, width - 64)}
            config={config}
            aiState={previewState}
            emoteSignal={emoteSignal}
            paused={!visible}
            onPress={() => fireEmote(1)}
          />
          <Text style={styles.previewCaption}>
            {PERSONALITY_LABELS[config.personality]} ·{' '}
            {EYE_LABELS[config.eyeStyle]} · {TEXTURE_LABELS[config.texture]}
          </Text>
          <View style={styles.emoteBar}>
            <TouchableOpacity
              testID="thread-emote-pet"
              accessibilityRole="button"
              accessibilityLabel="Pet avatar"
              onPress={() => fireEmote(1)}
              style={styles.emotePill}>
              <Text style={styles.emotePillText}>✦ Pet</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="thread-emote-spin"
              accessibilityRole="button"
              accessibilityLabel="Spin avatar"
              onPress={() => fireEmote(2)}
              style={styles.emotePill}>
              <Text style={styles.emotePillText}>↻ Joy spin</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="thread-emote-tilt"
              accessibilityRole="button"
              accessibilityLabel="Curious head tilt"
              onPress={() => fireEmote(3)}
              style={styles.emotePill}>
              <Text style={styles.emotePillText}>◔ Tilt</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="thread-randomize-button"
              accessibilityRole="button"
              accessibilityLabel="Surprise me"
              onPress={randomizeCompanion}
              style={[styles.emotePill, styles.emotePillAccent]}>
              <Text style={[styles.emotePillText, styles.emotePillAccentText]}>
                ⚡ Surprise
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <Choices
          value={previewState}
          options={states}
          onChange={value => setPreviewState(value as ThreadAiState)}
        />

        {/* Quick Studio Focus Filter */}
        <View style={styles.tabRow}>
          {(
            [
              {id: 'all', label: 'All studio'},
              {id: 'soul', label: 'Persona & eyes'},
              {id: 'texture', label: 'Texture & tint'},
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
                    backgroundColor: active
                      ? theme.colors.primary
                      : theme.colors.surface,
                    borderColor: active
                      ? theme.colors.primary
                      : theme.colors.outlineVariant,
                  },
                ]}>
                <Text
                  variant="labelSmall"
                  style={{
                    color: active
                      ? theme.colors.onPrimary
                      : theme.colors.onSurfaceVariant,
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
              'Find your starting point',
              'Choose an archetype, then sculpt personality, texture and color.',
            )}
            <View style={styles.presets}>
              {THREAD_STYLE_PRESETS.map(preset => (
                <TouchableOpacity
                  key={preset.id}
                  testID={`thread-style-${preset.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={preset.label}
                  onPress={() => {
                    update(preset.config);
                    fireEmote(1);
                  }}
                  style={[
                    styles.preset,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.outlineVariant,
                    },
                  ]}>
                  <Text variant="titleSmall">{preset.label}</Text>
                  <Text
                    variant="bodySmall"
                    style={{color: theme.colors.onSurfaceVariant}}>
                    {preset.description}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {section(
              'Personality',
              'Shapes how your companion blinks, tilts its head, floats and reacts.',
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
              'Expression core',
              'Twin expressive eyes, a single living iris, a celestial star or open void.',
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
          </>
        ) : null}

        {showTexture ? (
          <>
            {section(
              'Surface texture',
              'Tactile physical relief — blown glass caustics, spun silk grain or stardust.',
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
              'Micro-weave, specular glint and stipple relief intensity',
            )}

            {section('Palette', 'Primary body filament color.')}
            <View style={styles.choices}>
              {THREAD_PALETTES.map(palette => (
                <TouchableOpacity
                  key={palette.color}
                  accessibilityRole="button"
                  accessibilityLabel={palette.label}
                  accessibilityState={{
                    selected: config.baseColor === palette.color,
                  }}
                  onPress={() => update({baseColor: palette.color})}
                  style={[
                    styles.palette,
                    {
                      borderColor:
                        config.baseColor === palette.color
                          ? theme.colors.primary
                          : theme.colors.outlineVariant,
                    },
                  ]}>
                  <View
                    style={[styles.swatch, {backgroundColor: palette.color}]}
                  />
                  <Text variant="labelSmall">{palette.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {section(
              'Iridescent rim accent',
              'Secondary highlight blended across eyes, comets and strand crests.',
            )}
            <View style={styles.choices}>
              {THREAD_ACCENT_PALETTES.map(accent => (
                <TouchableOpacity
                  key={accent.color}
                  accessibilityRole="button"
                  accessibilityLabel={accent.label}
                  accessibilityState={{
                    selected: config.accentColor === accent.color,
                  }}
                  onPress={() => update({accentColor: accent.color})}
                  style={[
                    styles.palette,
                    {
                      borderColor:
                        config.accentColor === accent.color
                          ? theme.colors.primary
                          : theme.colors.outlineVariant,
                    },
                  ]}>
                  <View
                    style={[styles.swatch, {backgroundColor: accent.color}]}
                  />
                  <Text variant="labelSmall">{accent.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {section(
              'Material',
              'Luminous light, brushed highlights or a softer satin finish.',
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
          </>
        ) : null}

        {showSculpture ? (
          <>
            {section('Construction')}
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
              description="The number of strands in your weave"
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
              'From fine threads to a fuller presence',
            )}
            {section('Weave')}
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
            {section('Shape')}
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
              'An open weave or a more dimensional knot',
            )}
            {slider(
              'thread-glow-slider',
              'Halo',
              config.glow,
              0,
              1,
              'glow',
              'A restrained pool of light around the strands',
            )}
            {section(
              'Movement',
              'Speed and energy are independent. Set speed to zero for stillness.',
            )}
            {slider(
              'thread-speed-slider',
              'Movement speed',
              config.motionSpeed,
              0,
              2,
              'motionSpeed',
              'How slowly or quickly your Thread turns and flows',
            )}
            {slider(
              'thread-motion-slider',
              'Movement energy',
              config.motionChaos,
              0,
              1,
              'motionChaos',
              'How much the shape breathes as it moves',
            )}
          </>
        ) : null}

        <View
          testID="thread-avatar-save-status"
          accessibilityLiveRegion="polite"
          style={styles.saveStatus}>
          <Text
            variant="bodySmall"
            style={{
              color: error ? theme.colors.error : theme.colors.onSurfaceVariant,
            }}>
            {error ??
              (saving
                ? 'Saving appearance…'
                : 'Your appearance follows you across the app.')}
          </Text>
          {error ? (
            <Button
              onPress={() => {
                void threadAvatarPreferences.flush();
              }}>
              Try again
            </Button>
          ) : null}
        </View>
        <Button
          testID="thread-reset-button"
          mode="text"
          contentStyle={styles.buttonContent}
          onPress={reset}>
          Reset to defaults
        </Button>
      </Sheet.ScrollView>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  content: {paddingHorizontal: 20, paddingBottom: 28, gap: 20},
  previewStage: {
    alignItems: 'center',
    paddingTop: 18,
    paddingBottom: 16,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: '#262626',
    gap: 6,
  },
  eyebrow: {
    color: '#1456F0',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  previewCaption: {
    color: '#A3A3A3',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  emoteBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  emotePill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#262626',
    backgroundColor: '#141414',
  },
  emotePillAccent: {
    borderColor: '#1456F0',
    backgroundColor: 'rgba(20, 86, 240, 0.22)',
  },
  emotePillText: {
    color: '#E5E5E5',
    fontSize: 12,
    fontWeight: '600',
  },
  emotePillAccentText: {
    color: '#729AF6',
  },
  tabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tabChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9999,
    borderWidth: 1,
  },
  choices: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  choice: {flexGrow: 1, minWidth: 100},
  buttonContent: {minHeight: 48},
  sectionHeading: {gap: 5, marginTop: 6},
  presets: {gap: 10},
  preset: {
    padding: 16,
    minHeight: 76,
    borderRadius: 16,
    borderWidth: 1,
    gap: 5,
  },
  palette: {
    minWidth: 82,
    minHeight: 70,
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 16,
    gap: 6,
    padding: 8,
  },
  swatch: {width: 24, height: 24, borderRadius: 12},
  saveStatus: {gap: 8},
});
