import React, {useEffect, useRef, useState} from 'react';
import {Alert, AppState, Share, StyleSheet, View} from 'react-native';
import {Button, Text, TextInput} from 'react-native-paper';
import {observer} from 'mobx-react';
import {useIsFocused, useNavigation} from '@react-navigation/native';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {
  ThreadAvatar,
  useResolvedThreadAvatarConfig,
} from '../../components/ThreadAvatar';
import {SpeechPackPicker} from '../CaptureScreen/components/SpeechPackPicker';
import {openWorkspaceChat} from '../../services/workspace/openWorkspaceChat';
import {VoiceConversation} from '../../services/meetings/voiceConversation';
import {modelStore, chatSessionStore, palStore, ttsStore} from '../../store';
import {sttStore} from '../../store/STTStore';
import {memoryStore} from '../../store/MemoryStore';
import {inferenceOwnership} from '../../services/inferenceOwnership';
import {ModelOrigin} from '../../utils/types';
import {ROUTES} from '../../utils/navigationConstants';
import {useTheme} from '../../hooks/useTheme';
export const VoiceConversationScreen = observer(() => {
  const theme = useTheme();
  const navigation = useNavigation<any>();
  const isFocused = useIsFocused();
  const activePalId = chatSessionStore.activePalId;
  const activePal = activePalId ? palStore.getPalById(activePalId) : undefined;
  const {config: avatarConfig} = useResolvedThreadAvatarConfig(
    activePal?.avatarConfig,
  );
  const focused = useRef(isFocused);
  focused.current = isFocused;
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ownsCapture = useRef(false);
  const mounted = useRef(true);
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
                  (modelStore.contextInitParams?.n_ctx ?? 4096) - 1024,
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
          if (
            ttsStore.currentVoice &&
            ttsStore.currentVoice.engine !== 'system' &&
            ttsStore.isTTSAvailable
          ) {
            await ttsStore.play(id, text);
          }
        },
      }),
  );
  const stop = async () => {
    ++captureGeneration.current;
    recordingPending.current = false;
    if (mounted.current) {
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
  useEffect(() => {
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
  }, [transcriptNonce]);
  const record = async () => {
    if (sttStore.isBusy || conversation.busy || recordingPending.current) {
      return;
    }
    recordingPending.current = true;
    const generation = ++captureGeneration.current;
    setPreparingCapture(true);
    setError(null);
    baselineNonce.current = sttStore.transcriptNonce;
    try {
      await ttsStore.stop();
      if (
        !mounted.current ||
        !focused.current ||
        generation !== captureGeneration.current ||
        conversation.busy ||
        AppState.currentState !== 'active' ||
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
      if (!sttStore.isBusy && !sttStore.isListening) {
        ownsCapture.current = false;
      }
    } catch (e) {
      setError(String(e));
      ownsCapture.current = false;
    } finally {
      if (generation === captureGeneration.current) {
        recordingPending.current = false;
        if (mounted.current) {
          setPreparingCapture(false);
        }
      }
    }
  };
  const send = async () => {
    if (
      !focused.current ||
      recordingPending.current ||
      sttStore.isBusy ||
      conversation.busy
    ) {
      return;
    }
    const before = conversation.turns.length;
    await conversation.reply(draft);
    if (conversation.turns.length > before && mounted.current) {
      setDraft('');
    }
  };
  return (
    <ThreadPage
      eyebrow="A MOMENT WITH YOUR THREAD"
      title="Talk to Thread"
      description="Speak, review your words, then ask your on-device model. Keep this screen open for up to six turns. Export or open the text in chat before leaving.">
      <View style={styles.avatarSection}>
        <ThreadAvatar
          size={210}
          config={avatarConfig}
          aiState={
            sttStore.isListening && ownsCapture.current
              ? 'LISTENING'
              : ttsStore.playbackState.mode !== 'idle' &&
                  ttsStore.playbackState.messageId.startsWith('voice-')
                ? 'SPEAKING'
                : conversation.busy
                  ? 'THINKING'
                  : 'IDLE'
          }
        />
        <Text style={{color: theme.colors.textSecondary}}>
          {modelStore.activeModel
            ? `Selected model: ${modelStore.activeModel.name}`
            : 'Load a local model in Library to begin.'}
        </Text>
      </View>
      <ThreadSection title="Your next thought">
        <TextInput
          testID="voice-draft"
          label="Review or type your words"
          value={draft}
          onChangeText={setDraft}
          maxLength={6000}
          multiline
          mode="outlined"
          disabled={conversation.busy || sttStore.isBusy || preparingCapture}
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
              disabled={
                conversation.busy || sttStore.isBusy || preparingCapture
              }
              onPress={() => {
                void record();
              }}>
              Record a turn
            </Button>
          )}
          <Button
            testID="voice-ask"
            mode="contained"
            disabled={
              !draft.trim() ||
              conversation.busy ||
              sttStore.isBusy ||
              preparingCapture
            }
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
          ) : null}
        </View>
        <Text style={{color: theme.colors.textSecondary}}>
          {preparingCapture
            ? 'Preparing your local microphone…'
            : sttStore.isBusy && ownsCapture.current
              ? `Speech: ${sttStore.state}`
              : 'Recording stops after two minutes. Keep this screen open.'}
        </Text>
        <Text style={{color: theme.colors.textSecondary}}>
          {ttsStore.currentVoice?.engine !== 'system' &&
          ttsStore.currentVoice &&
          ttsStore.isTTSAvailable
            ? `Replies use your local ${ttsStore.currentVoice.name} voice.`
            : 'Replies appear as text. Select a downloaded neural voice in Settings for private spoken replies.'}
        </Text>
        <Button
          disabled={conversation.busy || sttStore.isBusy || preparingCapture}
          onPress={() => navigation.navigate(ROUTES.SETTINGS)}>
          Voice settings
        </Button>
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
            disabled={conversation.busy}
            onPress={() => {
              void Share.share({
                title: 'Conversation with Thread',
                message: conversation.text,
              }).catch(e => setError(String(e)));
            }}>
            Export conversation
          </Button>
          <Button
            disabled={conversation.busy || conversation.text.length > 12000}
            onPress={() => {
              void openWorkspaceChat(
                {prompt: conversation.text},
                (route, params) => navigation.navigate(route, params),
              ).catch(e => setError(String(e)));
            }}>
            Open text in chat
          </Button>
          <Button
            disabled={conversation.busy}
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
        <SpeechPackPicker
          disabled={conversation.busy || sttStore.isBusy || preparingCapture}
        />
      </ThreadSection>
    </ThreadPage>
  );
});

const styles = StyleSheet.create({
  avatarSection: {alignItems: 'center', gap: 12},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
});
