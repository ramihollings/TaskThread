import React from 'react';
import {act, fireEvent, render} from '@testing-library/react-native';
import {runInAction} from 'mobx';

const mockRefreshFirebaseBridge = jest.fn();

jest.mock('../../../store/ThreadHubStore', () => {
  const actual = jest.requireActual('../../../store/ThreadHubStore');
  return {
    ...actual,
    threadHubStore: new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === 'refreshFirebaseBridge') {
            return mockRefreshFirebaseBridge;
          }
          const value = actual.threadHubStore[prop];
          return typeof value === 'function'
            ? value.bind(actual.threadHubStore)
            : value;
        },
      },
    ),
  };
});

import {LibraryHomeScreen} from '../LibraryHomeScreen';
import {privacyStore} from '../../../store/PrivacyStore';
import {threadHubStore} from '../../../store/ThreadHubStore';
import {applyContentPolicy} from '../../../services/privacy/contentPolicy';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate}),
}));

const setPrivacy = (hydrated: boolean, localOnly: boolean) => {
  runInAction(() => {
    privacyStore.hydrated = hydrated;
    privacyStore.localOnly = localOnly;
  });
  applyContentPolicy({hydrated, localOnly});
};

describe('LibraryHomeScreen local-only cloud gating', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockRefreshFirebaseBridge.mockReset();
    mockRefreshFirebaseBridge.mockResolvedValue(threadHubStore.bridgeStatus);
  });

  afterEach(() => {
    setPrivacy(true, false);
  });

  it('skips refreshFirebaseBridge on mount and hides Hub, Account, and Gemini Pulse when local-only', () => {
    setPrivacy(true, true);
    const view = render(<LibraryHomeScreen />);

    expect(mockRefreshFirebaseBridge).not.toHaveBeenCalled();
    expect(view.queryByText('Hub')).toBeNull();
    expect(view.queryByText('Account')).toBeNull();
    expect(view.queryByText('Get a daily brief')).toBeNull();
    expect(view.queryByText('Google Sign-In')).toBeNull();
    expect(view.queryByText('Sync Config')).toBeNull();

    // Local Dream Memory consolidation and one-line Settings link remain visible
    expect(view.getByText('Update saved memories')).toBeTruthy();
    expect(
      view.getByText(
        'Stay on this device is on · Cloud Hub and sharing are paused',
      ),
    ).toBeTruthy();
    fireEvent.press(view.getByTestId('library-notice-settings'));
    expect(mockNavigate).toHaveBeenCalledWith('Settings', {section: 'privacy'});
  });

  it('reactively reveals Hub, Account, and Get a daily brief when Stay on this device is disabled', () => {
    setPrivacy(true, true);
    const view = render(<LibraryHomeScreen />);
    expect(view.queryByText('Hub')).toBeNull();

    act(() => {
      setPrivacy(true, false);
    });

    expect(view.getByText('Hub')).toBeTruthy();
    expect(view.getByText('Account')).toBeTruthy();
    fireEvent.press(view.getByText('Assistant'));
    expect(view.getByText('Get a daily brief')).toBeTruthy();
  });

  it('calls refreshFirebaseBridge on mount when content networking is allowed', () => {
    setPrivacy(true, false);
    render(<LibraryHomeScreen />);
    expect(mockRefreshFirebaseBridge).toHaveBeenCalledTimes(1);
  });
  it('reports a missing Firebase project without claiming a sync', async () => {
    setPrivacy(true, true);
    const view = render(<LibraryHomeScreen />);
    act(() => setPrivacy(true, false));
    expect(mockRefreshFirebaseBridge).toHaveBeenCalledTimes(1);
    fireEvent.press(view.getByText('Account'));
    expect(view.getByText(/Firebase is not configured/)).toBeTruthy();
    expect(view.queryByText('Google Sign-In')).toBeNull();
    expect(view.queryByText('Use a phone number')).toBeNull();
    expect(view.queryByText('Continue with email')).toBeNull();
    await act(async () => {
      fireEvent.press(view.getByText('Check configuration'));
    });
    expect(view.queryByText(/Synced Firebase/)).toBeNull();
    expect(mockRefreshFirebaseBridge).toHaveBeenCalledTimes(2);
  });
});
