import {act, render} from '@testing-library/react-native';
import * as React from 'react';
import {AccessibilityInfo, AppState, type AppStateStatus} from 'react-native';
import {NavigationContext} from '@react-navigation/native';
import {runInAction} from 'mobx';
import * as Reanimated from 'react-native-reanimated';

import {modelStore} from '../../../store';
import {meetingStore} from '../../../store/MeetingStore';
import {SuprLightSweepSvg} from '../index';

describe('SuprLightSweepSvg animation gating', () => {
  let appStateListener: ((state: AppStateStatus) => void) | undefined;
  let motionListener: ((enabled: boolean) => void) | undefined;
  let cancelSpy: jest.SpyInstance;
  let repeatSpy: jest.SpyInstance;

  beforeEach(() => {
    appStateListener = undefined;
    motionListener = undefined;
    cancelSpy = jest.spyOn(Reanimated, 'cancelAnimation').mockImplementation();
    repeatSpy = jest.spyOn(Reanimated, 'withRepeat');
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_, callback) => {
        appStateListener = callback;
        return {remove: jest.fn()};
      });
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
      _: unknown,
      callback: (enabled: boolean) => void,
    ) => {
      motionListener = callback;
      return {remove: jest.fn()};
    }) as unknown as typeof AccessibilityInfo.addEventListener);
  });

  afterEach(() => {
    runInAction(() => {
      modelStore.inferencing = false;
      meetingStore.state = 'idle';
    });
    jest.restoreAllMocks();
  });

  it('starts sweep/pulse only when active and cancels on blur, background, reduced motion, inference, and unmount', async () => {
    let focused = true;
    const navListeners = new Map<string, () => void>();
    const navigation = {
      isFocused: () => focused,
      addListener: (name: string, callback: () => void) => {
        navListeners.set(name, callback);
        return jest.fn();
      },
    } as unknown as React.ContextType<typeof NavigationContext>;

    const {unmount} = render(
      <NavigationContext.Provider value={navigation}>
        <SuprLightSweepSvg height={88} triggerKey="home-dark" />
      </NavigationContext.Provider>,
    );

    // Initially gated off while reduced-motion promise is pending
    expect(repeatSpy).not.toHaveBeenCalled();

    await act(async () => {});
    act(() => appStateListener?.('active'));
    expect(repeatSpy).toHaveBeenCalled();

    // Blur
    cancelSpy.mockClear();
    act(() => {
      focused = false;
      navListeners.get('blur')?.();
    });
    expect(cancelSpy).toHaveBeenCalled();

    // Refocus
    act(() => {
      focused = true;
      navListeners.get('focus')?.();
    });

    // Background
    cancelSpy.mockClear();
    act(() => appStateListener?.('background'));
    expect(cancelSpy).toHaveBeenCalled();
    act(() => appStateListener?.('active'));

    // Reduced motion
    cancelSpy.mockClear();
    act(() => motionListener?.(true));
    expect(cancelSpy).toHaveBeenCalled();
    act(() => motionListener?.(false));

    // Active local inference (GGUF)
    cancelSpy.mockClear();
    act(() => {
      runInAction(() => {
        modelStore.inferencing = true;
      });
    });
    expect(cancelSpy).toHaveBeenCalled();
    act(() => {
      runInAction(() => {
        modelStore.inferencing = false;
      });
    });

    // Active local inference (meeting summary)
    cancelSpy.mockClear();
    act(() => {
      runInAction(() => {
        meetingStore.state = 'summarizing';
      });
    });
    expect(cancelSpy).toHaveBeenCalled();
    act(() => {
      runInAction(() => {
        meetingStore.state = 'idle';
      });
    });

    // Unmount cleanup
    cancelSpy.mockClear();
    unmount();
    expect(cancelSpy).toHaveBeenCalled();
  });
});
