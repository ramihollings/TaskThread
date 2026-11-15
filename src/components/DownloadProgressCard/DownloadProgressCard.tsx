import React from 'react';
import {Pressable, Text, View} from 'react-native';
import {useTheme} from '../../hooks';
import {ThreadAvatar} from '../ThreadAvatar';
import {createStyles} from './styles';

export type DownloadProgressCardProps = {
  modelName: string;
  sizeLabel?: string;
  progress: number;
  bytesLabel: string;
  etaLabel: string;
  onStop?: () => void;
  stopLabel?: string;
};

export const DownloadProgressCard: React.FC<DownloadProgressCardProps> = ({
  modelName,
  sizeLabel,
  progress,
  bytesLabel,
  etaLabel,
  onStop,
  stopLabel,
}) => {
  const styles = createStyles(useTheme());
  const clamped = Number.isFinite(progress)
    ? Math.max(0, Math.min(100, progress))
    : 0;
  return (
    <View testID="download-progress-card" style={styles.card}>
      <View style={styles.headerRow}>
        <ThreadAvatar size={40} paused />
        <View style={styles.titleBlock}>
          <Text style={styles.title}>{modelName}</Text>
          {sizeLabel ? <Text style={styles.size}>{sizeLabel}</Text> : null}
        </View>
        <Text style={styles.percentage}>{Math.round(clamped)}%</Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={modelName}
        accessibilityValue={{min: 0, max: 100, now: Math.round(clamped)}}
        style={styles.track}>
        <View style={[styles.fill, {width: `${clamped}%`}]} />
      </View>
      <View style={styles.footer}>
        <View style={styles.captionBlock}>
          <Text style={styles.bytes}>{bytesLabel}</Text>
          {etaLabel ? <Text style={styles.eta}>{etaLabel}</Text> : null}
        </View>
        {onStop && stopLabel ? (
          <Pressable
            testID="download-progress-stop"
            accessibilityRole="button"
            accessibilityLabel={stopLabel}
            onPress={onStop}
            style={styles.stopBtn}>
            <Text style={styles.stopText}>{stopLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};
