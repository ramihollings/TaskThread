import {ThreadAvatar} from '../../components/ThreadAvatar';
import {useAssistant} from '../../hooks/useAssistant';
import React, {useEffect, useState} from 'react';
import {Alert, AppState, Pressable, StyleSheet, Text, View} from 'react-native';
import {observer} from 'mobx-react';
import {useIsFocused, useNavigation} from '@react-navigation/native';
import {pick, types} from '@react-native-documents/picker';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import {SpeechPackPicker} from './components/SpeechPackPicker';
import {MeetingReviewPanel} from './components/MeetingReviewPanel';
import {MeetingTaskPanel} from './components/MeetingTaskPanel';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {
  SuprButton,
  SuprCard,
  SuprInput,
  useSuprTheme,
} from '../../components/SuprSurface';
import {Sheet} from '../../components/Sheet';
import {ThreadSignalDots} from '../../components/ThreadPresenceDock';
import {meetingStore, type MeetingStore} from '../../store/MeetingStore';
import {sttStore} from '../../store/STTStore';
import {SPEECH_PACKS, speechPack} from '../../services/stt/speechPacks';
import {ROUTES} from '../../utils/navigationConstants';
import type {MeetingRecord} from '../../services/meetings/meetingFiles';

function duration(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export const CaptureScreen = observer(
  ({
    store = meetingStore,
    route,
  }: {
    store?: MeetingStore;
    route?: {params?: {meetingId?: string}};
  }) => {
    const supr = useSuprTheme();
    const navigation = useNavigation<any>();
    const isFocused = useIsFocused();
    const [now, setNow] = useState(Date.now());
    const [pickerError, setPickerError] = useState<string | null>(null);
    const [speechSheetVisible, setSpeechSheetVisible] = useState(false);
    const isRecording = store.state === 'recording';
    const selected = store.selected;
    const target = store.summaryTarget;
    const hasText = Boolean(store.transcriptDraft.trim());
    useAssistant(isFocused && hasText && !store.isBusy);
    const activePack =
      SPEECH_PACKS.find(item => item.id === sttStore.selectedPackId) ??
      speechPack('tiny.en');

    useEffect(() => {
      void store.load();
      const listener = AppState.addEventListener('change', next => {
        if (next === 'active') {
          return;
        }
        if (store.state === 'recording') {
          void store.stopRecording(
            false,
            'Recording stopped because the app left the foreground. Its audio is retained; choose Transcribe when ready.',
          );
        } else if (
          next === 'background' &&
          store.state === 'requesting-permission'
        ) {
          void store.cancel();
        } else if (
          [
            'importing',
            'transcribing',
            'summarizing',
            'downloading-model',
          ].includes(store.state)
        ) {
          void store.cancel();
        }
      });
      return () => {
        listener.remove();
        if (store.state === 'recording') {
          void store.stopRecording(
            false,
            'Recording retained when Capture was closed.',
          );
        } else if (store.isBusy) {
          void store.cancel();
        }
      };
    }, [store]);

    useEffect(() => {
      if (isFocused) {
        return;
      }
      if (store.state === 'recording') {
        void store.stopRecording(
          false,
          'Recording retained when you left Capture. Choose Transcribe when ready.',
        );
      } else if (store.isBusy) {
        void store.cancel();
      }
    }, [isFocused, store]);

    useEffect(() => {
      if (!isRecording) {
        return;
      }
      setNow(Date.now());
      const timer = setInterval(() => setNow(Date.now()), 1000);
      return () => clearInterval(timer);
    }, [isRecording]);

    const preserveDraft = (action: () => void) => {
      if (!store.dirty) {
        action();
        return;
      }
      Alert.alert(
        'Unsaved capture text',
        'Save your edits before leaving this draft, or continue with the last saved version.',
        [
          {text: 'Keep editing', style: 'cancel'},
          {text: 'Continue without saving', onPress: action},
          {
            text: 'Save edits',
            onPress: () => {
              void store.saveTranscript();
            },
          },
        ],
      );
    };

    // A navigation request may arrive while Capture is recovering audio.
    // Consume it once, even when the user chooses to keep editing.
    const routeParams = route?.params;
    const handledRequest = React.useRef<typeof routeParams>(undefined);
    useEffect(() => {
      const requested = routeParams?.meetingId;
      if (!requested) {
        handledRequest.current = undefined;
        return;
      }
      if (
        !isFocused ||
        !store.loaded ||
        store.isBusy ||
        handledRequest.current === routeParams
      ) {
        return;
      }
      handledRequest.current = routeParams;
      if (requested !== store.selectedId) {
        preserveDraft(() => {
          void store.select(requested);
        });
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [routeParams, isFocused, store.loaded, store.isBusy]);

    const importAudio = async () => {
      setPickerError(null);
      try {
        const files = await pick({
          type: [types.audio],
          allowMultiSelection: false,
        });
        const file = Array.isArray(files) ? files[0] : files;
        if (file) {
          await store.importAudio(file);
        }
      } catch (error) {
        const code = (error as {code?: string})?.code;
        if (
          code !== 'OPERATION_CANCELED' &&
          code !== 'DOCUMENT_PICKER_CANCELED'
        ) {
          setPickerError(
            error instanceof Error ? error.message : String(error),
          );
        }
      }
    };

    const summarize = () => {
      if (!target?.isRemote) {
        void store.generateSummary();
        return;
      }
      const disclosed = target;
      Alert.alert(
        'Share meeting text with your cloud provider?',
        `The transcript will be sent to ${disclosed.label} to create a summary and action items. Audio stays on this device.`,
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Share text and summarize',
            onPress: () => {
              void store.generateSummary({cloudConsentKey: disclosed.key});
            },
          },
        ],
      );
    };

    const deleteCapture = (capture: MeetingRecord) => {
      Alert.alert(
        'Delete this capture?',
        'This removes its saved transcript, summary and audio from this device.',
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Delete capture',
            style: 'destructive',
            onPress: () => {
              void store.deleteMeeting(capture.id);
            },
          },
        ],
      );
    };

    const status = isRecording
      ? `Recording · ${duration(now - (store.recordingStartedAt ?? now))}`
      : store.state === 'downloading-model'
        ? `Downloading selected Whisper pack · ${Math.round(store.progress * 100)}%`
        : store.state === 'importing'
          ? 'Preparing local audio…'
          : store.state === 'transcribing'
            ? 'Working on your capture…'
            : store.state === 'summarizing'
              ? 'Creating summary and action items…'
              : store.state === 'cancelling'
                ? 'Stopping and retaining recoverable audio…'
                : store.state === 'requesting-permission'
                  ? 'Preparing the microphone…'
                  : 'Ready to capture on this device';

    const progressPercent = Math.max(
      0,
      Math.min(100, Math.round((store.progress || 0) * 100)),
    );
    const indeterminateProgress =
      store.state === 'importing' ||
      store.state === 'requesting-permission' ||
      store.state === 'cancelling';

    return (
      <ThreadPage
        testID="capture-screen"
        leading={<ThreadAvatar live size={60} />}
        title="Capture"
        action={
          <Pressable
            testID="capture-speech-engine"
            accessibilityRole="button"
            accessibilityLabel="Open speech engine settings"
            onPress={() => setSpeechSheetVisible(true)}
            style={({pressed}) => [
              styles.enginePill,
              {
                borderColor: pressed ? supr.colors.brand : supr.colors.border,
                backgroundColor: pressed
                  ? supr.colors.surfaceRaised
                  : supr.colors.surface,
                borderRadius: supr.radii.circular,
                borderWidth: supr.borderWidth.thin,
                paddingHorizontal: supr.spacing[3],
                minHeight: 44,
                gap: supr.spacing[2],
              },
            ]}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor:
                    sttStore.modelState === 'ready'
                      ? supr.colors.success
                      : supr.colors.brand,
                },
              ]}
            />
            <Text
              numberOfLines={1}
              style={{
                color: supr.colors.text,
                fontSize: supr.typography.sizes.xs.fontSize,
                lineHeight: supr.typography.sizes.xs.lineHeight,
                fontWeight: supr.typography.weights.semibold,
              }}>
              {`Speech engine · ${activePack.name}`}
            </Text>
            <Icon name="tune-variant" size={14} color={supr.colors.brand} />
          </Pressable>
        }>
        {/* Compact Recording Status Bar & Primary Actions */}
        <SuprCard style={{gap: supr.spacing[3]}}>
          <View style={styles.statusRow}>
            <ThreadSignalDots
              aiState={
                isRecording ? 'LISTENING' : store.isBusy ? 'THINKING' : 'IDLE'
              }
            />
            <View style={styles.statusCopy}>
              <Text
                accessibilityRole="header"
                style={{
                  color: supr.colors.text,
                  fontSize: supr.typography.sizes.base.fontSize,
                  lineHeight: supr.typography.sizes.base.lineHeight,
                  fontWeight: supr.typography.weights.semibold,
                }}>
                {status}
              </Text>
              <Text
                style={{
                  color: supr.colors.textMuted,
                  fontSize: supr.typography.sizes.xs.fontSize,
                  lineHeight: supr.typography.sizes.xs.lineHeight,
                }}>
                Keep the app open while recording (up to 60 min). Audio stays on
                your device.
              </Text>
            </View>
          </View>

          {store.isBusy && !isRecording ? (
            <View
              testID="capture-progress"
              style={[
                styles.progressTrack,
                {backgroundColor: supr.colors.surfaceRaised},
              ]}>
              <View
                style={[
                  styles.progressFill,
                  {
                    backgroundColor: supr.colors.brand,
                    width: indeterminateProgress
                      ? '45%'
                      : `${progressPercent}%`,
                  },
                ]}
              />
            </View>
          ) : null}

          <View style={styles.actions}>
            {isRecording ? (
              <>
                <SuprButton
                  testID="capture-stop-recording"
                  variant="primary"
                  size="md"
                  shape="pill"
                  icon={
                    <Icon
                      name="stop"
                      size={16}
                      color={supr.colors.brandForeground}
                    />
                  }
                  onPress={() => {
                    void store.stopRecording();
                  }}>
                  Stop & transcribe
                </SuprButton>
                <SuprButton
                  testID="capture-discard-recording"
                  variant="danger"
                  size="md"
                  shape="pill"
                  onPress={() => {
                    Alert.alert(
                      'Discard this recording?',
                      'Captured audio will be deleted.',
                      [
                        {text: 'Keep recording', style: 'cancel'},
                        {
                          text: 'Discard',
                          style: 'destructive',
                          onPress: () => {
                            void store.cancel();
                          },
                        },
                      ],
                    );
                  }}>
                  Discard
                </SuprButton>
              </>
            ) : (
              <>
                <SuprButton
                  testID="capture-record"
                  variant="primary"
                  size="md"
                  shape="pill"
                  disabled={store.isBusy}
                  icon={
                    <Icon
                      name="microphone"
                      size={16}
                      color={supr.colors.brandForeground}
                    />
                  }
                  onPress={() =>
                    preserveDraft(() => {
                      void store.startRecording();
                    })
                  }>
                  Record a meeting
                </SuprButton>
                <SuprButton
                  testID="capture-import"
                  variant="secondary"
                  size="md"
                  shape="pill"
                  disabled={store.isBusy}
                  icon={
                    <Icon
                      name="file-music-outline"
                      size={16}
                      color={supr.colors.brand}
                    />
                  }
                  onPress={() =>
                    preserveDraft(() => {
                      void importAudio();
                    })
                  }>
                  Import audio
                </SuprButton>
              </>
            )}
            {store.isBusy && !isRecording ? (
              <SuprButton
                testID="capture-cancel"
                variant="outline"
                size="md"
                shape="pill"
                disabled={store.state === 'cancelling'}
                onPress={() => {
                  void store.cancel();
                }}>
                Cancel
              </SuprButton>
            ) : null}
          </View>
        </SuprCard>

        {store.error || pickerError ? (
          <ThreadSection title="Your capture needs attention">
            <Text
              testID="capture-error"
              accessibilityRole="alert"
              style={{
                color: supr.colors.danger,
                fontSize: supr.typography.sizes.sm.fontSize,
                lineHeight: supr.typography.sizes.sm.lineHeight,
              }}>
              {pickerError ?? store.error}
            </Text>
            {selected &&
            (selected.audioPaths.length || selected.originalPath) ? (
              <SuprButton
                variant="secondary"
                size="sm"
                disabled={store.isBusy}
                onPress={() => {
                  void store.retryTranscription();
                }}>
                Retry local transcription
              </SuprButton>
            ) : null}
          </ThreadSection>
        ) : null}

        {store.notice ? (
          <Text
            testID="capture-notice"
            accessibilityLiveRegion="polite"
            style={{
              color: supr.colors.textMuted,
              fontSize: supr.typography.sizes.sm.fontSize,
              lineHeight: supr.typography.sizes.sm.lineHeight,
            }}>
            {store.notice}
          </Text>
        ) : null}

        {/* Active Transcript Workspace Immediately Below */}
        {selected ? (
          <ThreadSection
            index={1}
            title={selected.title}
            description={`${duration(selected.durationMs)} · ${selected.transcriptPath ? 'Saved on this device' : 'Audio retained on this device'}`}
            trailing={
              <SuprButton
                variant="danger"
                size="sm"
                disabled={store.isBusy}
                onPress={() => deleteCapture(selected)}>
                Delete
              </SuprButton>
            }>
            <SuprInput
              testID="capture-transcript"
              label="Transcript"
              placeholder="Your local transcript will appear here. Review and correct it before saving."
              value={store.transcriptDraft}
              onChangeText={store.updateTranscript}
              multiline
              editable={!store.isBusy}
              inputStyle={styles.editor}
            />
            <View style={styles.actions}>
              <SuprButton
                testID="capture-save"
                variant="primary"
                size="sm"
                disabled={!hasText || store.isBusy}
                onPress={() => {
                  void store.saveTranscript();
                }}>
                {store.dirty ? 'Save edits to workspace' : 'Save to workspace'}
              </SuprButton>
              <SuprButton
                testID="capture-transcribe"
                variant="secondary"
                size="sm"
                disabled={
                  store.isBusy ||
                  (!selected.audioPaths.length && !selected.originalPath)
                }
                onPress={() =>
                  preserveDraft(() => {
                    void store.retryTranscription();
                  })
                }>
                Transcribe again
              </SuprButton>
            </View>
            <View
              style={[styles.summaryIntro, {borderColor: supr.colors.border}]}>
              <Text
                style={{
                  color: supr.colors.text,
                  fontSize: supr.typography.sizes.base.fontSize,
                  lineHeight: supr.typography.sizes.base.lineHeight,
                  fontWeight: supr.typography.weights.semibold,
                }}>
                Summarize and find next steps
              </Text>
              <Text
                style={{
                  color: supr.colors.textMuted,
                  fontSize: supr.typography.sizes.xs.fontSize,
                  lineHeight: supr.typography.sizes.xs.lineHeight,
                }}>
                {target?.isRemote
                  ? 'You’ll review what goes to ' + target.label + ' first.'
                  : target
                    ? 'This summary stays on this device.'
                    : 'Set up Task Thread to summarize this transcript.'}{' '}
                Review names and deadlines before sharing.
              </Text>
              <SuprButton
                testID="capture-summarize"
                variant="outline"
                size="sm"
                icon={
                  <Icon
                    name="text-box-outline"
                    size={15}
                    color={supr.colors.brand}
                  />
                }
                disabled={!hasText || store.isBusy}
                onPress={
                  target ? summarize : () => navigation.navigate(ROUTES.MODELS)
                }>
                {target ? 'Summary & action items' : 'Set up assistant'}
              </SuprButton>
            </View>
            {store.summaryDraft ? (
              <SuprInput
                testID="capture-summary"
                label="Summary & action items"
                value={store.summaryDraft}
                onChangeText={store.updateSummary}
                multiline
                editable={!store.isBusy}
                inputStyle={styles.editor}
              />
            ) : null}
            <View style={styles.actions}>
              <SuprButton
                testID="capture-memory"
                variant="secondary"
                size="sm"
                disabled={!hasText || store.isBusy}
                onPress={() => {
                  void store.saveToMemory();
                }}>
                Save to Memory
              </SuprButton>
              <SuprButton
                testID="capture-open-chat"
                variant="outline"
                size="sm"
                disabled={!hasText || store.isBusy}
                onPress={() => {
                  void store.openInChat().then(opened => {
                    if (opened) {
                      navigation.navigate(ROUTES.CHAT);
                    }
                  });
                }}>
                Open text in chat
              </SuprButton>
            </View>
            <Text
              style={{
                color: supr.colors.textMuted,
                fontSize: supr.typography.sizes.xs.fontSize,
                lineHeight: supr.typography.sizes.xs.lineHeight,
              }}>
              These actions use your summary when present, otherwise the
              transcript. Memory follows your existing memory-sharing settings.
              Opening a chat adds text locally; it does not send a model
              request.
            </Text>
          </ThreadSection>
        ) : null}

        {selected ? (
          <>
            <MeetingReviewPanel store={store} />
            <MeetingTaskPanel store={store} />
          </>
        ) : null}

        {/* Capture History Immediately Below */}
        <ThreadSection
          index={2}
          title="Capture history"
          description={`${store.meetings.length} of 100 captures · saved text and recoverable audio`}>
          {!store.meetings.length ? (
            <Text
              style={{
                color: supr.colors.textMuted,
                fontSize: supr.typography.sizes.sm.fontSize,
                lineHeight: supr.typography.sizes.sm.lineHeight,
              }}>
              Your saved transcripts and retained recordings will live here.
            </Text>
          ) : (
            store.meetings.map(capture => {
              const isSelected = capture.id === selected?.id;
              return (
                <Pressable
                  key={capture.id}
                  testID={`capture-history-${capture.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${capture.title}`}
                  accessibilityState={{
                    selected: isSelected,
                    disabled: store.isBusy,
                  }}
                  disabled={store.isBusy}
                  onPress={() =>
                    preserveDraft(() => {
                      void store.select(capture.id);
                    })
                  }
                  style={[
                    styles.historyItem,
                    {
                      backgroundColor: isSelected
                        ? supr.colors.surfaceRaised
                        : supr.colors.surface,
                      borderColor: isSelected
                        ? supr.colors.brand
                        : supr.colors.border,
                      borderRadius: supr.radii.rounded,
                    },
                  ]}>
                  <View
                    style={[
                      styles.historyDot,
                      {
                        backgroundColor: isSelected
                          ? supr.colors.brand
                          : supr.colors.borderStrong,
                      },
                    ]}
                  />
                  <View style={styles.historyCopy}>
                    <Text
                      style={{
                        color: supr.colors.text,
                        fontSize: supr.typography.sizes.sm.fontSize,
                        lineHeight: supr.typography.sizes.sm.lineHeight,
                        fontWeight: supr.typography.weights.semibold,
                      }}>
                      {capture.title}
                    </Text>
                    <Text
                      style={{
                        color: supr.colors.textMuted,
                        fontSize: supr.typography.sizes.xs.fontSize,
                        lineHeight: supr.typography.sizes.xs.lineHeight,
                      }}>
                      {new Date(capture.createdAt).toLocaleDateString()} ·{' '}
                      {duration(capture.durationMs)} ·{' '}
                      {capture.transcriptPath
                        ? 'Transcript saved'
                        : 'Audio to review'}
                    </Text>
                  </View>
                </Pressable>
              );
            })
          )}
        </ThreadSection>

        <ThreadSection
          index={3}
          title="Voice chat"
          description="Dictate into a chat, edit the words, then send when you are ready.">
          <View style={styles.actions}>
            <SuprButton
              variant="secondary"
              size="sm"
              disabled={store.isBusy}
              icon={
                <Icon name="waveform" size={16} color={supr.colors.brand} />
              }
              onPress={() => navigation.navigate(ROUTES.VOICE_CONVERSATION)}>
              Talk to Thread
            </SuprButton>
            <SuprButton
              testID="capture-dictation"
              variant="outline"
              size="sm"
              icon={
                <Icon
                  name="message-text-outline"
                  size={16}
                  color={supr.colors.text}
                />
              }
              disabled={store.isBusy}
              onPress={() => navigation.navigate(ROUTES.CHAT)}>
              Open chat dictation
            </SuprButton>
          </View>
        </ThreadSection>

        {/* Speech Engine Bottom Sheet */}
        <Sheet
          isVisible={speechSheetVisible}
          onClose={() => setSpeechSheetVisible(false)}
          title="Speech engine"
          snapPoints={['65%', '88%']}>
          {speechSheetVisible ? (
            <Sheet.ScrollView contentContainerStyle={styles.sheetContent}>
              <SpeechPackPicker disabled={store.isBusy} />
            </Sheet.ScrollView>
          ) : null}
        </Sheet>
      </ThreadPage>
    );
  },
);

const styles = StyleSheet.create({
  enginePill: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: 240,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 9999,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  statusCopy: {
    flex: 1,
    gap: 2,
  },
  progressTrack: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: 4,
    borderRadius: 2,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  editor: {minHeight: 140, maxHeight: 400},
  summaryIntro: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 16,
    gap: 10,
  },
  historyItem: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderWidth: 1,
  },
  historyCopy: {flex: 1, gap: 4},
  historyDot: {height: 7, width: 7, borderRadius: 4},
  sheetContent: {paddingHorizontal: 16, paddingBottom: 32},
});
