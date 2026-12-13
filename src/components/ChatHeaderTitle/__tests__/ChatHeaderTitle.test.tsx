import React from 'react';
import {render} from '../../../../jest/test-utils';
import {ChatHeaderTitle} from '../ChatHeaderTitle';
import {chatSessionStore, modelStore, palStore} from '../../../store';
import {runInAction} from 'mobx';
import {basicModel, downloadedModel} from '../../../../jest/fixtures/models';

jest.mock('../../ThreadAvatar', () => {
  const {View} = require('react-native');
  return {
    ThreadAvatar: (props: any) => (
      <View testID="chat-header-thread-avatar" {...props} />
    ),
    ThreadCustomizationSheet: () => null,
    useThreadAvatarState: () => ({aiState: 'IDLE'}),
    useThreadAvatarConfig: () => ({config: {}, updateConfig: jest.fn()}),
  };
});

describe('ChatHeaderTitle', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    runInAction(() => {
      chatSessionStore.resetActiveSession();
      chatSessionStore.sessions = [];
      palStore.pals = [];
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders "Task Thread" as a heading when no active session exists', () => {
    runInAction(() => {
      chatSessionStore.resetActiveSession();
      chatSessionStore.sessions = [];
    });
    const {getByRole, getByText} = render(<ChatHeaderTitle />);
    expect(getByText('Task Thread').props.accessibilityRole).toBe('header');
    expect(getByRole('header', {name: 'Task Thread'})).toBeTruthy();
  });

  it('renders session title as a heading when active session exists', () => {
    const mockSession = {
      id: '123',
      title: 'Test Session',
      date: new Date().toISOString(),
      messages: [],
    };
    runInAction(() => {
      Object.assign(chatSessionStore, {
        activeSessionId: mockSession.id,
        sessions: [mockSession],
      });
    });

    const {getByRole, getByText} = render(<ChatHeaderTitle />);
    expect(getByText('Test Session').props.accessibilityRole).toBe('header');
    expect(getByRole('header', {name: 'Test Session'})).toBeTruthy();
  });

  it('shows processing location instead of the model identifier', () => {
    runInAction(() => {
      modelStore.models = [basicModel];
      modelStore.setActiveModel(basicModel.id);
    });

    const {getByText} = render(<ChatHeaderTitle />);
    expect(getByText('On device')).toBeTruthy();
  });

  it('updates when active model changes', () => {
    // Initial model
    runInAction(() => {
      modelStore.models = [basicModel];
      modelStore.setActiveModel(basicModel.id);
    });

    const {getByText, rerender} = render(<ChatHeaderTitle />);
    expect(getByText('On device')).toBeTruthy();

    // Change model
    runInAction(() => {
      modelStore.models = [downloadedModel];
      modelStore.setActiveModel(downloadedModel.id);
    });

    rerender(<ChatHeaderTitle />);
    expect(getByText('On device')).toBeTruthy();
  });

  it('hides the header ThreadAvatar when the chat has no messages so only ChatEmptyPlaceholder mounts one', () => {
    runInAction(() => {
      chatSessionStore.resetActiveSession();
      chatSessionStore.sessions = [];
    });
    const {queryByTestId} = render(<ChatHeaderTitle />);
    expect(queryByTestId('chat-header-thread-avatar')).toBeNull();
  });

  it('mounts the header ThreadAvatar when the chat has messages', () => {
    jest
      .spyOn(chatSessionStore, 'currentSessionMessages', 'get')
      .mockReturnValue([
        {
          id: 'msg-1',
          type: 'text',
          text: 'Hello',
          author: {id: 'user'},
          createdAt: Date.now(),
        } as any,
      ]);
    const {getByTestId} = render(<ChatHeaderTitle />);
    expect(getByTestId('chat-header-thread-avatar')).toBeTruthy();
  });
});
