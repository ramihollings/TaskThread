import * as feedStore from '../../../services/interests/store';
import {
  applyContentPolicy,
  isContentNetworkAllowed,
} from '../../../services/privacy/contentPolicy';
import {AppState} from 'react-native';
import {interests} from '../../../services/interests/store';
import React from 'react';
import {act, render, fireEvent, waitFor} from '@testing-library/react-native';
import {ActivityScreen} from '../ActivityScreen';
import {ThreadHomeScreen} from '../ThreadHomeScreen';
import {deepLinkStore} from '../../../store/DeepLinkStore';
import {threadHubStore} from '../../../store/ThreadHubStore';

const initialState = AppState.currentState;
beforeEach(() => {
  AppState.currentState = 'active';
});
afterEach(() => {
  AppState.currentState = initialState;
});
const mockNavigate = jest.fn();
jest.mock('../../../store/ThreadHubStore', () => ({
  threadHubStore: {
    activePendingActions: [],
    resolvePendingAction: jest.fn(),
    dots: [],
    searchThoughtDots: jest.fn(() => []),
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
jest.mock('../useThreadActivity', () => ({
  useThreadActivity: () => ({
    tasks: [
      {
        title: 'Review the launch',
        id: 'launch',
        dueAt: new Date().setHours(23, 59, 59, 999),
      },
    ],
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
  fireEvent.press(view.getByText('Chat'));
  expect(mockNavigate).toHaveBeenCalledWith('Chat');
  expect(deepLinkStore.pendingMessage?.trim()).toBe('Plan my week');
  expect(deepLinkStore.pendingMessageMode).toBe('prepend');
});
it('offers a reminder draft for review without sending or discarding the chat text', () => {
  const view = render(<ThreadHomeScreen />);
  const text = 'Call Sam tomorrow at 3 pm';
  expect(view.queryByTestId('review-reminder')).toBeNull();
  fireEvent.changeText(view.getByTestId('home-draft'), text);
  fireEvent.press(view.getByTestId('review-reminder'));
  expect(mockNavigate).toHaveBeenCalledWith('Projects', {
    createTask: true,
    taskTitle: text,
  });
  expect(view.getByTestId('home-draft').props.value).toBe(text);
  expect(deepLinkStore.pendingMessage).toBeFalsy();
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
  fireEvent.press(view.getByText('Today'));
  fireEvent.press(view.getByText('Review the launch'));
  expect(mockNavigate).toHaveBeenCalledWith('Projects', {taskId: 'launch'});
  expect(view.queryByTestId('activity-chat-session-1')).toBeNull();
  view.unmount();
  const home = render(<ThreadHomeScreen />);
  fireEvent.press(home.getByTestId('home-conversation-session-1'));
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
    expiresAt: Date.now() + 60000,
    isDeviceTool: false,
    tool: 'Calendar',
    argsHash: 'hash',
    summary: 'Create reminder',
    status: 'pending',
  });
  try {
    const home = render(<ThreadHomeScreen />);
    expect(home.queryByText('Create reminder')).toBeNull();
    home.unmount();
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
it('lets users find older thoughts and read the entire saved text', () => {
  const dots = Array.from({length: 14}, (_, i) => ({
    id: String(i),
    text: 'Pinned idea ' + i,
    tags: ['ideas'],
    linkedDotIds: [],
    canvasPosition: {x: 0, y: 0, cluster: 'ideas'},
    mentions: [],
    createdAt: i,
    intent: 'idea' as const,
  }));
  const saved = threadHubStore.dots;
  const search = jest.mocked(threadHubStore.searchThoughtDots);
  threadHubStore.dots = dots;
  search.mockImplementation((q = '') =>
    threadHubStore.dots.filter(dot => dot.text.includes(q)),
  );
  try {
    const view = render(<ThreadHomeScreen />);
    expect(view.queryByTestId('home-connected-dots')).toBeNull();
    fireEvent.press(view.getByTestId('home-more'));
    fireEvent.press(view.getByTestId('home-connected-dots'));
    expect(view.queryByText('Pinned idea 13')).toBeNull();
    fireEvent.press(view.getByTestId('dots-more'));
    fireEvent.press(view.getByTestId('dots-more'));
    expect(
      view.getByText('Pinned idea 13').props.numberOfLines,
    ).toBeUndefined();
    fireEvent.changeText(view.getByTestId('dot-search'), 'idea 13');
    expect(view.getByText('Pinned idea 13')).toBeTruthy();
    expect(view.queryByText('Pinned idea 0')).toBeNull();
    view.unmount();
  } finally {
    threadHubStore.dots = saved;
    search.mockReset().mockReturnValue([]);
  }
});

it('removes a request at expiry without approving or declining it', () => {
  jest.useFakeTimers();
  threadHubStore.activePendingActions.push({
    id: 'expires',
    threadId: 'chat',
    tool: 'Reminder',
    summary: 'Review reminder',
    argsHash: 'test',
    args: {},
    createdAt: Date.now(),
    expiresAt: Date.now() + 1000,
    isDeviceTool: false,
    status: 'pending',
  });
  try {
    const view = render(<ActivityScreen />);
    expect(view.getByText('Review reminder')).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(1100);
    });
    expect(view.queryByText('Review reminder')).toBeNull();
    expect(threadHubStore.resolvePendingAction).not.toHaveBeenCalled();
    view.unmount();
  } finally {
    threadHubStore.activePendingActions.pop();
    jest.useRealTimers();
  }
});
it('keeps the daily briefing in Ideas and the task editor in Today', async () => {
  const screen = render(<ActivityScreen />);
  expect(screen.queryByText('Feed')).toBeNull();
  expect(await screen.findByTestId('reading-inbox')).toBeTruthy();
  fireEvent.press(screen.getByText('Ideas'));
  expect(screen.getByText('Brief me on today')).toBeTruthy();
  expect(screen.queryByText('Review the launch')).toBeNull();
  expect(screen.queryByText('Team notes')).toBeNull();
  fireEvent.press(screen.getByText('Today'));
  fireEvent.press(screen.getByText('Review the launch'));
  expect(mockNavigate).toHaveBeenCalledWith(expect.any(String), {
    taskId: 'launch',
  });
});
it('surfaces a dormant launch note only inside Ideas and respects a pause', async () => {
  await interests.load();
  const note = {
    id: 'launch-list',
    text: 'Launch checklist',
    updated: Date.now() - 9 * 86400000,
  };
  await interests.update({notes: [note]});
  const screen = render(<ActivityScreen />);
  expect(screen.queryByText(note.text)).toBeNull();
  fireEvent.press(screen.getByText('Ideas'));
  fireEvent.press(await screen.findByText(note.text));
  expect(mockNavigate).toHaveBeenCalledWith('Workspace', {reviewId: note.id});
  await act(async () => {
    fireEvent.press(screen.getByText('Hide for two weeks'));
  });
  expect(screen.queryAllByText(note.text).length).toBe(0);
  fireEvent.press(screen.getByText('Today'));
  fireEvent.press(screen.getByText('Ideas'));
  expect(screen.queryByText(note.text)).toBeNull();
});

it('only loads previews by consent and cancels them on exit and offline mode', async () => {
  const oldPolicy = isContentNetworkAllowed();
  await interests.load();
  const previous = interests.data;
  const source = {name: 'Space', url: 'https://example.org/feed'};
  const stories = Array.from({length: 4}, (_, i) => ({
    source,
    title: 'Launch ' + i,
    date: Date.now() - i,
    summary: '',
    url: 'https://example.org/' + i,
    image: 'https://example.org/' + i + '.jpg',
  }));
  const read = jest
    .spyOn(feedStore, 'readPublic')
    .mockImplementation(() => new Promise<string>(() => {}));
  const allow = (value: boolean) =>
    act(() => applyContentPolicy({hydrated: true, localOnly: !value}));
  try {
    allow(true);
    await interests.update({
      stories,
      sources: [source],
      saved: [],
      notes: [],
      updated: Date.now(),
      autoImages: false,
    });
    const view = render(<ActivityScreen />);
    expect(await view.findAllByText('Show image')).toHaveLength(4);
    expect(read).not.toHaveBeenCalled();
    fireEvent.press(view.getByLabelText('Inbox settings'));
    fireEvent.press(view.getByLabelText('Load story images'));
    expect(interests.snapshot()).not.toHaveProperty('autoImages');
    await waitFor(() => expect(read).toHaveBeenCalledTimes(3));
    fireEvent.press(view.getByTestId('sheet-close-button'));
    expect(view.getAllByText('Show image')).toHaveLength(1);
    fireEvent.press(view.getByText('Ideas'));
    expect(
      read.mock.calls.slice(0, 3).every(([, , signal]) => signal?.aborted),
    ).toBe(true);
    expect(read).toHaveBeenCalledTimes(5);
    allow(false);
    expect(read.mock.calls.every(([, , signal]) => signal?.aborted)).toBe(true);
    fireEvent.press(view.getByText('Reading'));
    expect(view.queryByText('Show image')).toBeNull();
    expect(read).toHaveBeenCalledTimes(5);
    view.unmount();
  } finally {
    allow(oldPolicy);
    await interests.update({autoImages: undefined, ...previous});
  }
});
