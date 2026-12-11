jest.mock('../../../store', () => ({
  chatSessionStore: {isGenerating: false},
  modelStore: {modelLoadError: null},
  ttsStore: {playbackState: {mode: 'idle'}, audioAmplitude: 0},
  uiStore: {chatWarning: null},
}));
jest.mock('../../../store/STTStore', () => ({
  sttStore: {isListening: false, error: null, audioAmplitude: 0},
}));
jest.mock('../../../store/MeetingStore', () => ({
  meetingStore: {state: 'idle'},
}));
import {chatSessionStore, modelStore, ttsStore, uiStore} from '../../../store';
import {sttStore} from '../../../store/STTStore';
import {meetingStore, type MeetingState} from '../../../store/MeetingStore';
import {useThreadAvatarState} from '../useThreadAvatarState';

describe('avatar activity', () => {
  beforeEach(() => {
    Object.assign(sttStore, {
      isListening: false,
      error: null,
      audioAmplitude: 0,
    });
    Object.assign(ttsStore, {playbackState: {mode: 'idle'}, audioAmplitude: 0});
    Object.assign(chatSessionStore, {isGenerating: false});
    Object.assign(meetingStore, {state: 'idle'});
    Object.assign(uiStore, {chatWarning: null});
    Object.assign(modelStore, {modelLoadError: null});
  });
  it.each<MeetingState>([
    'recording',
    'transcribing',
    'summarizing',
    'importing',
    'downloading-model',
    'error',
  ])('reflects meeting %s', state => {
    Object.assign(meetingStore, {state});
    expect(useThreadAvatarState().aiState).toBe(
      state === 'recording'
        ? 'LISTENING'
        : state === 'error'
          ? 'ERROR'
          : 'THINKING',
    );
  });
  it('maps uiStore.chatWarning, modelStore.modelLoadError, and sttStore.error to ERROR', () => {
    expect(useThreadAvatarState()).toEqual({aiState: 'IDLE'});

    Object.assign(uiStore, {chatWarning: {message: 'warning'}});
    expect(useThreadAvatarState()).toEqual({aiState: 'ERROR'});
    Object.assign(uiStore, {chatWarning: null});

    Object.assign(modelStore, {modelLoadError: {message: 'load failed'}});
    expect(useThreadAvatarState()).toEqual({aiState: 'ERROR'});
    Object.assign(modelStore, {modelLoadError: null});

    Object.assign(sttStore, {error: {kind: 'no-speech', message: 'no speech'}});
    expect(useThreadAvatarState()).toEqual({aiState: 'ERROR'});
  });
  it('prioritizes active dictation, playback and generation over chat, model, speech, and meeting errors', () => {
    Object.assign(meetingStore, {state: 'error'});
    Object.assign(uiStore, {chatWarning: {message: 'warning'}});
    Object.assign(modelStore, {modelLoadError: {message: 'load failed'}});
    Object.assign(sttStore, {
      error: {kind: 'init-failed', message: 'mic fail'},
    });
    expect(useThreadAvatarState().aiState).toBe('ERROR');

    Object.assign(chatSessionStore, {isGenerating: true});
    expect(useThreadAvatarState().aiState).toBe('THINKING');

    Object.assign(ttsStore, {
      playbackState: {mode: 'playing'},
      audioAmplitude: 0.62,
    });
    expect(useThreadAvatarState()).toEqual({
      aiState: 'SPEAKING',
      audioAmplitude: 0.62,
    });

    Object.assign(sttStore, {isListening: true, audioAmplitude: 0.78});
    expect(useThreadAvatarState()).toEqual({
      aiState: 'LISTENING',
      audioAmplitude: 0.78,
    });
  });
});
