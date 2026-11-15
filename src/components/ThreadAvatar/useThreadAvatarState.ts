/**
 * Derives the Thread avatar's `aiState` from real app state.
 *
 * Priority: LISTENING (voice input) > SPEAKING (TTS playing/streaming)
 * > THINKING (a completion is generating) > IDLE.
 *
 * Must be called inside an `observer` component (or another MobX
 * tracking context) — the stores are MobX observables. STTStore is
 * imported directly, not via the store barrel (see store/index.ts note:
 * the barrel binding is missed mid-cycle).
 */
import {chatSessionStore, ttsStore} from '../../store';
import {sttStore} from '../../store/STTStore';
import {meetingStore} from '../../store/MeetingStore';

import type {ThreadAiState} from './threadKnot';

export function useThreadAvatarState(): {aiState: ThreadAiState} {
  if (sttStore.isListening || meetingStore.state === 'recording') {
    return {aiState: 'LISTENING'};
  }
  // TTS playbackState.mode is 'idle' | 'streaming' | 'playing'.
  if (ttsStore.playbackState.mode !== 'idle') {
    return {aiState: 'SPEAKING'};
  }
  if (
    chatSessionStore.isGenerating ||
    ['importing', 'downloading-model', 'transcribing', 'summarizing'].includes(
      meetingStore.state,
    )
  ) {
    return {aiState: 'THINKING'};
  }
  if (meetingStore.state === 'error') {
    return {aiState: 'ERROR'};
  }
  return {aiState: 'IDLE'};
}
