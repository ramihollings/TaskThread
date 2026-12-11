import React from 'react';
import {AppState} from 'react-native';
import {act, fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {VoiceConversationScreen} from '../VoiceConversationScreen';
import {sttStore} from '../../../store/STTStore';
import {ttsStore} from '../../../store';
let mockFocused = true;
let lastAvatarProps: {aiState?: string; audioAmplitude?: number} = {};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: jest.fn()}),
  useIsFocused: () => mockFocused,
}));
jest.mock('../../../components/ThreadAvatar', () => ({
  ThreadAvatar: (props: {aiState?: string; audioAmplitude?: number}) => {
    lastAvatarProps = props;
    return null;
  },
}));
jest.mock('../../CaptureScreen/components/SpeechPackPicker', () => ({
  SpeechPackPicker: () => null,
}));
jest.mock('../../../store/STTStore', () => ({
  sttStore: {
    isBusy: false,
    isListening: false,
    state: 'idle',
    error: null,
    audioAmplitude: 0,
    transcriptNonce: 0,
    lastTranscript: null,
    startListening: jest.fn(async () => {}),
    cancelListening: jest.fn(async () => {}),
    stopListening: jest.fn(async () => {}),
    clearTranscript: jest.fn(),
  },
}));
beforeEach(() => {
  mockFocused = true;
  lastAvatarProps = {};
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    value: 'active',
  });
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({remove: jest.fn()});
  Object.assign(sttStore, {
    isBusy: false,
    isListening: false,
    error: null,
    audioAmplitude: 0,
  });
  Object.assign(ttsStore, {
    playbackState: {mode: 'idle'},
    audioAmplitude: 0,
  });
  sttStore.state = 'idle';
  jest.clearAllMocks();
});
it('prevents a late microphone start after leaving the drawer screen during voice preparation', async () => {
  let finish!: () => void;
  const stop = jest.spyOn(ttsStore, 'stop').mockImplementationOnce(
    () =>
      new Promise<void>(r => {
        finish = r;
      }),
  );
  const screen = render(<VoiceConversationScreen />);
  fireEvent.press(screen.getByTestId('voice-record'));
  mockFocused = false;
  screen.rerender(
    React.createElement(VoiceConversationScreen, {focusUpdate: 1} as any),
  );
  await act(async () => {
    finish();
  });
  expect(sttStore.startListening).not.toHaveBeenCalled();
  stop.mockRestore();
});
it('disables sending a turn while microphone preparation is pending', async () => {
  let finish!: () => void;
  const stop = jest.spyOn(ttsStore, 'stop').mockImplementationOnce(
    () =>
      new Promise<void>(r => {
        finish = r;
      }),
  );
  const screen = render(<VoiceConversationScreen />);
  fireEvent.changeText(screen.getByTestId('voice-draft'), 'A thought');
  fireEvent.press(screen.getByTestId('voice-record'));
  expect(
    screen.getByTestId('voice-ask').props.accessibilityState.disabled,
  ).toBe(true);
  mockFocused = false;
  screen.rerender(
    React.createElement(VoiceConversationScreen, {focusUpdate: 1} as any),
  );
  await act(async () => {
    finish();
  });
  expect(sttStore.startListening).not.toHaveBeenCalled();
  stop.mockRestore();
});
it('does not cancel someone else’s dictation after its own capture failed to start', async () => {
  const stop = jest.spyOn(ttsStore, 'stop').mockResolvedValue();
  const screen = render(<VoiceConversationScreen />);
  fireEvent.press(screen.getByTestId('voice-record'));
  await waitFor(() => expect(sttStore.startListening).toHaveBeenCalled());
  await act(async () => {});
  Object.assign(sttStore, {isBusy: true});
  mockFocused = false;
  screen.rerender(
    React.createElement(VoiceConversationScreen, {focusUpdate: 1} as any),
  );
  expect(sttStore.cancelListening).not.toHaveBeenCalled();
  stop.mockRestore();
});

it('maps sttStore.error to ERROR and wires live audioAmplitude for LISTENING and SPEAKING', async () => {
  const stop = jest.spyOn(ttsStore, 'stop').mockResolvedValue();
  (sttStore.startListening as jest.Mock).mockImplementationOnce(async () => {
    Object.assign(sttStore, {
      isBusy: true,
      isListening: true,
      state: 'listening',
      audioAmplitude: 0.72,
    });
  });

  // Idle with sttStore.error shows ERROR and undefined amplitude.
  Object.assign(sttStore, {
    error: {kind: 'no-speech', message: 'No speech detected'},
  });
  const screen = render(<VoiceConversationScreen />);
  expect(lastAvatarProps.aiState).toBe('ERROR');
  expect(lastAvatarProps.audioAmplitude).toBeUndefined();

  // Active SPEAKING overrides ERROR and passes ttsStore.audioAmplitude.
  Object.assign(ttsStore, {
    playbackState: {mode: 'playing', messageId: 'voice-1'},
    audioAmplitude: 0.58,
  });
  screen.rerender(
    React.createElement(VoiceConversationScreen, {update: 1} as any),
  );
  expect(lastAvatarProps.aiState).toBe('SPEAKING');
  expect(lastAvatarProps.audioAmplitude).toBe(0.58);

  // Active LISTENING overrides SPEAKING and ERROR and passes sttStore.audioAmplitude.
  fireEvent.press(screen.getByTestId('voice-record'));
  await waitFor(() => expect(sttStore.startListening).toHaveBeenCalled());
  screen.rerender(
    React.createElement(VoiceConversationScreen, {update: 2} as any),
  );
  expect(lastAvatarProps.aiState).toBe('LISTENING');
  expect(lastAvatarProps.audioAmplitude).toBe(0.72);

  stop.mockRestore();
});
