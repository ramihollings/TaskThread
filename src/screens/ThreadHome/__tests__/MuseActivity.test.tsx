import React from 'react';
import {render, fireEvent, waitFor} from '@testing-library/react-native';
import {ActivityScreen} from '../ActivityScreen';
import {ThreadHomeScreen} from '../ThreadHomeScreen';
import {deepLinkStore} from '../../../store/DeepLinkStore';
import {threadHubStore} from '../../../store/ThreadHubStore';

const mockNavigate = jest.fn();
jest.mock('../../../store/ThreadHubStore', () => ({
  threadHubStore: {
    activePendingActions: [],
    resolvePendingAction: jest.fn(),
    dots: [],
    searchThoughtDots: () => [],
  },
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate}),
}));
jest.mock('../../../components/ThreadAvatar', () => ({
  ThreadAvatar: () => null,
  ThreadCustomizationSheet: () => null,
  useThreadAvatarState: () => ({aiState: 'IDLE'}),
  useThreadAvatarConfig: () => ({config: {}, updateConfig: jest.fn()}),
}));
jest.mock('../useMuseActivity', () => ({
  useMuseActivity: () => ({
    tasks: [{title: 'Review the launch', id: 'launch', dueAt: 1900000000000}],
    meetings: [
      {title: 'Team notes', id: 'meeting', audioPaths: ['recording.wav']},
    ],
  }),
}));
beforeEach(() => jest.clearAllMocks());
afterEach(() => {
  jest.restoreAllMocks();
  deepLinkStore.clearPendingMessage();
});
it('carries a Home thought into the editable chat without replacing a saved draft', () => {
  const view = render(<ThreadHomeScreen />);
  fireEvent.changeText(view.getByTestId('home-draft'), 'Plan my week');
  fireEvent.press(view.getByText('Continue in chat'));
  expect(mockNavigate).toHaveBeenCalledWith('Chat');
  expect(deepLinkStore.pendingMessage?.trim()).toBe('Plan my week');
  expect(deepLinkStore.pendingMessageMode).toBe('prepend');
});
it('shows one next step and allows dismissal without changing the records', () => {
  const view = render(<ThreadHomeScreen />);
  expect(view.getByText('Review the launch')).toBeTruthy();
  expect(view.queryByText('Team notes')).toBeNull();
  fireEvent.press(view.getByTestId('dismiss-suggestion'));
  expect(mockNavigate).not.toHaveBeenCalled();
  fireEvent.press(view.getByText('Team notes'));
  expect(mockNavigate).toHaveBeenCalledWith('Capture', {meetingId: 'meeting'});
});
it('opens the selected activity in its existing editor', async () => {
  const view = render(<ActivityScreen />);
  fireEvent.press(view.getByText('Review the launch'));
  expect(mockNavigate).toHaveBeenCalledWith('Projects', {taskId: 'launch'});
  fireEvent.press(view.getByTestId('activity-chat-session-1'));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('Chat'));
});
it('keeps approvals explicit and binds the decision to the reviewed arguments', async () => {
  const resolve = jest
    .mocked(threadHubStore.resolvePendingAction)
    .mockRejectedValue(new Error('expired'));
  threadHubStore.activePendingActions.push({
    id: 'a',
    threadId: 'chat',
    args: {},
    createdAt: 0,
    expiresAt: 10,
    isDeviceTool: false,
    tool: 'Calendar',
    argsHash: 'hash',
    summary: 'Create reminder',
    status: 'pending',
  });
  try {
    const view = render(<ActivityScreen />);
    expect(view.getByText('Create reminder')).toBeTruthy();
    expect(resolve).not.toHaveBeenCalled();
    fireEvent.press(view.getByText('Decline'));
    expect(resolve).toHaveBeenCalledWith('a', 'declined', 'hash');
    await waitFor(() =>
      expect(view.getByText(/Could not resolve/)).toBeTruthy(),
    );
    view.unmount();
  } finally {
    threadHubStore.activePendingActions.pop();
  }
});
