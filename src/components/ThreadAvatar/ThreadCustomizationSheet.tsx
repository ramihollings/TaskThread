/**
 * <ThreadCustomizationSheet /> — bottom sheet for tweaking the Thread
 * avatar's non-color physical parameters (spec Part 1).
 *
 * Sliders (via the app's existing InputSlider) for density and motion,
 * segmented pills for pattern / dimension / geometry. Every change is
 * applied live through `onChange` and persisted to AsyncStorage here,
 * so the choice survives restart even if the parent never saves.
 * Additive only: it never touches theme tokens or other screens.
 */
import * as React from 'react';
import {StyleSheet, View} from 'react-native';
import {Button, SegmentedButtons, Text} from 'react-native-paper';

import {InputSlider} from '../InputSlider';
import {Sheet} from '../Sheet';
import {ThreadAvatar} from './ThreadAvatar';

import {
  DEFAULT_THREAD_AVATAR_CONFIG,
  DENSITY_MAX,
  DENSITY_MIN,
  GEOMETRY_PRESETS,
  clampThreadAvatarConfig,
  saveThreadAvatarConfig,
  type ThreadAvatarConfig,
  type ThreadDimension,
  type ThreadPattern,
} from './threadKnot';

export interface ThreadCustomizationSheetProps {
  visible: boolean;
  config: ThreadAvatarConfig;
  onChange: (config: ThreadAvatarConfig) => void;
  onClose: () => void;
}

const PATTERN_OPTIONS: Array<{value: ThreadPattern; label: string}> = [
  {value: 'SOLID', label: 'Solid'},
  {value: 'DASHED', label: 'Dashed'},
  {value: 'DATA_STREAM', label: 'Data stream'},
  {value: 'BRAIDED', label: 'Braided'},
];

const DIMENSION_OPTIONS: Array<{value: ThreadDimension; label: string}> = [
  {value: 'GLOWING_FIBERS', label: 'Glowing fibers'},
  {value: 'ORIGAMI_RIBBON', label: 'Origami ribbon'},
];

export const ThreadCustomizationSheet: React.FC<
  ThreadCustomizationSheetProps
> = ({visible, config, onChange, onClose}) => {
  const update = React.useCallback(
    (patch: Partial<ThreadAvatarConfig>) => {
      const next = clampThreadAvatarConfig({...config, ...patch});
      onChange(next);
      void saveThreadAvatarConfig(next);
    },
    [config, onChange],
  );

  const reset = React.useCallback(() => {
    const next = {...DEFAULT_THREAD_AVATAR_CONFIG};
    onChange(next);
    void saveThreadAvatarConfig(next);
  }, [onChange]);

  return (
    <Sheet
      isVisible={visible}
      onClose={onClose}
      title="Avatar">
      <View testID="thread-customization-content" style={styles.content}>
        <View
          testID="thread-customization-preview"
          style={styles.previewStage}>
          <ThreadAvatar
            testID="thread-customization-preview-avatar"
            size={112}
            config={config}
            paused={!visible}
          />
          <Text style={styles.previewCaption}>
            {config.dimension === 'ORIGAMI_RIBBON'
              ? 'Origami Ribbon'
              : 'Glowing Fibers'}{' '}
            · {config.geometryPreset.p}:{config.geometryPreset.q} ·{' '}
            {config.density} strands
          </Text>
        </View>
        <View style={styles.divider} />
        <InputSlider
          testID="thread-density-slider"
          label="Density"
          description="Number of interwoven strands"
          value={config.density}
          min={DENSITY_MIN}
          max={DENSITY_MAX}
          step={1}
          precision={0}
          showInput={false}
          debounceMs={0}
          onValueChange={value => update({density: value})}
        />
        <Text variant="titleMedium" style={styles.sectionTitle}>
          Pattern
        </Text>
        <View testID="thread-pattern-segmented">
          <SegmentedButtons
            value={config.pattern}
            onValueChange={value => update({pattern: value as ThreadPattern})}
            buttons={PATTERN_OPTIONS.map(o => ({
              value: o.value,
              label: o.label,
            }))}
          />
        </View>
        <Text variant="titleMedium" style={styles.sectionTitle}>
          Dimension
        </Text>
        <View testID="thread-dimension-segmented">
          <SegmentedButtons
            value={config.dimension}
            onValueChange={value =>
              update({dimension: value as ThreadDimension})
            }
            buttons={DIMENSION_OPTIONS.map(o => ({
              value: o.value,
              label: o.label,
            }))}
          />
        </View>
        <InputSlider
          testID="thread-motion-slider"
          label="Motion"
          description="How loosely the strands flow"
          value={config.motionChaos}
          min={0}
          max={1}
          step={0.01}
          precision={2}
          showInput={false}
          debounceMs={0}
          onValueChange={value => update({motionChaos: value})}
        />
        <Text variant="titleMedium" style={styles.sectionTitle}>
          Geometry
        </Text>
        <View testID="thread-geometry-segmented">
          <SegmentedButtons
            value={`${config.geometryPreset.p}:${config.geometryPreset.q}`}
            onValueChange={value => {
              const preset = GEOMETRY_PRESETS.find(
                p => `${p.p}:${p.q}` === value,
              );
              if (preset) {
                update({geometryPreset: {p: preset.p, q: preset.q}});
              }
            }}
            buttons={GEOMETRY_PRESETS.map(p => ({
              value: `${p.p}:${p.q}`,
              label: p.label,
            }))}
          />
        </View>
        <View style={styles.divider} />
        <Button
          testID="thread-reset-button"
          mode="text"
          textColor="#FFE5B4"
          onPress={reset}>
          Reset to defaults
        </Button>
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 10,
  },
  previewStage: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 16,
    backgroundColor: '#0A0C10',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 229, 180, 0.22)',
    gap: 8,
  },
  previewCaption: {
    fontSize: 11,
    letterSpacing: 1.0,
    textTransform: 'uppercase',
    color: '#8A94A6',
  },
  sectionTitle: {
    marginTop: 4,
    letterSpacing: 0.6,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 229, 180, 0.12)',
    marginVertical: 4,
  },
});
