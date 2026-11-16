/* eslint-disable no-void */
import React, {useEffect, useState} from 'react';
import {Alert, AppState, Pressable, StyleSheet, View} from 'react-native';
import {Button, ProgressBar, Text, TextInput} from 'react-native-paper';
import {observer} from 'mobx-react';
import {useIsFocused, useNavigation} from '@react-navigation/native';
import {pick, types} from '@react-native-documents/picker';

import {SpeechPackPicker} from './components/SpeechPackPicker';
import {MeetingReviewPanel} from './components/MeetingReviewPanel';
import {MeetingTaskPanel} from './components/MeetingTaskPanel';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {ThreadAvatar} from '../../components/ThreadAvatar';
import {useTheme} from '../../hooks/useTheme';
import {meetingStore, type MeetingStore} from '../../store/MeetingStore';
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
    const theme = useTheme();
    const navigation = useNavigation<any>();
    const isFocused = useIsFocused();
    const [now, setNow] = useState(Date.now());
    const [pickerError, setPickerError] = useState<string | null>(null);
    const isRecording = store.state === 'recording';
    const selected = store.selected;
    const target = store.summaryTarget;
    const hasText = Boolean(store.transcriptDraft.trim());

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

    useEffect(() => {
      const requested = route?.params?.meetingId;
      if (store.loaded && requested && requested !== store.selectedId) {
        preserveDraft(() => {
          void store.select(requested);
        });
      }
      // Route changes intentionally request a selection; ordinary edits do not.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [route?.params?.meetingId, store.loaded]);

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
        'Share meeting text with your selected model?',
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
                  : 'A place for spoken thoughts';

    return (
      <ThreadPage
        testID="capture-screen"
        eyebrow="YOUR PERSONAL THREAD"
        title="Capture"
        description="Turn a conversation into something you can return to.">
        <View style={styles.hero}>
          <ThreadAvatar
            size={190}
            aiState={
              isRecording ? 'LISTENING' : store.isBusy ? 'THINKING' : 'IDLE'
            }
          />
          <Text
            accessibilityRole="header"
            style={[
              theme.typography.titleM,
              styles.center,
              {color: theme.colors.onBackground},
            ]}>
            {status}
          </Text>
          <Text
            style={[
              theme.typography.bodyM,
              styles.center,
              {color: theme.colors.textSecondary},
            ]}>
            Local Whisper turns spoken thoughts into editable text. Choose a
            speech pack below; audio stays on your device.
          </Text>
          {store.isBusy && !isRecording ? (
            <ProgressBar
              testID="capture-progress"
              indeterminate={
                store.state === 'importing' ||
                store.state === 'requesting-permission' ||
                store.state === 'cancelling'
              }
              progress={store.progress}
              style={styles.progress}
            />
          ) : null}
        </View>

        <ThreadSection
          title={
            isRecording
              ? 'Your meeting is recording'
              : 'Bring a meeting into Thread'
          }
          description="Keep the app open. Recording stops when you leave the foreground. Up to 60 minutes; imports up to 256 MiB.">
          <View style={styles.actions}>
            {isRecording ? (
              <>
                <Button
                  testID="capture-stop-recording"
                  icon="stop"
                  mode="contained"
                  onPress={() => {
                    void store.stopRecording();
                  }}>
                  Stop & transcribe
                </Button>
                <Button
                  testID="capture-discard-recording"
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
                </Button>
              </>
            ) : (
              <>
                <Button
                  testID="capture-record"
                  icon="microphone"
                  mode="contained"
                  disabled={store.isBusy}
                  onPress={() =>
                    preserveDraft(() => {
                      void store.startRecording();
                    })
                  }>
                  Record a meeting
                </Button>
                <Button
                  testID="capture-import"
                  icon="file-music-outline"
                  mode="outlined"
                  disabled={store.isBusy}
                  onPress={() =>
                    preserveDraft(() => {
                      void importAudio();
                    })
                  }>
                  Import audio
                </Button>
              </>
            )}
            {store.isBusy && !isRecording ? (
              <Button
                testID="capture-cancel"
                disabled={store.state === 'cancelling'}
                onPress={() => {
                  void store.cancel();
                }}>
                Cancel
              </Button>
            ) : null}
          </View>
          <Text
            style={[
              theme.typography.bodyS,
              {color: theme.colors.textSecondary},
            ]}>
            Import WAV, MP3, M4A or AAC. The selected speech pack downloads once
            before transcription. Speaker identification and background
            recording are not available.
          </Text>
        </ThreadSection>

        <ThreadSection title="Your local speech engine">
          <SpeechPackPicker disabled={store.isBusy} />
        </ThreadSection>

        {store.error || pickerError ? (
          <ThreadSection title="Your capture needs attention">
            <Text
              testID="capture-error"
              accessibilityRole="alert"
              style={{color: theme.colors.error}}>
              {pickerError ?? store.error}
            </Text>
            {selected &&
            (selected.audioPaths.length || selected.originalPath) ? (
              <Button
                disabled={store.isBusy}
                onPress={() => {
                  void store.retryTranscription();
                }}>
                Retry local transcription
              </Button>
            ) : null}
          </ThreadSection>
        ) : null}
        {store.notice ? (
          <Text
            testID="capture-notice"
            accessibilityLiveRegion="polite"
            style={[
              theme.typography.bodyM,
              {color: theme.colors.textSecondary},
            ]}>
            {store.notice}
          </Text>
        ) : null}

        {selected ? (
          <ThreadSection
            title={selected.title}
            description={`${duration(selected.durationMs)} · ${selected.transcriptPath ? 'Saved on this device' : 'Audio retained on this device'}`}
            trailing={
              <Button
                disabled={store.isBusy}
                textColor={theme.colors.error}
                onPress={() => deleteCapture(selected)}>
                Delete
              </Button>
            }>
            <TextInput
              testID="capture-transcript"
              label="Transcript"
              placeholder="Your local transcript will appear here. Review and correct it before saving."
              value={store.transcriptDraft}
              onChangeText={store.updateTranscript}
              multiline
              disabled={store.isBusy}
              mode="outlined"
              style={styles.editor}
            />
            <View style={styles.actions}>
              <Button
                testID="capture-save"
                mode="contained"
                disabled={!hasText || store.isBusy}
                onPress={() => {
                  void store.saveTranscript();
                }}>
                {store.dirty ? 'Save edits to workspace' : 'Save to workspace'}
              </Button>
              <Button
                testID="capture-transcribe"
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
              </Button>
            </View>
            <View
              style={[
                styles.summaryIntro,
                {borderColor: theme.colors.dividerChampagne},
              ]}>
              <Text
                style={[
                  theme.typography.titleM,
                  {color: theme.colors.onSurface},
                ]}>
                Find the useful parts
              </Text>
              <Text
                style={[
                  theme.typography.bodyS,
                  {color: theme.colors.textSecondary},
                ]}>
                {target
                  ? `Selected model: ${target.label}.`
                  : 'Choose and load a model in Library to generate a summary.'}{' '}
                Summaries may miss details; review agreed owners and deadlines.
              </Text>
              <Button
                testID="capture-summarize"
                icon="text-box-outline"
                mode="outlined"
                disabled={!hasText || store.isBusy}
                onPress={summarize}>
                Summary & action items
              </Button>
            </View>
            {store.summaryDraft ? (
              <TextInput
                testID="capture-summary"
                label="Summary & action items"
                value={store.summaryDraft}
                onChangeText={store.updateSummary}
                multiline
                disabled={store.isBusy}
                mode="outlined"
                style={styles.editor}
              />
            ) : null}
            <View style={styles.actions}>
              <Button
                testID="capture-memory"
                disabled={!hasText || store.isBusy}
                onPress={() => {
                  void store.saveToMemory();
                }}>
                Save to Memory
              </Button>
              <Button
                testID="capture-open-chat"
                disabled={!hasText || store.isBusy}
                onPress={() => {
                  void store.openInChat().then(opened => {
                    if (opened) {
                      navigation.navigate(ROUTES.CHAT);
                    }
                  });
                }}>
                Open text in chat
              </Button>
            </View>
            <Text
              style={[
                theme.typography.bodyS,
                {color: theme.colors.textSecondary},
              ]}>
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

        <ThreadSection
          title="Capture history"
          description={`${store.meetings.length} of 100 captures · saved text and recoverable audio`}>
          {!store.meetings.length ? (
            <Text
              style={[
                theme.typography.bodyM,
                {color: theme.colors.textSecondary},
              ]}>
              Your saved transcripts and retained recordings will live here.
            </Text>
          ) : (
            store.meetings.map(capture => (
              <Pressable
                key={capture.id}
                testID={`capture-history-${capture.id}`}
                accessibilityRole="button"
                accessibilityLabel={`Open ${capture.title}`}
                accessibilityState={{
                  selected: capture.id === selected?.id,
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
                    borderColor:
                      capture.id === selected?.id
                        ? theme.colors.champagne
                        : theme.colors.dividerChampagne,
                  },
                ]}>
                <View
                  style={[
                    styles.historyDot,
                    {backgroundColor: theme.colors.champagne},
                  ]}
                />
                <View style={styles.historyCopy}>
                  <Text
                    style={[
                      theme.typography.titleS,
                      {color: theme.colors.onSurface},
                    ]}>
                    {capture.title}
                  </Text>
                  <Text
                    style={[
                      theme.typography.bodyS,
                      {color: theme.colors.textSecondary},
                    ]}>
                    {new Date(capture.createdAt).toLocaleDateString()} ·{' '}
                    {duration(capture.durationMs)} ·{' '}
                    {capture.transcriptPath
                      ? 'Transcript saved'
                      : 'Audio to review'}
                  </Text>
                </View>
              </Pressable>
            ))
          )}
        </ThreadSection>

        <ThreadSection
          title="Just a quick thought?"
          description="Dictate into a chat, edit the words, then send when you are ready.">
          <Button
            disabled={store.isBusy}
            icon="waveform"
            mode="contained-tonal"
            onPress={() => navigation.navigate(ROUTES.VOICE_CONVERSATION)}>
            Talk to Thread
          </Button>
          <Button
            testID="capture-dictation"
            icon="message-text-outline"
            disabled={store.isBusy}
            onPress={() => navigation.navigate(ROUTES.CHAT)}>
            Open chat dictation
          </Button>
        </ThreadSection>
      </ThreadPage>
    );
  },
);

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: 12,
    paddingBottom: 16,
    paddingHorizontal: 12,
  },
  center: {textAlign: 'center', maxWidth: 520},
  progress: {width: 220, maxWidth: '100%', height: 4, borderRadius: 2},
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  editor: {minHeight: 160, maxHeight: 440},
  summaryIntro: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 20,
    gap: 12,
  },
  historyItem: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderWidth: 1,
    borderRadius: 18,
  },
  historyCopy: {flex: 1, gap: 6},
  historyDot: {height: 7, width: 7, borderRadius: 4},
});
