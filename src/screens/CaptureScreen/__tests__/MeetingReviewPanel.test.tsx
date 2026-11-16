import React from 'react';
import {AppState} from 'react-native';
import {act, fireEvent, render} from '../../../../jest/test-utils';
import {MeetingReviewPanel} from '../components/MeetingReviewPanel';
import {ttsStore} from '../../../store';
import type {MeetingStore} from '../../../store/MeetingStore';
let mockFocused = true;
const mockPlay = jest.fn(async () => {});
const mockStop = jest.fn(async () => {});
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => mockFocused,
}));
jest.mock('../../../services/meetings/playback', () => ({
  MeetingPlayback: jest.fn().mockImplementation(() => ({
    play: mockPlay,
    stop: mockStop,
    positionMs: 0,
    playing: false,
    error: null,
  })),
}));
it('does not start delayed audio playback after Capture loses drawer focus', async () => {
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    value: 'active',
  });
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({remove: jest.fn()});
  let finish!: () => void;
  const stop = jest.spyOn(ttsStore, 'stop').mockImplementationOnce(
    () =>
      new Promise<void>(r => {
        finish = r;
      }),
  );
  const store = {
    selectedId: 'one',
    selected: {
      id: 'one',
      title: 'Meeting',
      durationMs: 10000,
      audioPaths: ['/one.wav'],
    },
    isBusy: false,
    review: {segments: [], bookmarks: [], edited: false},
  } as unknown as MeetingStore;
  const screen = render(<MeetingReviewPanel store={store} />);
  fireEvent.press(screen.getByText('Play audio'));
  mockFocused = false;
  screen.rerender(
    React.createElement(MeetingReviewPanel, {store, focusUpdate: 1} as any),
  );
  await act(async () => {
    finish();
  });
  expect(mockPlay).not.toHaveBeenCalled();
  expect(mockStop).toHaveBeenCalled();
  stop.mockRestore();
});
