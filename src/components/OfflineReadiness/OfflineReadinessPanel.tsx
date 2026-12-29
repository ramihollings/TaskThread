import React, {useEffect, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {Button, Text} from 'react-native-paper';
import {Switch} from '../ui';
import {observer} from 'mobx-react-lite';
import {useTheme} from '../../hooks';
import {standalone} from '../../config/distribution';
import {modelStore, ttsStore} from '../../store';
import {sttStore} from '../../store/STTStore';
import {privacyStore} from '../../store/PrivacyStore';
import {ModelOrigin} from '../../utils/types';
import {isProjectionModel} from '../../utils/multimodalHelpers';

export const LocalPrivacy = observer(() => {
  const theme = useTheme();
  const [details, expand] = useState(false);
  const bodyStyle = {color: theme.colors.textSecondary};
  useEffect(() => {
    void privacyStore.load().catch(() => undefined);
  }, []);
  return (
    <View style={styles.readiness}>
      <View style={styles.switchRow}>
        <View style={styles.copy}>
          <Text variant="titleMedium">Stay on this device</Text>
          <Text style={bodyStyle}>
            {privacyStore.hydrated
              ? privacyStore.localOnly
                ? 'Content connections are paused.'
                : 'Your chosen online features are available.'
              : 'Loading your privacy preference. Content connections are paused.'}
          </Text>
        </View>
        <Switch
          testID="content-local-switch-container"
          switchTestID="content-local-switch"
          accessibilityLabel="Stay on this device"
          value={privacyStore.localOnly}
          disabled={privacyStore.saving}
          onValueChange={value => {
            void privacyStore.setLocalOnly(value).catch(() => undefined);
          }}
        />
      </View>

      <Text style={bodyStyle}>
        Pauses content sharing with online services. Downloads, purchases and
        exports you choose can still go online.
      </Text>
      <Button
        accessibilityState={{expanded: details}}
        onPress={() => expand(!details)}>
        {details ? 'Hide details' : 'What pauses?'}
      </Button>
      {details && (
        <Text style={bodyStyle}>
          Cloud chat, dictation, web tools, connected apps, remote images and
          actions in other apps pause.{' '}
          {!standalone && 'Firebase sign-in and cloud sync also pause. '}Catalog
          checks can still go online. Task Thread stops existing requests where
          possible. It cannot recall content already sent.
        </Text>
      )}
      {privacyStore.error ? (
        <View accessibilityLiveRegion="polite">
          <Text style={{color: theme.colors.error}}>{privacyStore.error}</Text>
          <Button
            onPress={() => {
              void privacyStore.setLocalOnly(true).catch(() => undefined);
            }}>
            Save local preference again
          </Button>
        </View>
      ) : null}
    </View>
  );
});

export const OfflineReadinessPanel = observer(
  ({
    onOpenModels,
    onOpenVoice,
  }: {onOpenModels?: () => void; onOpenVoice?: () => void} = {}) => {
    const theme = useTheme();
    useEffect(() => {
      void sttStore.init().catch(() => undefined);
      void ttsStore.init().catch(() => undefined);
    }, []);
    const models = (modelStore.models ?? []).filter(
      model =>
        model.origin !== ModelOrigin.REMOTE &&
        model.isDownloaded &&
        !isProjectionModel(model.filename ?? model.name),
    );
    const active = modelStore.activeModel;
    const activeLocal = active && active.origin !== ModelOrigin.REMOTE;
    const voice = ttsStore.currentVoice;
    const selectedVoiceReady =
      voice?.engine === 'kitten'
        ? ttsStore.kittenDownloadState === 'ready'
        : voice?.engine === 'kokoro'
          ? ttsStore.kokoroDownloadState === 'ready'
          : voice?.engine === 'supertonic'
            ? ttsStore.supertonicDownloadState === 'ready'
            : false;
    const neuralVoicesReady = [
      ttsStore.kittenDownloadState,
      ttsStore.kokoroDownloadState,
      ttsStore.supertonicDownloadState,
    ].some(state => state === 'ready');
    const voiceDownloading = [
      ttsStore.kittenDownloadState,
      ttsStore.kokoroDownloadState,
      ttsStore.supertonicDownloadState,
    ].some(state => state === 'downloading');
    const bodyStyle = {color: theme.colors.textSecondary};
    return (
      <View>
        {' '}
        <View style={styles.readiness}>
          <Text style={bodyStyle}>
            Chat ·{' '}
            {activeLocal
              ? 'Ready on this device'
              : models.length
                ? 'Downloaded and ready for offline use'
                : 'Download for offline replies'}
          </Text>
          <Text style={bodyStyle}>
            Dictation & meetings ·{' '}
            {sttStore.modelState === 'ready'
              ? 'Whisper pack installed'
              : sttStore.modelState === 'downloading'
                ? `Downloading ${Math.round(sttStore.modelProgress * 100)}%`
                : 'Install a Whisper pack in Capture'}
          </Text>
          <Text style={bodyStyle}>
            Spoken replies ·{' '}
            {voice?.engine && voice.engine !== 'system' && selectedVoiceReady
              ? `${voice.name} selected`
              : voiceDownloading
                ? 'Voice pack downloading'
                : neuralVoicesReady
                  ? 'A downloaded voice pack is available — select a voice'
                  : 'Download a Kitten, Kokoro or Supertonic voice pack'}
          </Text>
          <Text style={bodyStyle}>
            System voices may use a network service, so they pause in this mode.
            Downloaded voice packs keep speech on your device.
          </Text>
        </View>
        {onOpenModels || onOpenVoice ? (
          <View style={styles.actions}>
            {onOpenModels ? (
              <Button onPress={onOpenModels}>Assistant settings</Button>
            ) : null}
            {onOpenVoice ? (
              <Button onPress={onOpenVoice}>Set up voice</Button>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  switchRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  copy: {flex: 1, minWidth: 0, gap: 4},
  readiness: {gap: 8, marginTop: 8},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
});
