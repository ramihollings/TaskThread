import React from 'react';
import {observable, runInAction} from 'mobx';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {ThreadHomeScreen} from '../ThreadHomeScreen';
import {chatSessionStore} from '../../../store';

const mockNavigate = jest.fn();
const mockOpenDrawer = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate, openDrawer: mockOpenDrawer}),
}));
jest.mock('../../../components/ThreadAvatar', () => {
  const {View} = require('react-native');
  return {
    ThreadAvatar: View,
    ThreadCustomizationSheet: () => null,
    useThreadAvatarState: () => ({aiState: 'IDLE'}),
    useThreadAvatarConfig: () => ({config: {}, updateConfig: jest.fn()}),
  };
});

describe('personal Thread home', () => {
  beforeEach(() => jest.clearAllMocks());
  it('starts a fresh conversation without deleting the existing conversation', () => {
    const view = render(<ThreadHomeScreen />);
    fireEvent.press(view.getByTestId('home-new-chat'));
    expect(chatSessionStore.resetActiveSession).toHaveBeenCalledTimes(1);
    expect(chatSessionStore.deleteSession).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('Chat');
  });

  it('waits for the selected conversation to load before opening chat', async () => {
    let finishLoading: () => void = () => {};
    (chatSessionStore.setActiveSession as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          finishLoading = resolve;
        }),
    );
    const view = render(<ThreadHomeScreen />);
    fireEvent.press(view.getByTestId('home-conversation-session-1'));
    expect(chatSessionStore.setActiveSession).toHaveBeenCalledWith('session-1');
    expect(mockNavigate).not.toHaveBeenCalled();
    await act(async () => finishLoading());
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('Chat'));
  });

  it('keeps the home open and shows the actual error if a conversation cannot load', async () => {
    (chatSessionStore.setActiveSession as jest.Mock).mockRejectedValueOnce(
      new Error('Conversation storage is unavailable'),
    );
    const view = render(<ThreadHomeScreen />);
    fireEvent.press(view.getByTestId('home-conversation-session-1'));
    await waitFor(() =>
      expect(view.getByRole('alert')).toHaveTextContent(
        'Conversation storage is unavailable',
      ),
    );
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('keeps the composer microphone and history without duplicating the Projects tab', () => {
    const view = render(<ThreadHomeScreen />);
    expect(view.getByTestId('home-new-chat')).toBeTruthy();
    fireEvent.press(view.getByTestId('home-capture'));
    expect(mockNavigate).toHaveBeenCalledWith('Capture');
    expect(view.queryByTestId('home-workspace')).toBeNull();
    fireEvent.press(view.getByTestId('home-history'));
    expect(mockOpenDrawer).toHaveBeenCalled();
  });

  it('opens Connected Dots in a bottom sheet from the compact launch bar', () => {
    const view = render(<ThreadHomeScreen />);
    expect(view.queryByTestId('home-dot-input')).toBeNull();
    expect(view.queryByTestId('home-connected-dots')).toBeNull();
    fireEvent.press(view.getByTestId('home-more'));
    fireEvent.press(view.getByTestId('home-connected-dots'));
    expect(view.getByTestId('home-dot-input')).toBeTruthy();
    expect(view.getByTestId('home-dot-capture')).toBeTruthy();
  });
});

describe('preparing a conversation', () => {
  const preparing = observable.box(false);
  let original: PropertyDescriptor | undefined;
  beforeEach(() => {
    jest.clearAllMocks();
    original = Object.getOwnPropertyDescriptor(chatSessionStore, 'isPreparing');
    Object.defineProperty(chatSessionStore, 'isPreparing', {
      configurable: true,
      get: () => preparing.get(),
    });
  });
  afterEach(() => {
    act(() => runInAction(() => preparing.set(false)));
    if (original) {
      Object.defineProperty(chatSessionStore, 'isPreparing', original);
    } else {
      delete (chatSessionStore as any).isPreparing;
    }
    (chatSessionStore as any).isGenerating = false;
  });

  it('reacts to preparation immediately, blocks reset/resume, then allows browsing during generation', () => {
    const view = render(<ThreadHomeScreen />);
    expect(view.getByTestId('home-new-chat')).toBeEnabled();
    act(() => runInAction(() => preparing.set(true)));
    expect(view.getByTestId('home-new-chat')).toBeDisabled();
    expect(view.getByTestId('home-conversation-session-1')).toBeDisabled();
    expect(view.getByTestId('home-chat-preparing')).toHaveTextContent(
      /preparing/i,
    );
    fireEvent.press(view.getByTestId('home-new-chat'));
    fireEvent.press(view.getByTestId('home-conversation-session-1'));
    expect(chatSessionStore.resetActiveSession).not.toHaveBeenCalled();
    expect(chatSessionStore.setActiveSession).not.toHaveBeenCalled();
    act(() =>
      runInAction(() => {
        preparing.set(false);
        (chatSessionStore as any).isGenerating = true;
      }),
    );
    expect(view.getByTestId('home-new-chat')).toBeEnabled();
    expect(view.getByTestId('home-conversation-session-1')).toBeEnabled();
    fireEvent.press(view.getByTestId('home-new-chat'));
    expect(chatSessionStore.resetActiveSession).toHaveBeenCalledTimes(1);
  });
});

it('offers the sample on a quiet Home and returns without starting a conversation', () => {
  const page = render(<ThreadHomeScreen />);
  expect(page.queryByText('Try a sample review')).toBeNull();
  fireEvent.press(page.getByTestId('home-more'));
  fireEvent.press(page.getByText('Try a sample review'));
  expect(page.getByText('Did the designer get it right?')).toBeTruthy();
  fireEvent.press(page.getByLabelText('Close editor'));
  expect(page.queryByText('Did the designer get it right?')).toBeNull();
  expect(page.getByTestId('home-sample')).toBeTruthy();
});

it('starts an empty recap on Home and carries dated terms into a private review without opening Chat', () => {
  const page = render(<ThreadHomeScreen />);
  fireEvent.press(page.getByTestId('home-more'));
  fireEvent.press(page.getByText('Start recap'));
  expect(page.getByLabelText('Terms').props.value).toBe('');
  fireEvent.press(page.getByLabelText('Close editor'));
  const terms = 'Deliver tomorrow at 3 pm\nKeep the original sign';
  fireEvent.changeText(page.getByTestId('home-draft'), terms);
  fireEvent.press(page.getByText('Start recap'));
  expect(page.getByLabelText('Terms').props.value).toBe(terms);
  fireEvent.press(page.getByText('Check privately'));
  expect(page.getByText('Keep the original sign')).toBeTruthy();
  fireEvent.press(page.getByLabelText('Close editor'));
  expect(page.getByTestId('home-draft').props.value).toBe(terms);
  fireEvent.press(page.getByText('My agreements'));
  expect(page.getByText('Open device drafts')).toBeTruthy();
});
