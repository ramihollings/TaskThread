import React from 'react';
import {Alert, AppState} from 'react-native';
import {act, fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {VoiceConversationScreen} from '../VoiceConversationScreen';
import {sttStore} from '../../../store/STTStore';
import {modelStore, ttsStore} from '../../../store';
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

describe('foreground hands-free turns', () => {
  const completion = jest.fn(async () => ({text: 'My answer'}));
  beforeEach(() => {
    jest.useFakeTimers();
    Object.assign(modelStore, {
      activeModelId: modelStore.models[0].id,
      engine: {completion},
    });
    Object.assign(ttsStore, {
      userTTSOverride: true,
      currentVoice: {engine: 'kitten', name: 'Test voice'},
    });
    Object.assign(sttStore, {
      modelState: 'ready',
      transcriptNonce: 0,
      lastTranscript: null,
    });
    jest.spyOn(Alert, 'alert').mockImplementation();
    (sttStore.startListening as jest.Mock).mockImplementation(async () => {
      Object.assign(sttStore, {
        state: 'listening',
        isListening: true,
        isBusy: true,
        audioAmplitude: 0.2,
      });
    });
    (sttStore.stopListening as jest.Mock).mockImplementation(async () => {
      Object.assign(sttStore, {
        state: 'idle',
        isListening: false,
        isBusy: false,
        transcriptNonce: sttStore.transcriptNonce + 1,
        lastTranscript: 'My turn',
      });
    });
    (sttStore.clearTranscript as jest.Mock).mockImplementation(() => {
      sttStore.lastTranscript = null;
    });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
  const start = async () => {
    const screen = render(<VoiceConversationScreen />);
    fireEvent.press(screen.getByTestId('voice-hands-free'));
    expect(sttStore.startListening).not.toHaveBeenCalled();
    await act(async () => {
      (Alert.alert as jest.Mock).mock.calls[0][2][1].onPress();
    });
    expect(sttStore.startListening).toHaveBeenCalledWith(
      expect.anything(),
      undefined,
      {localOnly: true},
    );
    return screen;
  };
  const pause = async () => {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(500);
    });
    sttStore.audioAmplitude = 0;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1500);
    });
  };
  it('requires consent and waits for playback before opening the mic again', async () => {
    let finish!: () => void;
    (ttsStore.play as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          finish = resolve;
        }),
    );
    const screen = await start();
    await pause();
    expect(completion).toHaveBeenCalledTimes(1);
    expect(ttsStore.play).toHaveBeenCalledWith(
      expect.stringMatching(/^voice-/),
      'My answer',
    );
    expect(sttStore.startListening).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish();
    });
    expect(sttStore.startListening).toHaveBeenCalledTimes(2);
    fireEvent.press(screen.getByTestId('voice-stop-hands-free'));
    await pause();
    expect(sttStore.cancelListening).toHaveBeenCalledTimes(1);
    expect(completion).toHaveBeenCalledTimes(1);
  });
  it('does not listen again after losing focus during playback', async () => {
    let finish!: () => void;
    (ttsStore.play as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          finish = resolve;
        }),
    );
    const screen = await start();
    await pause();
    mockFocused = false;
    screen.rerender(
      React.createElement(VoiceConversationScreen, {update: 3} as any),
    );
    await act(async () => {
      finish();
    });
    expect(sttStore.startListening).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('voice-stop-hands-free')).toBeNull();
  });
  it('times out silently without transcribing or sending a turn', async () => {
    const screen = await start();
    sttStore.audioAmplitude = 0;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(12000);
    });
    expect(sttStore.cancelListening).toHaveBeenCalled();
    expect(sttStore.stopListening).not.toHaveBeenCalled();
    expect(completion).not.toHaveBeenCalled();
    expect(screen.queryByTestId('voice-stop-hands-free')).toBeNull();
  });
  it('stops after six turns and preserves the conversation for export', async () => {
    const screen = await start();
    for (let i = 0; i < 6; i++) await pause();
    expect(sttStore.startListening).toHaveBeenCalledTimes(6);
    expect(ttsStore.play).toHaveBeenCalledTimes(6);
    expect(screen.queryByTestId('voice-stop-hands-free')).toBeNull();
    expect(screen.getByText('Export conversation')).toBeTruthy();
  });
  it('cancels the active microphone immediately in the background', async () => {
    const screen = await start();
    const listeners = (
      AppState.addEventListener as jest.Mock
    ).mock.calls.filter(([name]) => name === 'change');
    await act(async () => {
      for (const [, change] of listeners) change('background');
    });
    expect(sttStore.cancelListening).toHaveBeenCalledTimes(1);
    await pause();
    expect(completion).not.toHaveBeenCalled();
    expect(screen.queryByTestId('voice-stop-hands-free')).toBeNull();
  });
  it('requires a downloaded neural voice to opt in', () => {
    Object.assign(ttsStore, {currentVoice: {engine: 'system'}});
    const screen = render(<VoiceConversationScreen />);
    expect(
      screen.getByTestId('voice-hands-free').props.accessibilityState.disabled,
    ).toBe(true);
  });
});
