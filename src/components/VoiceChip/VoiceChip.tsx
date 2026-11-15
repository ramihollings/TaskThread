import React, {useContext} from 'react';
import {Pressable, View} from 'react-native';
import {observer} from 'mobx-react';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useTheme} from '../../hooks';
import {ttsStore} from '../../store';
import {L10nContext} from '../../utils';
import {StopIcon, VolumeOnIcon, VolumeMinIcon} from '../../assets/icons';
import {createStyles} from './styles';

/** Stable playback and voice settings controls, both reachable with touch or a reader. */
export const VoiceChip: React.FC = observer(() => {
  const theme = useTheme();
  const l10n = useContext(L10nContext);
  const styles = createStyles(theme);
  const {currentVoice, autoSpeakEnabled, playbackState} = ttsStore;
  const isPlaying =
    playbackState.mode === 'playing' || playbackState.mode === 'streaming';
  if (!ttsStore.isTTSAvailable) {
    return null;
  }
  const handleSpeakerPress = () => {
    if (!currentVoice) {
      ttsStore.openSetupSheet();
    } else if (isPlaying) {
      ttsStore.stop().catch(() => {});
    } else {
      ttsStore.setAutoSpeak(!autoSpeakEnabled);
    }
  };
  const SpeakerIcon = isPlaying
    ? StopIcon
    : autoSpeakEnabled
      ? VolumeOnIcon
      : VolumeMinIcon;
  return (
    <View style={styles.container} testID="voicechip">
      <Pressable
        style={styles.control}
        testID="voicechip-speaker"
        accessibilityRole="button"
        accessibilityLabel={
          isPlaying
            ? l10n.voiceAndSpeech.stopMessageLabel
            : currentVoice
              ? l10n.voiceAndSpeech.toggleAutoSpeakLabel
              : l10n.voiceAndSpeech.openSettingsLabel
        }
        accessibilityState={
          currentVoice && !isPlaying ? {selected: autoSpeakEnabled} : undefined
        }
        onPress={handleSpeakerPress}>
        <SpeakerIcon
          width={20}
          height={20}
          stroke={
            isPlaying || autoSpeakEnabled
              ? theme.colors.primary
              : theme.colors.onSurfaceVariant
          }
        />
        {autoSpeakEnabled && !isPlaying ? (
          <View style={styles.activeDot} />
        ) : null}
      </Pressable>
      <View style={styles.divider} />
      <Pressable
        style={styles.control}
        testID="voicechip-secondary"
        accessibilityRole="button"
        accessibilityLabel={l10n.voiceAndSpeech.openSettingsLabel}
        onPress={() => ttsStore.openSetupSheet()}>
        <Icon
          name="tune-variant"
          size={17}
          color={theme.colors.onSurfaceVariant}
        />
      </Pressable>
    </View>
  );
});
