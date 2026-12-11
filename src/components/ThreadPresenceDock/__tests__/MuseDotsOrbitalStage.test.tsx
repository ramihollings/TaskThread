import {act, render} from '@testing-library/react-native';
import * as React from 'react';
import {AccessibilityInfo, AppState, type AppStateStatus} from 'react-native';
import {NavigationContext} from '@react-navigation/native';
import {runInAction} from 'mobx';
import * as Reanimated from 'react-native-reanimated';

import {modelStore} from '../../../store';
import {meetingStore} from '../../../store/MeetingStore';
import {MuseDotsOrbitalStage} from '../index';

describe('MuseDotsOrbitalStage animation gating', () => {
  let appStateListener: ((state: AppStateStatus) => void) | undefined;
  let motionListener: ((enabled: boolean) => void) | undefined;
  let cancelSpy: jest.SpyInstance;
  let repeatSpy: jest.SpyInstance;
  let timingSpy: jest.SpyInstance;

  beforeEach(() => {
    appStateListener = undefined;
    motionListener = undefined;
    cancelSpy = jest.spyOn(Reanimated, 'cancelAnimation').mockImplementation();
    repeatSpy = jest.spyOn(Reanimated, 'withRepeat');
    timingSpy = jest.spyOn(Reanimated, 'withTiming');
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

  it('gates orbital loops and cancels animations on blur, background, reduced motion, inference, and unmount', async () => {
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
        <MuseDotsOrbitalStage avatarSize={48} aiState="IDLE" />
      </NavigationContext.Provider>,
    );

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

    // Active local inference (Whisper)
    cancelSpy.mockClear();
    act(() => {
      runInAction(() => {
        meetingStore.state = 'transcribing';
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

  it('does not boost orbital or pulse speed during THINKING', async () => {
    render(<MuseDotsOrbitalStage avatarSize={48} aiState="THINKING" />);
    await act(async () => {});
    act(() => appStateListener?.('active'));

    const durations = timingSpy.mock.calls.map(call => call[1]?.duration);
    expect(durations).toContain(14000);
    expect(durations).toContain(2400);
    expect(durations).not.toContain(3200);
    expect(durations).not.toContain(680);
  });
});
