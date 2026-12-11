// The repo's AsyncStorage Jest mock wrapper circularly imports itself
// (unanchored moduleNameMapper regex), so its default export is
// undefined in Jest. Inline in-memory mock for these tests only
// (same approach as src/components/ThreadAvatar/__tests__/threadKnot.test.ts).
jest.mock('@react-native-async-storage/async-storage', () => {
  const store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => store[key] ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store[key] = value;
      }),
      removeItem: jest.fn(async (key: string) => {
        delete store[key];
      }),
    },
  };
});

import React from 'react';
import {Alert} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  act,
  fireEvent,
  render as baseRender,
  waitFor,
} from '../../../../jest/test-utils';

import {SpacesScreen} from '../SpacesScreen';
import {spaceStore} from '../../../services/spaces/store';
import {patternStore} from '../../../store/PatternStore';
import {privacyStore} from '../../../store/PrivacyStore';
import {runInAction} from 'mobx';

const render = (ui: React.ReactElement) =>
  baseRender(ui, {withSafeArea: true, withNavigation: true});

describe('SpacesScreen', () => {
  beforeEach(async () => {
    await AsyncStorage.removeItem('taskthread.spaces.v1');
    await spaceStore.load();
    patternStore.setIsPro(false);
  });

  afterEach(() => {
    patternStore.setIsPro(false);
  });

  it('shows the Pro lock with a plain explanation for free users', async () => {
    const {getByText} = render(<SpacesScreen />);
    expect(getByText(/Spaces are a Task Thread Pro feature/)).toBeTruthy();
    expect(getByText(/track my workouts/)).toBeTruthy();
  });

  it('shows the empty state for Pro users with no Spaces', async () => {
    patternStore.setIsPro(true);
    const {getByText} = render(<SpacesScreen />);
    await waitFor(() => {
      expect(getByText('No Spaces yet')).toBeTruthy();
    });
    expect(getByText(/plan next week’s meals/)).toBeTruthy();
  });

  it('lists a pinned Space and opens its sandboxed detail view', async () => {
    patternStore.setIsPro(true);
    await act(async () => {
      await spaceStore.create({
        name: 'Workout Tracker',
        kind: 'tracker',
        description: 'track my workouts',
        source: {
          toolkitSlug: 'gmail',
          label: 'Gmail',
          connected: false,
          enrichmentNote: 'Connect Gmail in Settings.',
        },
        data: [{title: 'Morning run', detail: '5 km'}],
      });
    });
    const {getByText, getByTestId} = render(<SpacesScreen />);
    await waitFor(() => {
      expect(getByText('Workout Tracker')).toBeTruthy();
    });
    fireEvent.press(getByText('Workout Tracker'));
    await waitFor(() => {
      expect(getByTestId('space-webview')).toBeTruthy();
    });
    // The WebView is sandboxed: JS off, pinned to about:blank.
    const webview = getByTestId('space-webview');
    expect(webview.props.javaScriptEnabled).toBe(false);
    expect(webview.props.originWhitelist).toEqual(['about:blank']);
    expect(webview.props.source.baseUrl).toBe('about:blank');
    expect(webview.props.source.html).toContain('Morning run');
    expect(webview.props.source.html).toContain("default-src 'none'");
    expect(webview.props.onMessage).toBeUndefined();
  });

  it('deletes a Space from the detail view', async () => {
    const alertSpy = jest
      .spyOn(Alert, 'alert')
      .mockImplementation((...args: any[]) => {
        const buttons = args[2] as Array<{
          style?: string;
          onPress?: () => void;
        }>;
        buttons?.find(b => b.style === 'destructive')?.onPress?.();
      });
    patternStore.setIsPro(true);
    await act(async () => {
      await spaceStore.create({
        name: 'Temp Board',
        kind: 'board',
        description: 'a board',
        source: {
          toolkitSlug: 'notion',
          label: 'Notion',
          connected: false,
          enrichmentNote: 'Connect Notion in Settings.',
        },
      });
    });
    const {getByText, getByTestId, queryByText} = render(<SpacesScreen />);
    await waitFor(() => {
      expect(getByText('Temp Board')).toBeTruthy();
    });
    fireEvent.press(getByText('Temp Board'));
    await waitFor(() => {
      expect(getByTestId('space-manage-share')).toBeTruthy();
    });
    expect(queryByText('Delete')).toBeNull();
    fireEvent.press(getByTestId('space-manage-share'));
    await waitFor(() => {
      expect(getByText('Delete')).toBeTruthy();
    });
    fireEvent.press(getByText('Delete'));
    // The native Alert is mocked to tap the destructive button.
    await waitFor(() => {
      expect(spaceStore.spaces).toHaveLength(0);
    });
    expect(queryByText('Temp Board')).toBeNull();
    alertSpy.mockRestore();
  });

  it('hides Live on Firebase section when local-only while keeping local history/export, and reveals it when online', async () => {
    patternStore.setIsPro(true);
    runInAction(() => {
      privacyStore.hydrated = true;
      privacyStore.localOnly = true;
    });
    await act(async () => {
      await spaceStore.create({
        name: 'Local Tracker',
        kind: 'tracker',
        description: 'private tracker',
        source: {
          toolkitSlug: 'local',
          label: 'Local',
          connected: false,
          enrichmentNote: 'Stored on this device.',
        },
        data: [{title: 'Entry 1'}],
      });
    });

    const {getByText, getByTestId, queryByText} = render(<SpacesScreen />);
    await waitFor(() => expect(getByText('Local Tracker')).toBeTruthy());
    fireEvent.press(getByText('Local Tracker'));
    await waitFor(() => expect(getByTestId('space-manage-share')).toBeTruthy());
    fireEvent.press(getByTestId('space-manage-share'));
    await waitFor(() => expect(getByText('Export HTML')).toBeTruthy());

    expect(queryByText('Live on Firebase · Share & Collaborate')).toBeNull();
    expect(queryByText('Publish live link')).toBeNull();
    expect(queryByText('Enable multiplayer board')).toBeNull();
    expect(getByText('Export text')).toBeTruthy();

    act(() => {
      runInAction(() => {
        privacyStore.hydrated = true;
        privacyStore.localOnly = false;
      });
    });

    expect(getByText('Live on Firebase · Share & Collaborate')).toBeTruthy();
    expect(getByText('Publish live link')).toBeTruthy();
  });
});
