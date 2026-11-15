jest.mock('../../../store', () => ({
  chatSessionStore: {isGenerating: false},
  ttsStore: {playbackState: {mode: 'idle'}},
}));
jest.mock('../../../store/STTStore', () => ({sttStore: {isListening: false}}));
jest.mock('../../../store/MeetingStore', () => ({
  meetingStore: {state: 'idle'},
}));
import {chatSessionStore, ttsStore} from '../../../store';
import {sttStore} from '../../../store/STTStore';
import {meetingStore, type MeetingState} from '../../../store/MeetingStore';
import {useThreadAvatarState} from '../useThreadAvatarState';

describe('avatar activity', () => {
  beforeEach(() => {
    Object.assign(sttStore, {isListening: false});
    Object.assign(ttsStore, {playbackState: {mode: 'idle'}});
    Object.assign(chatSessionStore, {isGenerating: false});
    Object.assign(meetingStore, {state: 'idle'});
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
  it('prioritizes active dictation, playback and generation over an old meeting error', () => {
    Object.assign(meetingStore, {state: 'error'});
    Object.assign(chatSessionStore, {isGenerating: true});
    expect(useThreadAvatarState().aiState).toBe('THINKING');
    Object.assign(ttsStore, {playbackState: {mode: 'playing'}});
    expect(useThreadAvatarState().aiState).toBe('SPEAKING');
    Object.assign(sttStore, {isListening: true});
    expect(useThreadAvatarState().aiState).toBe('LISTENING');
  });
});
