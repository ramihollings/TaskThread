import React, {useEffect} from 'react';
import {StyleSheet, View} from 'react-native';
import {Button, Text} from 'react-native-paper';
import {Switch} from '../ui';
import {observer} from 'mobx-react-lite';
import {useTheme} from '../../hooks';
import {ThreadSection} from '../ThreadScaffold';
import {modelStore, ttsStore} from '../../store';
import {sttStore} from '../../store/STTStore';
import {privacyStore} from '../../store/PrivacyStore';
import {ModelOrigin} from '../../utils/types';
import {isProjectionModel} from '../../utils/multimodalHelpers';

export const OfflineReadinessPanel = observer(
  ({
    onOpenModels,
    onOpenVoice,
  }: {onOpenModels?: () => void; onOpenVoice?: () => void} = {}) => {
    const theme = useTheme();
    useEffect(() => {
      void privacyStore.load().catch(() => undefined);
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
      <ThreadSection
        title="Your private workspace"
        description="Choose where your words, files and audio can go.">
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
          Pauses cloud chat and dictation, Firebase sign-in and cloud sync, web
          tools, connected apps, remote message images and phone actions in
          other apps. Existing requests are stopped where possible; content
          already sent cannot be recalled.
        </Text>
        <Text style={bodyStyle}>
          Model and voice downloads, catalog checks and purchases still use the
          internet. Exports you choose are shared through your device. This
          setting is not airplane mode.
        </Text>
        {privacyStore.error ? (
          <View accessibilityLiveRegion="polite">
            <Text style={{color: theme.colors.error}}>
              {privacyStore.error}
            </Text>
            <Button
              onPress={() => {
                void privacyStore.setLocalOnly(true).catch(() => undefined);
              }}>
              Save local preference again
            </Button>
          </View>
        ) : null}
        <View style={styles.readiness}>
          <Text variant="titleSmall">Ready without a connection</Text>
          <Text style={bodyStyle}>
            Chat ·{' '}
            {activeLocal
              ? `${active.name} selected`
              : models.length
                ? `${models.length} downloaded model${models.length === 1 ? '' : 's'} — select one for chat`
                : 'Download a chat model first'}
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
              <Button onPress={onOpenModels}>Choose a model</Button>
            ) : null}
            {onOpenVoice ? (
              <Button onPress={onOpenVoice}>Set up voice</Button>
            ) : null}
          </View>
        ) : null}
      </ThreadSection>
    );
  },
);

const styles = StyleSheet.create({
  switchRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  copy: {flex: 1, minWidth: 0, gap: 4},
  readiness: {gap: 8, marginTop: 8},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
});
