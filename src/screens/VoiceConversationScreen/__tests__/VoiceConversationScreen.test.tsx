import React from 'react';
import {AppState} from 'react-native';
import {act, fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {VoiceConversationScreen} from '../VoiceConversationScreen';
import {sttStore} from '../../../store/STTStore';
import {chatSessionStore, palStore, ttsStore} from '../../../store';
import {createPal} from '../../../../jest/fixtures/pals';
let mockFocused = true;
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: jest.fn()}),
  useIsFocused: () => mockFocused,
}));
const mockThreadAvatar = jest.fn((_props?: any) => null);
jest.mock('../../../components/ThreadAvatar', () => {
  const actual = jest.requireActual('../../../components/ThreadAvatar');
  return {
    ...actual,
    ThreadAvatar: (props: any) => mockThreadAvatar(props),
  };
});
jest.mock('../../CaptureScreen/components/SpeechPackPicker', () => ({
  SpeechPackPicker: () => null,
}));
jest.mock('../../../store/STTStore', () => ({
  sttStore: {
    isBusy: false,
    isListening: false,
    state: 'idle',
    error: null,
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
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    value: 'active',
  });
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({remove: jest.fn()});
  Object.assign(sttStore, {isBusy: false, isListening: false});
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

it('renders the active Pal avatarConfig on the voice hero ThreadAvatar', () => {
  const pal = createPal({
    id: 'voice-pal-1',
    name: 'Lookie',
    avatarConfig: {baseColor: '#4378F3', eyeStyle: 'SOUL_IRIS'},
  });
  palStore.pals = [pal];
  Object.defineProperty(chatSessionStore, 'activePalId', {
    configurable: true,
    get: () => pal.id,
  });

  render(<VoiceConversationScreen />);
  const lastProps =
    mockThreadAvatar.mock.calls[mockThreadAvatar.mock.calls.length - 1]?.[0];
  expect(lastProps?.config).toEqual(
    expect.objectContaining({
      baseColor: '#4378F3',
      eyeStyle: 'SOUL_IRIS',
    }),
  );
});
