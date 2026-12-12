import React from 'react';
import {Alert, AppState} from 'react-native';
import {fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {CaptureScreen} from '../CaptureScreen';
import type {MeetingStore} from '../../../store/MeetingStore';

const mockNavigate = jest.fn();
let mockFocused = true;
beforeEach(() => {
  mockFocused = true;
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({remove: jest.fn()});
});
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate}),
  useIsFocused: () => mockFocused,
}));
jest.mock('../../../components/ThreadAvatar', () => ({
  ThreadAvatar: () => null,
}));

function fixture(overrides: Record<string, unknown> = {}) {
  return {
    meetings: [],
    selected: undefined,
    state: 'idle',
    isBusy: false,
    summaryTarget: undefined,
    transcriptDraft: '',
    summaryDraft: '',
    review: {segments: [], bookmarks: [], edited: false},
    dirty: false,
    progress: 0,
    error: null,
    notice: null,
    load: jest.fn(async () => {}),
    startRecording: jest.fn(async () => {}),
    stopRecording: jest.fn(async () => {}),
    cancel: jest.fn(async () => {}),
    select: jest.fn(async () => {}),
    importAudio: jest.fn(async () => {}),
    retryTranscription: jest.fn(async () => {}),
    updateTranscript: jest.fn(),
    updateSummary: jest.fn(),
    saveTranscript: jest.fn(async () => {}),
    generateSummary: jest.fn(async () => {}),
    saveToMemory: jest.fn(async () => {}),
    openInChat: jest.fn(async () => true),
    deleteMeeting: jest.fn(async () => {}),
    ...overrides,
  } as unknown as MeetingStore;
}

it('exposes distinct recording, import and editable dictation entry points', () => {
  const store = fixture();
  const screen = render(<CaptureScreen store={store} />);
  fireEvent.press(screen.getByTestId('capture-record'));
  expect(store.startRecording).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId('capture-import')).toBeTruthy();
  fireEvent.press(screen.getByTestId('capture-dictation'));
  expect(mockNavigate).toHaveBeenCalledWith('Chat');
});

it('opens the speech engine sheet from the header status pill', () => {
  const store = fixture();
  const screen = render(<CaptureScreen store={store} />);
  expect(screen.queryByText('Change speech pack or language')).toBeNull();
  fireEvent.press(screen.getByTestId('capture-speech-engine'));
  expect(screen.getByText('Change speech pack or language')).toBeTruthy();
});

it('discloses the selected cloud destination before requesting a text summary', () => {
  const selected = {
    id: 'one',
    title: 'Review',
    durationMs: 1000,
    audioPaths: [],
  };
  const store = fixture({
    selected,
    transcriptDraft: 'Meeting text',
    summaryTarget: {
      key: 'pinned-endpoint',
      isRemote: true,
      label: 'My provider (https://provider.example)',
    },
  });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation();
  const screen = render(<CaptureScreen store={store} />);
  fireEvent.press(screen.getByTestId('capture-summarize'));
  expect(store.generateSummary).not.toHaveBeenCalled();
  expect(alert.mock.calls[0][1]).toContain('https://provider.example');
  alert.mock.calls[0][2]![1].onPress!();
  expect(store.generateSummary).toHaveBeenCalledWith({
    cloudConsentKey: 'pinned-endpoint',
  });
  alert.mockRestore();
});

it('finalizes recording when the app leaves the foreground', async () => {
  let onChange: (state: any) => void = () => {};
  const subscription = jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_event, callback) => {
      onChange = callback;
      return {remove: jest.fn()};
    });
  const store = fixture({
    state: 'recording',
    isBusy: true,
    recordingStartedAt: Date.now(),
  });
  const screen = render(<CaptureScreen store={store} />);
  onChange('background');
  await waitFor(() =>
    expect(store.stopRecording).toHaveBeenCalledWith(
      false,
      expect.stringContaining('foreground'),
    ),
  );
  screen.unmount();
  subscription.mockRestore();
});

it('cancels pending microphone startup when Capture unmounts', () => {
  const subscription = jest
    .spyOn(AppState, 'addEventListener')
    .mockReturnValue({remove: jest.fn()});
  const store = fixture({state: 'requesting-permission', isBusy: true});
  const screen = render(<CaptureScreen store={store} />);
  screen.unmount();
  expect(store.cancel).toHaveBeenCalledTimes(1);
  subscription.mockRestore();
});

it('retains recording when drawer navigation blurs Capture without unmounting', () => {
  const store = fixture({
    state: 'recording',
    isBusy: true,
    recordingStartedAt: Date.now(),
  });
  const screen = render(<CaptureScreen store={store} />);
  mockFocused = false;
  screen.rerender(<CaptureScreen store={store} route={{params: {}}} />);
  expect(store.stopRecording).toHaveBeenCalledWith(
    false,
    expect.stringContaining('left Capture'),
  );
});

it('opens an Activity capture once recovery finishes without overriding subsequent choices', () => {
  const store = fixture({loaded: true, isBusy: true, state: 'importing'});
  const route = {params: {meetingId: 'capture-id'}};
  const view = render(<CaptureScreen store={store} route={route} />);
  expect(store.select).not.toHaveBeenCalled();
  const ready = fixture({loaded: true, select: store.select});
  view.rerender(<CaptureScreen store={ready} route={route} />);
  expect(store.select).toHaveBeenCalledWith('capture-id');
  view.rerender(<CaptureScreen store={store} route={route} />);
  view.rerender(<CaptureScreen store={ready} route={route} />);
  expect(store.select).toHaveBeenCalledTimes(1);
});
