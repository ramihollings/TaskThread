import {act, fireEvent, render} from '@testing-library/react-native';
import * as React from 'react';
import {AccessibilityInfo, AppState, type AppStateStatus} from 'react-native';
import Svg from 'react-native-svg';
import {NavigationContext} from '@react-navigation/native';
import {runInAction} from 'mobx';
import * as Reanimated from 'react-native-reanimated';
import {chatSessionStore, modelStore} from '../../../store';
import {meetingStore} from '../../../store/MeetingStore';
import * as geometry from '../threadKnot';
import {ThreadAvatar} from '../ThreadAvatar';

const config = geometry.DEFAULT_THREAD_AVATAR_CONFIG;
describe('ThreadAvatar', () => {
  let appState: (state: AppStateStatus) => void;
  let motionPreference: (enabled: boolean) => void;
  let active: jest.Mock;
  beforeEach(() => {
    active = jest.fn();
    jest
      .spyOn(Reanimated, 'useFrameCallback')
      .mockReturnValue({setActive: active, isActive: false, callbackId: 0});
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_, callback) => {
        appState = callback;
        return {remove: jest.fn()};
      });
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
      _: unknown,
      callback: (enabled: boolean) => void,
    ) => {
      motionPreference = callback;
      return {remove: jest.fn()};
    }) as unknown as typeof AccessibilityInfo.addEventListener);
  });
  afterEach(() => {
    runInAction(() => {
      modelStore.inferencing = false;
      (chatSessionStore as {isGenerating?: boolean}).isGenerating = false;
      meetingStore.state = 'idle';
    });
    jest.restoreAllMocks();
  });

  it('uses bounded precomputed layers and keeps geometry through state changes', async () => {
    const build = jest.spyOn(geometry, 'buildThreadGeometry');
    const {getByTestId, queryByTestId, rerender} = render(
      <ThreadAvatar size={168} config={config} />,
    );
    const path = getByTestId('thread-depth-layer-0').props.d;
    expect(queryByTestId('thread-depth-layer-9')).toBeNull();
    rerender(
      <ThreadAvatar
        size={168}
        config={config}
        aiState="LISTENING"
        audioAmplitude={0.8}
      />,
    );
    expect(getByTestId('thread-depth-layer-0').props.d).toBe(path);
    expect(build).toHaveBeenCalledTimes(1);
    await act(async () => {});
  });
  it('keeps small indicators static and animates avatars at 56dp and above', async () => {
    const {rerender} = render(<ThreadAvatar size={36} config={config} />);
    await act(async () => {});
    expect(Reanimated.useFrameCallback).not.toHaveBeenCalled();
    expect(AppState.addEventListener).not.toHaveBeenCalled();
    expect(active).not.toHaveBeenCalledWith(true);

    rerender(<ThreadAvatar size={56} config={config} />);
    await act(async () => {});
    act(() => appState('active'));
    expect(active).toHaveBeenLastCalledWith(true);

    rerender(<ThreadAvatar size={56} config={config} paused />);
    expect(active).toHaveBeenLastCalledWith(false);

    rerender(<ThreadAvatar size={168} config={config} />);
    await act(async () => {});
    act(() => appState('active'));
    expect(active).toHaveBeenLastCalledWith(true);

    rerender(<ThreadAvatar size={168} config={config} paused />);
    expect(active).toHaveBeenLastCalledWith(false);
  });

  it('renders 32dp avatars with a single Svg and zero animation hooks or listeners', async () => {
    const navAddListener = jest.fn(() => jest.fn());
    const navigation = {
      isFocused: () => true,
      addListener: navAddListener,
    } as unknown as React.ContextType<typeof NavigationContext>;
    const onPress = jest.fn();

    const {UNSAFE_getAllByType, getByTestId} = render(
      <NavigationContext.Provider value={navigation}>
        <ThreadAvatar
          size={32}
          config={config}
          paused
          onPress={onPress}
          testID="assistant-message-avatar"
        />
      </NavigationContext.Provider>,
    );
    await act(async () => {});

    expect(UNSAFE_getAllByType(Svg)).toHaveLength(1);
    expect(AppState.addEventListener).not.toHaveBeenCalled();
    expect(navAddListener).not.toHaveBeenCalled();
    expect(AccessibilityInfo.isReduceMotionEnabled).not.toHaveBeenCalled();
    expect(AccessibilityInfo.addEventListener).not.toHaveBeenCalled();
    expect(Reanimated.useFrameCallback).not.toHaveBeenCalled();
    expect(getByTestId('assistant-message-avatar-svg')).toBeTruthy();
    expect(getByTestId('thread-optical-sphere')).toBeTruthy();
    expect(getByTestId('thread-twin-eyes')).toBeTruthy();

    fireEvent.press(getByTestId('assistant-message-avatar'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('pauses hero avatar frame callback during active local inference and resumes after', async () => {
    render(<ThreadAvatar size={168} config={config} />);
    await act(async () => {});
    act(() => appState('active'));
    expect(active).toHaveBeenLastCalledWith(true);

    act(() => {
      runInAction(() => {
        modelStore.inferencing = true;
      });
    });
    expect(active).toHaveBeenLastCalledWith(false);

    act(() => {
      runInAction(() => {
        modelStore.inferencing = false;
      });
    });
    expect(active).toHaveBeenLastCalledWith(true);

    act(() => {
      runInAction(() => {
        meetingStore.state = 'transcribing';
      });
    });
    expect(active).toHaveBeenLastCalledWith(false);

    act(() => {
      runInAction(() => {
        meetingStore.state = 'summarizing';
      });
    });
    expect(active).toHaveBeenLastCalledWith(false);

    act(() => {
      runInAction(() => {
        meetingStore.state = 'idle';
      });
    });
    expect(active).toHaveBeenLastCalledWith(true);
  });

  it('starts paused when chatSessionStore.isGenerating is true on mount', async () => {
    (chatSessionStore as {isGenerating?: boolean}).isGenerating = true;
    render(<ThreadAvatar size={168} config={config} />);
    await act(async () => {});
    act(() => appState('active'));
    expect(active).not.toHaveBeenCalledWith(true);
  });
  it('pauses for backgrounding and reduced motion, preserving geometry on resume', async () => {
    const {getByTestId} = render(<ThreadAvatar size={168} config={config} />);
    await act(async () => {});
    act(() => appState('active'));
    const path = getByTestId('thread-depth-layer-0').props.d;
    expect(active).toHaveBeenLastCalledWith(true);
    act(() => appState('background'));
    expect(active).toHaveBeenLastCalledWith(false);
    act(() => motionPreference(true));
    act(() => appState('active'));
    expect(active).toHaveBeenLastCalledWith(false);
    act(() => motionPreference(false));
    expect(active).toHaveBeenLastCalledWith(true);
    expect(getByTestId('thread-depth-layer-0').props.d).toBe(path);
  });
  it('stops a still-mounted blurred screen and removes focus listeners', async () => {
    let focused = true;
    const listeners = new Map<string, () => void>();
    const remove = jest.fn();
    const navigation = {
      isFocused: () => focused,
      addListener: (name: string, callback: () => void) => {
        listeners.set(name, callback);
        return remove;
      },
    } as unknown as React.ContextType<typeof NavigationContext>;
    const {unmount} = render(
      <NavigationContext.Provider value={navigation}>
        <ThreadAvatar config={config} size={168} />
      </NavigationContext.Provider>,
    );
    await act(async () => {});
    act(() => appState('active'));
    expect(active).toHaveBeenLastCalledWith(true);
    act(() => {
      focused = false;
      listeners.get('blur')?.();
    });
    expect(active).toHaveBeenLastCalledWith(false);
    act(() => {
      focused = true;
      listeners.get('focus')?.();
    });
    expect(active).toHaveBeenLastCalledWith(true);
    unmount();
    expect(active).toHaveBeenLastCalledWith(false);
    expect(remove).toHaveBeenCalledTimes(2);
  });
  it('renders closed ribbon surfaces and retains accessible customization actions', () => {
    const onPress = jest.fn();
    const onLongPress = jest.fn();
    const {getByTestId} = render(
      <ThreadAvatar
        config={{...config, dimension: 'ORIGAMI_RIBBON'}}
        onPress={onPress}
        onLongPress={onLongPress}
      />,
    );
    expect(getByTestId('thread-ribbon-facet-0').props.d.endsWith('Z')).toBe(
      true,
    );
    expect(getByTestId('thread-avatar').props.accessibilityRole).toBe('button');
    fireEvent.press(getByTestId('thread-avatar'));
    fireEvent(getByTestId('thread-avatar'), 'onLongPress');
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });
  it('switches cleanly between Twin Eyes, Living Iris, Star Core and Pure Void expressions', () => {
    const {getByTestId, queryByTestId, rerender} = render(
      <ThreadAvatar
        size={160}
        config={{...config, eyeStyle: 'EXPRESSIVE_PAIR', texture: 'SILK_WEAVE'}}
      />,
    );
    expect(getByTestId('thread-twin-eyes')).toBeTruthy();
    expect(getByTestId('thread-eye-left')).toBeTruthy();
    expect(getByTestId('thread-eye-right')).toBeTruthy();

    rerender(
      <ThreadAvatar
        size={160}
        config={{...config, eyeStyle: 'SOUL_IRIS', texture: 'STARDUST_GRAIN'}}
      />,
    );
    expect(queryByTestId('thread-twin-eyes')).toBeNull();
    expect(getByTestId('thread-single-iris')).toBeTruthy();

    rerender(
      <ThreadAvatar
        size={160}
        config={{...config, eyeStyle: 'STAR_CORE', texture: 'BIO_PLASMA'}}
      />,
    );
    expect(getByTestId('thread-star-core')).toBeTruthy();

    rerender(
      <ThreadAvatar
        size={160}
        config={{...config, eyeStyle: 'MINIMAL_VOID'}}
      />,
    );
    expect(queryByTestId('thread-star-core')).toBeNull();
    expect(getByTestId('thread-optical-sphere')).toBeTruthy();
  });

  it('returns to the active state when a press ends', async () => {
    const {getByTestId} = render(
      <ThreadAvatar
        size={128}
        config={config}
        aiState="LISTENING"
        onPress={jest.fn()}
      />,
    );
    await act(async () => {});
    act(() => appState('active'));
    const avatar = getByTestId('thread-avatar');
    fireEvent(avatar, 'pressIn', {nativeEvent: {locationX: 75, locationY: 60}});
    expect(getByTestId('thread-expression-FOCUS')).toBeTruthy();
    fireEvent(avatar, 'pressOut');
    expect(getByTestId('thread-expression-LISTENING')).toBeTruthy();
  });

  it.each([
    'IDLE',
    'LISTENING',
    'THINKING',
    'SPEAKING',
    'ERROR',
    'STANDBY',
    'SUCCESS',
    'FOCUS',
  ] as const)('shows the %s expression even with motion disabled', state => {
    const {getByTestId, rerender} = render(
      <ThreadAvatar size={32} config={config} aiState={state} />,
    );
    expect(getByTestId('thread-expression-' + state)).toBeTruthy();
    rerender(
      <ThreadAvatar paused size={128} config={config} aiState={state} />,
    );
    expect(getByTestId('thread-expression-' + state)).toBeTruthy();
  });

  it('keeps both weave layers behind the face', () => {
    const {getByTestId, getAllByTestId} = render(
      <ThreadAvatar
        size={160}
        config={{
          ...config,
          eyeSize: 1.15,
          eyeSpacing: 1.1,
          attentiveness: 0.9,
          coreDepth: 0.92,
        }}
      />,
    );
    expect(
      getAllByTestId(
        /^(thread-avatar-(back-)?motion|thread-optical-sphere|thread-soul-core)$/,
      ).map(layer => layer.props.testID),
    ).toEqual([
      'thread-avatar-back-motion',
      'thread-avatar-motion',
      'thread-optical-sphere',
      'thread-soul-core',
    ]);
    expect(getByTestId('thread-avatar-back-motion')).toBeTruthy();
    expect(getByTestId('thread-optical-sphere')).toBeTruthy();
    expect(getByTestId('thread-soul-core')).toBeTruthy();
    expect(getByTestId('thread-avatar-motion')).toBeTruthy();
  });
});
