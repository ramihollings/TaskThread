import React from 'react';
import {fireEvent, render} from '../../../../jest/test-utils';
import {ChatHeaderTitle} from '../ChatHeaderTitle';
import {chatSessionStore, modelStore, palStore} from '../../../store';
import {runInAction} from 'mobx';
import {basicModel, downloadedModel} from '../../../../jest/fixtures/models';
import {createPal} from '../../../../jest/fixtures/pals';
import {threadAvatarPreferences} from '../../ThreadAvatar';

describe('ChatHeaderTitle', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders "Chat" when no active session exists', () => {
    runInAction(() => {
      chatSessionStore.resetActiveSession();
      chatSessionStore.sessions = [];
    });
    const {getByText} = render(<ChatHeaderTitle />);
    expect(getByText('Chat')).toBeTruthy();
  });

  it('renders session title when active session exists', () => {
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

    const {getByText} = render(<ChatHeaderTitle />);
    expect(getByText('Test Session')).toBeTruthy();
  });

  it('renders model name when active model exists', () => {
    runInAction(() => {
      modelStore.models = [basicModel];
      modelStore.setActiveModel(basicModel.id);
    });

    const {getByText} = render(<ChatHeaderTitle />);
    expect(getByText('basic model')).toBeTruthy();
  });

  it('updates when active model changes', () => {
    // Initial model
    runInAction(() => {
      modelStore.models = [basicModel];
      modelStore.setActiveModel(basicModel.id);
    });

    const {getByText, rerender} = render(<ChatHeaderTitle />);
    expect(getByText('basic model')).toBeTruthy();

    // Change model
    runInAction(() => {
      modelStore.models = [downloadedModel];
      modelStore.setActiveModel(downloadedModel.id);
    });

    rerender(<ChatHeaderTitle />);
    expect(getByText('downloaded model')).toBeTruthy();
  });

  it('customizes and resets the active Pal avatar without overwriting global preferences', () => {
    const pal = createPal({
      id: 'pal-lookie',
      name: 'Lookie',
      avatarConfig: {baseColor: '#4378F3', eyeStyle: 'SOUL_IRIS'},
    });
    const mockSession = {
      id: 'session-pal',
      title: 'Lookie Chat',
      date: new Date().toISOString(),
      activePalId: pal.id,
      messages: [],
    };
    const initialGlobal = threadAvatarPreferences.getSnapshot().config;

    runInAction(() => {
      palStore.pals = [pal];
      Object.assign(chatSessionStore, {
        activeSessionId: mockSession.id,
        sessions: [mockSession],
      });
    });

    const {getAllByTestId, getByTestId} = render(<ChatHeaderTitle />);
    fireEvent.press(getAllByTestId('thread-avatar')[0]);
    fireEvent.press(getByTestId('thread-style-ribbon'));

    expect(palStore.updatePal).toHaveBeenCalledWith(
      pal.id,
      expect.objectContaining({
        avatarConfig: expect.objectContaining({
          dimension: 'ORIGAMI_RIBBON',
          material: 'BRUSHED',
        }),
      }),
    );
    expect(threadAvatarPreferences.getSnapshot().config).toEqual(initialGlobal);

    fireEvent.press(getByTestId('thread-reset-button'));
    expect(palStore.updatePal).toHaveBeenCalledWith(pal.id, {
      avatarConfig: undefined,
    });
    expect(threadAvatarPreferences.getSnapshot().config).toEqual(initialGlobal);
  });
});
