import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {observer} from 'mobx-react-lite';

import {useSuprTheme} from '../SuprSurface';
import {chatSessionStore} from '../../store';
import {meetingStore} from '../../store/MeetingStore';
import {threadHubStore} from '../../store/ThreadHubStore';
import {usePendingApprovals} from '../../hooks/usePendingApprovals';
import {ROUTES} from '../../utils/navigationConstants';

const BACKGROUND_MEETING_STATES = new Set([
  'importing',
  'downloading-model',
  'transcribing',
  'summarizing',
]);

export interface AttentionPillState {
  label: string;
  actionLabel?: string;
  target?: string;
  tone: 'warning' | 'brand';
  pendingCount: number;
}

export function getAttentionPillState(
  routeName: string,
  pendingCount: number,
): AttentionPillState | null {
  if (pendingCount > 0) {
    if (routeName === ROUTES.ACTIVITY) return null;
    return {
      label:
        pendingCount === 1
          ? '1 action needs approval'
          : `${pendingCount} actions need approval`,
      actionLabel: 'Review',
      target: ROUTES.ACTIVITY,
      tone: 'warning',
      pendingCount,
    };
  }

  const meetingBusy =
    routeName !== ROUTES.CAPTURE &&
    BACKGROUND_MEETING_STATES.has(meetingStore?.state ?? '');
  const backgroundChatGenerating =
    routeName !== ROUTES.CHAT && Boolean(chatSessionStore?.isGenerating);
  const hubBusy = Boolean(threadHubStore?.busy);

  if (meetingBusy || backgroundChatGenerating || hubBusy) {
    return {
      label: meetingBusy ? 'Background capture running' : 'Agent task running',
      actionLabel:
        meetingBusy || backgroundChatGenerating ? 'Status' : undefined,
      target: meetingBusy
        ? ROUTES.CAPTURE
        : backgroundChatGenerating
          ? ROUTES.CHAT
          : undefined,
      tone: 'brand',
      pendingCount: 0,
    };
  }

  return null;
}

/**
 * Compact 40dp single-line status pill rendered above the bottom tab bar
 * only when tool approvals are pending or a background agent task is running.
 * Contains no ThreadAvatar so bottom chrome stays below 110dp.
 */
export const ThreadAttentionPill: React.FC<{
  routeName: string;
  onPress: (route: string) => void;
}> = observer(({routeName, onPress}) => {
  const supr = useSuprTheme();
  const state = getAttentionPillState(routeName, usePendingApprovals().length);

  if (!state) {
    return null;
  }

  const accentColor =
    state.tone === 'warning' ? supr.colors.warning : supr.colors.brand;

  return (
    <View style={[styles.wrapper, {paddingHorizontal: supr.spacing[4]}]}>
      <Pressable
        testID="thread-attention-pill"
        accessibilityRole={state.target ? 'button' : 'text'}
        disabled={!state.target}
        hitSlop={{top: 4, bottom: 4}}
        accessibilityLiveRegion="polite"
        accessibilityLabel={
          state.actionLabel
            ? `${state.label}. ${state.actionLabel}`
            : state.label
        }
        onPress={() => state.target && onPress(state.target)}
        style={({pressed}) => [
          styles.pill,
          {
            backgroundColor: pressed
              ? supr.colors.surfaceRaised
              : supr.colors.surface,
            borderColor: accentColor,
            borderWidth: supr.borderWidth.thin,
            borderRadius: supr.radii.circular,
            paddingHorizontal: supr.spacing[4],
          },
        ]}>
        <View style={[styles.leftGroup, {gap: supr.spacing[2]}]}>
          <View style={[styles.dot, {backgroundColor: accentColor}]} />
          <Text
            numberOfLines={1}
            style={[
              styles.labelText,
              {
                color: supr.colors.text,
                fontSize: supr.typography.sizes.sm.fontSize,
                lineHeight: supr.typography.sizes.sm.lineHeight,
                fontWeight: supr.typography.weights.semibold,
              },
            ]}>
            {state.label}
          </Text>
        </View>
        {state.target && (
          <View style={[styles.rightGroup, {gap: supr.spacing[1]}]}>
            <Text
              numberOfLines={1}
              style={{
                color: supr.colors.textMuted,
                fontSize: supr.typography.sizes.xs.fontSize,
                lineHeight: supr.typography.sizes.xs.lineHeight,
                fontWeight: supr.typography.weights.medium,
              }}>
              {state.actionLabel}
            </Text>
            <Icon
              name="chevron-right"
              size={16}
              color={supr.colors.textMuted}
            />
          </View>
        )}
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    paddingTop: 2,
    paddingBottom: 4,
  },
  pill: {
    height: 40,
    maxHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  leftGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 9999,
    flexShrink: 0,
  },
  labelText: {
    flexShrink: 1,
  },
});
