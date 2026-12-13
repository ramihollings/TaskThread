import {useAssistant} from '../../hooks/useAssistant';
import React, {useEffect, useRef, useState} from 'react';
import {Alert, AppState, Share, StyleSheet, View} from 'react-native';
import {Button, Text, TextInput} from 'react-native-paper';
import {observer} from 'mobx-react';
import {useIsFocused, useNavigation} from '@react-navigation/native';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {AvatarStage} from '../../components/ThreadPresenceDock';
import {avatarPresence} from '../../services/avatarPresence';
import {SpeechPackPicker} from '../CaptureScreen/components/SpeechPackPicker';
import {openWorkspaceChat} from '../../services/workspace/openWorkspaceChat';
import {
  VoiceConversation,
  VOICE_TURN_LIMIT,
} from '../../services/meetings/voiceConversation';
import {waitForVoicePause} from '../../services/meetings/voicePause';
import {modelStore, chatSessionStore, ttsStore} from '../../store';
import {sttStore} from '../../store/STTStore';
import {memoryStore} from '../../store/MemoryStore';
import {inferenceOwnership} from '../../services/inferenceOwnership';
import {ModelOrigin} from '../../utils/types';
import {ROUTES} from '../../utils/navigationConstants';
import {useTheme} from '../../hooks/useTheme';

const canSpeak = () =>
  Boolean(
    ttsStore.isTTSAvailable &&
    ttsStore.currentVoice &&
    ttsStore.currentVoice.engine !== 'system',
  );
const handsFreeReady = () =>
  Boolean(
    canSpeak() &&
    sttStore.modelState === 'ready' &&
    modelStore.engine &&
    modelStore.activeModel &&
    modelStore.activeModel.origin !== ModelOrigin.REMOTE,
  );

export const VoiceConversationScreen = observer(() => {
  const theme = useTheme();
  const navigation = useNavigation<any>();
  const isFocused = useIsFocused();
  const focused = useRef(isFocused);
  useAssistant(isFocused, undefined, true);
  focused.current = isFocused;
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ownsCapture = useRef(false);
  const [handsFree, setHandsFree] = useState(false);
  const session = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const foreground = () =>
    mounted.current && focused.current && AppState.currentState === 'active';
  const recordingPending = useRef(false);
  const captureGeneration = useRef(0);
  const [preparingCapture, setPreparingCapture] = useState(false);
  const transcriptNonce = sttStore.transcriptNonce;
  const baselineNonce = useRef(transcriptNonce);
  const [conversation] = useState(
    () =>
      new VoiceConversation({
        resolve() {
          const {activeModel: model, engine} = modelStore;
          return model && engine
            ? {
                engine,
                key: `${model.id}|${modelStore.contextId}`,
                local: model.origin !== ModelOrigin.REMOTE,
                inputBytes: Math.max(
                  256,
                  (modelStore.activeContextSettings?.n_ctx ??
                    modelStore.contextInitParams?.n_ctx ??
                    4096) - 1024,
                ),
              }
            : undefined;
        },
        acquire() {
          const lease = inferenceOwnership.acquire(
            'voice',
            () =>
              modelStore.inferencing ||
              chatSessionStore.isGenerating ||
              memoryStore.isConsolidating,
          );
          try {
            modelStore.setInferencing(true);
          } catch (e) {
            lease.release();
            throw e;
          }
          return () => lease.release(() => modelStore.setInferencing(false));
        },
        async stopSpeaking() {
          if (
            ttsStore.playbackState.mode !== 'idle' &&
            ttsStore.playbackState.messageId.startsWith('voice-')
          ) {
            await ttsStore.stop();
          }
        },
        async speak(id, text) {
          if (canSpeak()) {
            await ttsStore.play(id, text);
          }
        },
      }),
  );
  const stop = async () => {
    session.current?.abort();
    session.current = null;
    ++captureGeneration.current;
    recordingPending.current = false;
    if (mounted.current) {
      setHandsFree(false);
      setPreparingCapture(false);
    }
    const speech = ownsCapture.current
      ? sttStore.cancelListening()
      : Promise.resolve();
    ownsCapture.current = false;
    const reply = conversation.stop();
    await Promise.all([speech, reply]);
  };
  useEffect(() => {
    if (!isFocused) {
      void stop();
    }
    // Stop only this screen's owned work when a drawer route loses focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused]);
  useEffect(() => {
    mounted.current = true;
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        void stop();
      }
    });
    return () => {
      mounted.current = false;
      listener.remove();
      void stop();
    };
    // This screen owns one conversation and only cancels captures it started.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation]);
  const speechState = sttStore.state;
  useEffect(() => {
    // The hands-free loop consumes only its own completed transcription.
    if (session.current) return;
    if (speechState === 'error') ownsCapture.current = false;
    if (
      ownsCapture.current &&
      transcriptNonce !== baselineNonce.current &&
      sttStore.lastTranscript
    ) {
      setDraft(sttStore.lastTranscript);
      baselineNonce.current = transcriptNonce;
      ownsCapture.current = false;
      sttStore.clearTranscript();
    }
  }, [transcriptNonce, speechState]);
  const canStartTurn = () =>
    foreground() &&
    !sttStore.isBusy &&
    !conversation.busy &&
    !recordingPending.current;
  const record = async () => {
    if (!canStartTurn()) return;
    recordingPending.current = true;
    const generation = ++captureGeneration.current;
    setPreparingCapture(true);
    setError(null);
    baselineNonce.current = sttStore.transcriptNonce;
    try {
      await ttsStore.stop();
      if (
        !foreground() ||
        generation !== captureGeneration.current ||
        conversation.busy ||
        sttStore.isBusy
      ) {
        return;
      }
      ownsCapture.current = true;
      await sttStore.startListening(
        {
          title: 'Talk to Thread',
          message: 'Record one short turn and transcribe it on this device.',
          buttonPositive: 'Continue',
          buttonNegative: 'Cancel',
        },
        undefined,
        {localOnly: true},
      );
      if (generation !== captureGeneration.current) return;
      ownsCapture.current = sttStore.isListening;
      return ownsCapture.current;
    } catch (e) {
      if (generation === captureGeneration.current && mounted.current) {
        setError(String(e));
        ownsCapture.current = false;
      }
    } finally {
      if (generation === captureGeneration.current) {
        recordingPending.current = false;
        if (mounted.current) {
          setPreparingCapture(false);
        }
      }
    }
  };
  const send = async (prompt = draft) => {
    if (!canStartTurn()) return;
    const before = conversation.turns.length;
    await conversation.reply(prompt);
    if (conversation.turns.length > before && mounted.current) {
      setDraft('');
      if (!conversation.error) avatarPresence.signal('SUCCESS');
      return !conversation.error;
    }
    return false;
  };
  const beginHandsFree = async () => {
    if (session.current || draft.trim() || !foreground() || !handsFreeReady())
      return;
    const controller = new AbortController();
    const engine = modelStore.engine;
    session.current = controller;
    setHandsFree(true);
    const active = () =>
      !controller.signal.aborted &&
      foreground() &&
      engine === modelStore.engine &&
      handsFreeReady();
    try {
      while (active() && conversation.turns.length < VOICE_TURN_LIMIT) {
        if (!(await record()) || !active()) break;
        const result = await waitForVoicePause(controller.signal, () =>
          active() && sttStore.isListening ? sttStore.audioAmplitude : null,
        );
        if (!active()) break;
        if (result !== 'pause') {
          if (result === 'timeout')
            setError(
              'No clear turn detected. Try speaking closer to the microphone or use Record a turn.',
            );
          break;
        }
        await sttStore.stopListening();
        if (!active()) break;
        ownsCapture.current = false;
        const text = sttStore.lastTranscript;
        if (!text || sttStore.transcriptNonce === baselineNonce.current) break;
        sttStore.clearTranscript();
        setDraft(text);
        // reply() resolves after the neural voice finishes playing.
        if (!(await send(text))) break;
      }
    } catch (reason) {
      if (active()) setError(String(reason));
    } finally {
      if (session.current === controller) await stop();
    }
  };
  const offerHandsFree = () => {
    const generation = captureGeneration.current;
    Alert.alert(
      'Start hands-free?',
      'After a pause, Task Thread answers on this device without waiting for review. The microphone opens again after each spoken reply. Stop anytime or leave this screen. Up to six turns.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Start listening',
          onPress: () => {
            if (generation === captureGeneration.current && canStartTurn())
              void beginHandsFree();
          },
        },
      ],
    );
  };
  const isListening = sttStore.isListening && ownsCapture.current;
  const isSpeaking =
    ttsStore.playbackState.mode !== 'idle' &&
    ttsStore.playbackState.messageId.startsWith('voice-');
  const avatarState = isListening
    ? 'LISTENING'
    : isSpeaking
      ? 'SPEAKING'
      : conversation.busy
        ? 'THINKING'
        : error || conversation.error || sttStore.error
          ? 'ERROR'
          : avatarPresence.state;
  const avatarAmplitude = isListening
    ? sttStore.audioAmplitude
    : isSpeaking
      ? ttsStore.audioAmplitude
      : undefined;
  const busy =
    handsFree || conversation.busy || sttStore.isBusy || preparingCapture;
  const turnNumber = Math.min(
    conversation.turns.length + (isSpeaking ? 0 : 1),
    VOICE_TURN_LIMIT,
  );
  const secondary = {color: theme.colors.textSecondary};
  return (
    <ThreadPage
      title="Talk to Thread"
      description="Review each turn or talk hands-free on this device. Export your conversation before leaving.">
      <View style={styles.avatarSection}>
        <AvatarStage
          avatarSize={handsFree ? 136 : 168}
          aiState={avatarState}
          audioAmplitude={avatarAmplitude}
        />
        <Text style={secondary}>
          {modelStore.activeModel &&
          modelStore.activeModel.origin !== ModelOrigin.REMOTE
            ? 'Speaking on this device'
            : modelStore.isContextLoading
              ? 'Getting ready…'
              : 'Voice conversations need on-device replies.'}
        </Text>
        {!modelStore.isContextLoading &&
          (!modelStore.engine ||
            modelStore.activeModel?.origin === ModelOrigin.REMOTE) && (
            <Button onPress={() => navigation.navigate(ROUTES.MODELS)}>
              Set up on-device replies
            </Button>
          )}
      </View>
      <ThreadSection
        title={
          handsFree
            ? `Hands-free · ${turnNumber} of ${VOICE_TURN_LIMIT}`
            : 'Your next thought'
        }>
        {handsFree ? (
          <>
            <Text
              accessibilityLiveRegion="polite"
              style={{color: theme.colors.onSurface}}>
              {isListening
                ? 'Listening… Pause to ask.'
                : isSpeaking
                  ? 'Speaking…'
                  : conversation.busy
                    ? 'Thinking…'
                    : sttStore.state === 'transcribing'
                      ? 'Transcribing…'
                      : 'Preparing the microphone…'}
            </Text>
            <Button
              mode="contained"
              icon="stop"
              testID="voice-stop-hands-free"
              onPress={() => {
                void stop();
              }}>
              Stop hands-free
            </Button>
          </>
        ) : (
          <>
            <TextInput
              testID="voice-draft"
              label="Review or type your words"
              value={draft}
              onChangeText={setDraft}
              maxLength={6000}
              multiline
              mode="outlined"
              disabled={busy}
            />
            <View style={styles.actions}>
              {ownsCapture.current && sttStore.isListening ? (
                <Button
                  mode="contained"
                  icon="stop"
                  onPress={() => {
                    void sttStore.stopListening();
                  }}>
                  Finish speaking
                </Button>
              ) : (
                <Button
                  testID="voice-record"
                  icon="microphone"
                  mode="outlined"
                  disabled={busy}
                  onPress={() => {
                    void record();
                  }}>
                  Record a turn
                </Button>
              )}
              <Button
                testID="voice-ask"
                mode="contained"
                disabled={!draft.trim() || busy}
                onPress={() => {
                  void send();
                }}>
                Ask Thread locally
              </Button>
              {conversation.busy || ownsCapture.current || preparingCapture ? (
                <Button
                  onPress={() => {
                    void stop();
                  }}>
                  Interrupt
                </Button>
              ) : !draft.trim() &&
                conversation.turns.length < VOICE_TURN_LIMIT ? (
                <Button
                  testID="voice-hands-free"
                  mode="text"
                  disabled={sttStore.isBusy || !handsFreeReady()}
                  onPress={offerHandsFree}>
                  Start hands-free
                </Button>
              ) : null}
            </View>
            <Text style={secondary}>
              {preparingCapture
                ? 'Preparing your local microphone…'
                : sttStore.isBusy && ownsCapture.current
                  ? `Speech: ${sttStore.state}`
                  : 'Recording stops after two minutes. Keep this screen open.'}
            </Text>
            <Text style={secondary}>
              {handsFreeReady()
                ? `Replies use your local ${ttsStore.currentVoice?.name} voice.`
                : 'Hands-free needs on-device replies, a speech pack and a neural voice.'}
            </Text>
            <Button
              disabled={busy}
              onPress={() => navigation.navigate(ROUTES.SETTINGS)}>
              Voice settings
            </Button>
          </>
        )}
        {error || conversation.error || sttStore.error ? (
          <Text accessibilityRole="alert" style={{color: theme.colors.error}}>
            {error ?? conversation.error ?? sttStore.error?.message}
          </Text>
        ) : null}
      </ThreadSection>
      {conversation.turns.map((turn, index) => (
        <ThreadSection key={turn.id} title={`Turn ${index + 1}`}>
          <Text selectable style={{color: theme.colors.champagne}}>
            {turn.prompt}
          </Text>
          <Text selectable style={{color: theme.colors.onSurface}}>
            {turn.response}
          </Text>
        </ThreadSection>
      ))}
      {conversation.turns.length ? (
        <View style={styles.actions}>
          <Button
            disabled={busy}
            onPress={() => {
              void Share.share({
                title: 'Conversation with Thread',
                message: conversation.text,
              }).catch(e => setError(String(e)));
            }}>
            Export conversation
          </Button>
          <Button
            disabled={busy || conversation.text.length > 12000}
            onPress={() => {
              void openWorkspaceChat(
                {prompt: conversation.text},
                (route, params) => navigation.navigate(route, params),
              ).catch(e => setError(String(e)));
            }}>
            Open text in chat
          </Button>
          <Button
            disabled={busy}
            onPress={() =>
              Alert.alert(
                'Clear this voice conversation?',
                'Export first if you want to keep these turns.',
                [
                  {text: 'Keep it', style: 'cancel'},
                  {text: 'Clear', onPress: conversation.clear},
                ],
              )
            }>
            Start fresh
          </Button>
        </View>
      ) : null}
      <ThreadSection title="Speech that stays with you">
        <SpeechPackPicker disabled={busy} />
      </ThreadSection>
    </ThreadPage>
  );
});

const styles = StyleSheet.create({
  avatarSection: {alignItems: 'center', gap: 12, overflow: 'hidden'},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
});
