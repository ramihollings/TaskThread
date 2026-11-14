import {act, fireEvent, render} from '@testing-library/react-native';
import * as React from 'react';
import {AccessibilityInfo, AppState, type AppStateStatus} from 'react-native';
import {NavigationContext} from '@react-navigation/native';

import {DEFAULT_THREAD_AVATAR_CONFIG} from '../threadKnot';
import {ThreadAvatar} from '../ThreadAvatar';

describe('ThreadAvatar', () => {
  it('stops while its mounted navigation screen is blurred and resumes on focus', async () => {
    let focused = true;
    const listeners = new Map<string, () => void>();
    const unsubscribe = jest.fn();
    const navigation = {
      isFocused: () => focused,
      addListener: (event: string, callback: () => void) => {
        listeners.set(event, callback);
        return unsubscribe;
      },
    } as unknown as React.ContextType<typeof NavigationContext>;
    let changeState: (state: AppStateStatus) => void = () => {};
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_, callback) => {
        changeState = callback;
        return {remove: jest.fn()};
      });
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(false);
    const timing = jest.spyOn(require('react-native-reanimated'), 'withTiming');
    const cancel = jest.spyOn(
      require('react-native-reanimated'),
      'cancelAnimation',
    );
    const {unmount} = render(
      <NavigationContext.Provider value={navigation}>
        <ThreadAvatar config={DEFAULT_THREAD_AVATAR_CONFIG} />
      </NavigationContext.Provider>,
    );
    await act(async () => {});
    act(() => changeState('active'));
    expect(timing).toHaveBeenCalled();
    timing.mockClear();
    cancel.mockClear();
    act(() => {
      focused = false;
      listeners.get('blur')?.();
    });
    expect(cancel).toHaveBeenCalled();
    expect(timing).not.toHaveBeenCalled();
    act(() => {
      focused = true;
      listeners.get('focus')?.();
    });
    expect(timing).toHaveBeenCalled();
    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(2);
    jest.restoreAllMocks();
  });

  it('stops timing while backgrounded, reduced motion is enabled, or explicitly paused', async () => {
    let changeState: (state: AppStateStatus) => void = () => {};
    let changeMotion: (enabled: boolean) => void = () => {};
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_, callback) => {
        changeState = callback;
        return {remove: jest.fn()};
      });
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(false);
    const subscribeToMotion = (
      _: 'reduceMotionChanged',
      callback: (enabled: boolean) => void,
    ) => {
      changeMotion = callback;
      // This Jest stub only needs the cleanup method used by the component.
      return {remove: jest.fn()} as unknown as ReturnType<
        typeof AccessibilityInfo.addEventListener
      >;
    };
    jest
      .spyOn(AccessibilityInfo, 'addEventListener')
      .mockImplementation(
        subscribeToMotion as unknown as typeof AccessibilityInfo.addEventListener,
      );
    const timing = jest.spyOn(require('react-native-reanimated'), 'withTiming');
    const cancel = jest.spyOn(
      require('react-native-reanimated'),
      'cancelAnimation',
    );
    const {rerender, unmount} = render(
      <ThreadAvatar config={DEFAULT_THREAD_AVATAR_CONFIG} />,
    );
    await act(async () => {});
    act(() => changeState('active'));
    expect(timing).toHaveBeenCalled();
    act(() => changeState('background'));
    expect(cancel).toHaveBeenCalled();
    timing.mockClear();
    act(() => changeMotion(true));
    act(() => changeState('active'));
    expect(timing).not.toHaveBeenCalled();
    rerender(<ThreadAvatar config={DEFAULT_THREAD_AVATAR_CONFIG} paused />);
    act(() => changeMotion(false));
    expect(timing).not.toHaveBeenCalled();
    rerender(<ThreadAvatar config={DEFAULT_THREAD_AVATAR_CONFIG} />);
    expect(timing).toHaveBeenCalled();
    cancel.mockClear();
    unmount();
    expect(cancel).toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  it('renders one strand path per density step plus glow paths', () => {
    const {getByTestId, queryByTestId} = render(
      <ThreadAvatar size={100} config={DEFAULT_THREAD_AVATAR_CONFIG} />,
    );
    expect(getByTestId('thread-avatar')).toBeTruthy();
    expect(getByTestId('thread-avatar-svg')).toBeTruthy();
    for (let i = 0; i < DEFAULT_THREAD_AVATAR_CONFIG.density; i++) {
      expect(getByTestId(`thread-strand-${i}`)).toBeTruthy();
    }
    // GLOWING_FIBERS: 3 background glow paths + radial floor bloom (size >= 56).
    expect(getByTestId('thread-glow-0')).toBeTruthy();
    expect(getByTestId('thread-glow-4')).toBeTruthy();
    expect(getByTestId('thread-glow-8')).toBeTruthy();
    expect(queryByTestId('thread-glow-1')).toBeNull();
    expect(getByTestId('thread-floor-bloom')).toBeTruthy();
  });

  it('renders no glow paths for ORIGAMI_RIBBON and renders bevel ribbon edges', () => {
    const {getByTestId, queryByTestId} = render(
      <ThreadAvatar
        size={100}
        config={{...DEFAULT_THREAD_AVATAR_CONFIG, dimension: 'ORIGAMI_RIBBON'}}
      />,
    );
    expect(queryByTestId('thread-glow-0')).toBeNull();
    expect(getByTestId('thread-ribbon-edge-0')).toBeTruthy();
  });

  it('renders dark carrier tracks under non-SOLID patterns', () => {
    const {getByTestId} = render(
      <ThreadAvatar
        size={100}
        config={{...DEFAULT_THREAD_AVATAR_CONFIG, pattern: 'DASHED'}}
      />,
    );
    expect(getByTestId('thread-track-0')).toBeTruthy();
  });

  it('carries the spec stroke props on each strand', () => {
    const {getByTestId} = render(
      <ThreadAvatar
        size={100}
        config={{...DEFAULT_THREAD_AVATAR_CONFIG, pattern: 'DASHED'}}
      />,
    );
    const strand = getByTestId('thread-strand-0');
    // RN normalizes the color prop in Jest (processed-color object),
    // so only assert it is present; the raw value is covered by
    // getStrandStroke / config tests in threadKnot.test.ts.
    expect(strand.props.stroke).toBeTruthy();
    expect(strand.props.strokeWidth).toBeCloseTo(100 / 90);
    // react-native-svg parses the dash string into an array in Jest.
    expect(strand.props.strokeDasharray).toEqual(['16', '12']);
    expect(typeof strand.props.d).toBe('string');
    expect(strand.props.d.startsWith('M')).toBe(true);
  });

  it('honours a custom density', () => {
    const {getByTestId, queryByTestId} = render(
      <ThreadAvatar
        size={100}
        config={{...DEFAULT_THREAD_AVATAR_CONFIG, density: 4}}
      />,
    );
    expect(getByTestId('thread-strand-3')).toBeTruthy();
    expect(queryByTestId('thread-strand-4')).toBeNull();
  });

  it('fires onPress and onLongPress', () => {
    const onPress = jest.fn();
    const onLongPress = jest.fn();
    const {getByTestId} = render(
      <ThreadAvatar
        size={100}
        config={DEFAULT_THREAD_AVATAR_CONFIG}
        onPress={onPress}
        onLongPress={onLongPress}
      />,
    );
    fireEvent.press(getByTestId('thread-avatar'));
    expect(onPress).toHaveBeenCalledTimes(1);
    fireEvent(getByTestId('thread-avatar'), 'onLongPress');
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });
});
