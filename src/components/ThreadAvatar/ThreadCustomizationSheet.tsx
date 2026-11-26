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
import {ThreadAvatar} from './ThreadAvatar';
import {
  threadAvatarPreferences,
  useThreadAvatarConfig,
} from './avatarPreferences';
import {
  DEFAULT_THREAD_AVATAR_CONFIG,
  DENSITY_MAX,
  DENSITY_MIN,
  GEOMETRY_PRESETS,
  THREAD_PALETTES,
  THREAD_STYLE_PRESETS,
  clampThreadAvatarConfig,
  type ThreadAiState,
  type ThreadAvatarConfig,
} from './threadKnot';

export interface ThreadCustomizationSheetProps {
  visible: boolean;
  config: ThreadAvatarConfig;
  onChange: (config: ThreadAvatarConfig) => void;
  onClose: () => void;
}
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

export const ThreadCustomizationSheet: React.FC<
  ThreadCustomizationSheetProps
> = ({visible, config: configProp, onChange, onClose}) => {
  const theme = useTheme();
  const {width} = useWindowDimensions();
  const {updateConfig, resetConfig, saving, error} = useThreadAvatarConfig();
  const config = clampThreadAvatarConfig(configProp);
  const [previewState, setPreviewState] = React.useState<ThreadAiState>('IDLE');
  const update = (patch: Partial<ThreadAvatarConfig>) => {
    const next = clampThreadAvatarConfig({...config, ...patch});
    updateConfig(patch);
    if (onChange !== updateConfig) {
      onChange(next);
    }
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
    key: 'motionChaos' | 'motionSpeed' | 'glow' | 'strandWidth' | 'depth',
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
  return (
    <Sheet isVisible={visible} onClose={close} title="Your Thread">
      <Sheet.ScrollView
        testID="thread-customization-content"
        contentContainerStyle={styles.content}>
        <View testID="thread-customization-preview" style={styles.previewStage}>
          <Text style={styles.eyebrow}>LIVING COMPANION STUDIO</Text>
          <ThreadAvatar
            testID="thread-customization-preview-avatar"
            size={Math.min(224, width - 64)}
            config={config}
            aiState={previewState}
            paused={!visible}
          />
          <Text style={styles.previewCaption}>
            {config.density}{' '}
            {config.dimension === 'ORIGAMI_RIBBON' ? 'ribbons' : 'filaments'} ·{' '}
            {config.material.toLowerCase()} · tap to spark
          </Text>
        </View>
        <Choices
          value={previewState}
          options={states}
          onChange={value => setPreviewState(value as ThreadAiState)}
        />
        {section(
          'Find your starting point',
          'Choose a look, then make every detail yours.',
        )}
        <View style={styles.presets}>
          {THREAD_STYLE_PRESETS.map(preset => (
            <TouchableOpacity
              key={preset.id}
              testID={`thread-style-${preset.id}`}
              accessibilityRole="button"
              accessibilityLabel={preset.label}
              onPress={() => update(preset.config)}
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
        {section('Palette')}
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
              <View style={[styles.swatch, {backgroundColor: palette.color}]} />
              <Text variant="labelSmall">{palette.label}</Text>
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
        {section('Construction')}
        <View testID="thread-dimension-segmented">
          <Choices
            value={config.dimension}
            options={[
              {value: 'GLOWING_FIBERS', label: 'Glowing fibers'},
              {value: 'ORIGAMI_RIBBON', label: 'Origami ribbon'},
            ]}
            onChange={dimension =>
              update({dimension: dimension as ThreadAvatarConfig['dimension']})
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
    paddingTop: 20,
    paddingBottom: 18,
    borderRadius: 16,
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: '#262626',
  },
  eyebrow: {
    color: '#1456F0',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.6,
  },
  previewCaption: {
    color: '#A3A3A3',
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  choices: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  choice: {flexGrow: 1, minWidth: 100},
  buttonContent: {minHeight: 48},
  sectionHeading: {gap: 5, marginTop: 6},
  presets: {gap: 10},
  preset: {
    padding: 16,
    minHeight: 76,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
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
