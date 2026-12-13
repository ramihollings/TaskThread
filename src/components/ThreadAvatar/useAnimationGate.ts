import * as React from 'react';
import {AccessibilityInfo, AppState} from 'react-native';
import {NavigationContext} from '@react-navigation/native';
import {reaction} from 'mobx';

import {chatSessionStore, modelStore} from '../../store';
import {meetingStore} from '../../store/MeetingStore';

const ACTIVE_MEETING_INFERENCE_STATES = new Set([
  'transcribing',
  'summarizing',
]);

export function isLocalInferenceActive(): boolean {
  try {
    const modelBusy = Boolean(modelStore?.inferencing);
    const chatBusy = Boolean(chatSessionStore?.isGenerating);
    const meetingState = meetingStore?.state;
    const meetingBusy =
      typeof meetingState === 'string' &&
      ACTIVE_MEETING_INFERENCE_STATES.has(meetingState);
    return modelBusy || chatBusy || meetingBusy;
  } catch {
    return false;
  }
}

export interface UseAnimationGateOptions {
  /** A throttled activity portrait may signal work while decorative effects pause. */
  activeSignal?: boolean;
  /** Invoked when AppState transitions away from 'active'. */
  onBackground?: () => void;
}

/**
 * Shared lifecycle and local-inference gate for decorative animations.
 *
 * Returns `true` only when the app is foregrounded, the current navigation
 * screen is focused, OS reduced-motion is disabled, and no local inference
 * (GGUF completion, chat generation, or Whisper/summary meeting pipeline)
 * is actively running.
 */
export function useAnimationGate(options?: UseAnimationGateOptions): boolean {
  const onBackgroundRef = React.useRef(options?.onBackground);
  onBackgroundRef.current = options?.onBackground;

  const navigation = React.useContext(NavigationContext);
  const subscribeToFocus = React.useCallback(
    (callback: () => void) => {
      const focus = navigation?.addListener('focus', callback);
      const blur = navigation?.addListener('blur', callback);
      return () => {
        focus?.();
        blur?.();
      };
    },
    [navigation],
  );
  const getFocused = React.useCallback(
    () => navigation?.isFocused() ?? true,
    [navigation],
  );
  const screenFocused = React.useSyncExternalStore(
    subscribeToFocus,
    getFocused,
    getFocused,
  );

  const [reducedMotion, setReducedMotion] = React.useState(true);
  const [appActive, setAppActive] = React.useState(
    () => AppState.currentState === 'active',
  );
  const [inferencing, setInferencing] = React.useState(() =>
    isLocalInferenceActive(),
  );

  React.useEffect(() => {
    let mounted = true;
    let changed = false;

    const preference = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      enabled => {
        changed = true;
        setReducedMotion(enabled);
      },
    );
    void AccessibilityInfo.isReduceMotionEnabled?.()
      .then(enabled => {
        if (mounted && !changed) {
          setReducedMotion(enabled);
        }
      })
      .catch(() => {});

    const lifecycle = AppState.addEventListener('change', state => {
      setAppActive(state === 'active');
      if (state !== 'active') {
        onBackgroundRef.current?.();
      }
    });

    return () => {
      mounted = false;
      preference?.remove();
      lifecycle.remove();
    };
  }, []);

  React.useEffect(() => {
    let dispose: (() => void) | undefined;
    try {
      dispose = reaction(
        () => isLocalInferenceActive(),
        busy => {
          setInferencing(busy);
        },
        {fireImmediately: true},
      );
    } catch {
      setInferencing(isLocalInferenceActive());
    }
    return () => {
      dispose?.();
    };
  }, []);

  return (
    appActive &&
    screenFocused &&
    !reducedMotion &&
    (!inferencing || Boolean(options?.activeSignal))
  );
}
