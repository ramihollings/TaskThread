/**
 * Derives the Thread avatar's `aiState` and `audioAmplitude` from real app state.
 *
 * Priority: LISTENING (voice input) > SPEAKING (TTS playing/streaming)
 * > THINKING (a completion is generating) > ERROR > IDLE.
 *
 * Must be called inside an `observer` component (or another MobX
 * tracking context) — the stores are MobX observables. STTStore is
 * imported directly, not via the store barrel (see store/index.ts note:
 * the barrel binding is missed mid-cycle).
 */
import {chatSessionStore, modelStore, ttsStore, uiStore} from '../../store';
import {sttStore} from '../../store/STTStore';
import {meetingStore} from '../../store/MeetingStore';

import type {ThreadAiState} from './threadKnot';

export interface ThreadAvatarState {
  aiState: ThreadAiState;
  audioAmplitude?: number;
}

export function useThreadAvatarState(): ThreadAvatarState {
  if (sttStore.isListening || meetingStore.state === 'recording') {
    return {
      aiState: 'LISTENING',
      audioAmplitude: sttStore.isListening
        ? sttStore.audioAmplitude
        : undefined,
    };
  }
  // TTS playbackState.mode is 'idle' | 'streaming' | 'playing'.
  if (ttsStore.playbackState.mode !== 'idle') {
    return {
      aiState: 'SPEAKING',
      audioAmplitude: ttsStore.audioAmplitude,
    };
  }
  if (
    chatSessionStore.isGenerating ||
    ['importing', 'downloading-model', 'transcribing', 'summarizing'].includes(
      meetingStore.state,
    )
  ) {
    return {aiState: 'THINKING'};
  }
  if (
    meetingStore.state === 'error' ||
    Boolean(uiStore?.chatWarning) ||
    Boolean(modelStore?.modelLoadError) ||
    Boolean(sttStore.error)
  ) {
    return {aiState: 'ERROR'};
  }
  return {aiState: 'IDLE'};
}
