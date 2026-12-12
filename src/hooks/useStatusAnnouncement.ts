import {useCallback, useEffect, useRef} from 'react';
import {AccessibilityInfo, InteractionManager, Platform} from 'react-native';

export type AnnouncementPriority = 'polite' | 'assertive';

export interface UseStatusAnnouncementOptions {
  /**
   * Minimum milliseconds between polite announcements.
   * Defaults to 4000ms to prevent screen reader chattering.
   */
  cooldownMs?: number;
  /**
   * When true, defers iOS announcements until interactions settle via
   * InteractionManager.runAfterInteractions plus a short delay so VoiceOver
   * does not drop announcements during modal or portal transitions.
   */
  deferAfterInteractions?: boolean;
  /**
   * Delay in milliseconds after interactions settle when deferAfterInteractions
   * is enabled. Defaults to 150ms.
   */
  deferDelayMs?: number;
}

export interface AnnounceOptions {
  /**
   * Priority of the announcement. 'assertive' bypasses cooldown and
   * deduplication so urgent errors are always spoken immediately.
   * Defaults to 'polite'.
   */
  priority?: AnnouncementPriority;
  /**
   * When true, only calls AccessibilityInfo.announceForAccessibility on iOS.
   * Use this on components that already attach Android accessibilityLiveRegion
   * to avoid double announcements on TalkBack.
   */
  iosOnly?: boolean;
}

const DEFAULT_COOLDOWN_MS = 4000;
const DEFAULT_DEFER_DELAY_MS = 150;

export function useStatusAnnouncement(
  options: UseStatusAnnouncementOptions = {},
) {
  const {
    cooldownMs = DEFAULT_COOLDOWN_MS,
    deferAfterInteractions = false,
    deferDelayMs = DEFAULT_DEFER_DELAY_MS,
  } = options;

  const lastMessageRef = useRef<string | null>(null);
  const lastAnnouncedAtRef = useRef<number | null>(null);
  const interactionHandleRef = useRef<{cancel: () => void} | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelPending = useCallback(() => {
    if (interactionHandleRef.current) {
      interactionHandleRef.current.cancel();
      interactionHandleRef.current = null;
    }
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelPending();
    };
  }, [cancelPending]);

  const reset = useCallback(() => {
    cancelPending();
    lastMessageRef.current = null;
    lastAnnouncedAtRef.current = null;
  }, [cancelPending]);

  const announce = useCallback(
    (message: string, announceOptions: AnnounceOptions = {}): boolean => {
      const trimmed = message.trim();
      if (!trimmed) {
        return false;
      }

      const {priority = 'polite', iosOnly = false} = announceOptions;
      if (iosOnly && Platform.OS !== 'ios') {
        return false;
      }

      const now = Date.now();
      if (priority !== 'assertive') {
        if (trimmed === lastMessageRef.current) {
          return false;
        }
        if (
          lastAnnouncedAtRef.current !== null &&
          now - lastAnnouncedAtRef.current < cooldownMs
        ) {
          return false;
        }
      }

      cancelPending();
      lastMessageRef.current = trimmed;
      lastAnnouncedAtRef.current = now;

      if (deferAfterInteractions && Platform.OS === 'ios') {
        interactionHandleRef.current = InteractionManager.runAfterInteractions(
          () => {
            interactionHandleRef.current = null;
            timeoutRef.current = setTimeout(() => {
              timeoutRef.current = null;
              AccessibilityInfo.announceForAccessibility(trimmed);
            }, deferDelayMs);
          },
        );
      } else {
        AccessibilityInfo.announceForAccessibility(trimmed);
      }

      return true;
    },
    [cancelPending, cooldownMs, deferAfterInteractions, deferDelayMs],
  );

  return {announce, reset};
}
