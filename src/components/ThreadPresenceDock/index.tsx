import {usePendingApprovals} from '../../hooks/usePendingApprovals';
/** The Home avatar and the global quick actions sheet share live assistant state. */
import React, {useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {FiberWings} from '../ThreadAvatar/LivingFiber';
import {clampThreadAvatarConfig} from '../ThreadAvatar/threadKnot';
import Svg, {Circle, Line} from 'react-native-svg';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {observer} from 'mobx-react-lite';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import {
  ThreadAvatar,
  ThreadCustomizationSheet,
  useThreadAvatarConfig,
  type ThreadAiState,
  type ThreadEmoteTrigger,
} from '../ThreadAvatar';
import {useAnimationGate} from '../ThreadAvatar/useAnimationGate';
import {SuprButton, SuprThemeToggle, useSuprTheme} from '../SuprSurface';
import {Sheet} from '../Sheet';
import {useThreadAvatarState} from '../ThreadAvatar/useThreadAvatarState';
import {threadHubStore} from '../../store/ThreadHubStore';
import {workspaceStore} from '../../store/WorkspaceStore';
import {ROUTES} from '../../utils/navigationConstants';
import type {ThoughtDot} from '../../services/firebase';

const cueLabels: Partial<Record<ThreadAiState, string>> = {
  LISTENING: 'Listening',
  SPEAKING: 'Speaking',
  THINKING: 'Working…',
  ERROR: 'Something needs your attention',
  SUCCESS: 'Done',
};

const fallbackAvatarConfigHook = () => undefined;
function useOptionalThreadAvatarConfig() {
  const hook =
    typeof useThreadAvatarConfig === 'function'
      ? useThreadAvatarConfig
      : fallbackAvatarConfigHook;
  return hook();
}

export const AvatarStage: React.FC<{
  avatarSize: number;
  audioAmplitude?: number;
  aiState: ThreadAiState;
  hasAttention?: boolean;
  nodes?: number;
  emoteSignal?: ThreadEmoteTrigger;
  onPress?: () => void;
  onLongPress?: () => void;
  testID?: string;
}> = ({
  avatarSize,
  audioAmplitude,
  aiState,
  hasAttention = false,
  nodes = 0,
  emoteSignal,
  onPress,
  onLongPress,
  testID,
}) => {
  const supr = useSuprTheme();
  const avatarPrefs = useOptionalThreadAvatarConfig();
  const raw = avatarPrefs?.config;
  const config = React.useMemo(() => clampThreadAvatarConfig(raw), [raw]);
  const id = 'stage' + React.useId().replace(/[^a-z0-9]/gi, '');
  const level = useSharedValue(0);
  const ringPadding = avatarSize >= 120 ? supr.spacing[8] : supr.spacing[4];
  const stageSize = avatarSize + ringPadding;

  const spin = useSharedValue(0);
  const pulse = useSharedValue(1);
  const shouldAnimate = useAnimationGate() && config?.motionSpeed !== 0;

  useEffect(() => {
    const volume = Number.isFinite(audioAmplitude)
      ? Math.min(1, Math.max(0, audioAmplitude!))
      : 0;
    level.value = shouldAnimate
      ? withSpring(volume, {damping: 16, stiffness: 200})
      : 0;
  }, [audioAmplitude, level, shouldAnimate]);
  useEffect(() => {
    if (!shouldAnimate || aiState === 'STANDBY') {
      cancelAnimation(spin);
      cancelAnimation(pulse);
      spin.value = 0;
      pulse.value = 1;
      return;
    }
    const orbitDuration =
      aiState === 'LISTENING' || aiState === 'SPEAKING' ? 5200 : 14000;
    spin.value = 0;
    spin.value = withRepeat(
      withTiming(360, {duration: orbitDuration, easing: Easing.linear}),
      -1,
      false,
    );
    const targetScale =
      aiState === 'LISTENING' || aiState === 'SPEAKING' ? 1.08 : 1.02;
    const pulseMs =
      aiState === 'LISTENING' || aiState === 'SPEAKING' ? 520 : 2400;
    pulse.value = withRepeat(
      withSequence(
        withTiming(targetScale, {duration: pulseMs}),
        withTiming(0.97, {duration: pulseMs}),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(spin);
      cancelAnimation(pulse);
    };
  }, [aiState, pulse, shouldAnimate, spin]);

  const orbitStyle = useAnimatedStyle(() => {
    const wave = Math.sin((spin.value * Math.PI) / 180);
    return {
      transform: [
        {translateY: wave * avatarSize * 0.02},
        {scaleX: 1 + wave * 0.024},
        {scaleY: pulse.value + level.value * 0.55},
      ],
    };
  });
  const width = avatarSize * 2.55;
  return (
    <View
      testID={testID}
      style={[quickStyles.stage, {width: avatarSize, height: stageSize}]}>
      <Animated.View
        pointerEvents="none"
        style={[
          quickStyles.wings,
          {width, height: avatarSize},
          aiState === 'STANDBY' && quickStyles.resting,
          orbitStyle,
        ]}>
        <Svg
          width={width}
          height={avatarSize}
          viewBox="0 0 400 200"
          preserveAspectRatio="none">
          <FiberWings
            id={id}
            config={config}
            state={aiState}
            attention={hasAttention}
            nodes={nodes}
          />
        </Svg>
      </Animated.View>
      <ThreadAvatar
        size={avatarSize}
        audioAmplitude={audioAmplitude}
        config={config}
        aiState={aiState}
        emoteSignal={emoteSignal}
        onPress={onPress}
        onLongPress={onLongPress}
      />
    </View>
  );
};

/**
 * State indicator (`ThreadSignalDots`)
 * Compact visual cue bar that pairs motion/shape with state labels.
 */
export const ThreadSignalDots: React.FC<{
  aiState: ThreadAiState;
  hasAttention?: boolean;
}> = ({aiState, hasAttention = false}) => {
  const supr = useSuprTheme();
  const activeColor =
    aiState === 'LISTENING'
      ? supr.colors.success
      : aiState === 'ERROR'
        ? supr.colors.danger
        : hasAttention
          ? supr.colors.warning
          : supr.colors.brand;

  const heights =
    aiState === 'LISTENING'
      ? [6, 12, 9, 14]
      : aiState === 'SPEAKING'
        ? [10, 14, 10, 6]
        : aiState === 'THINKING'
          ? [8, 11, 14, 8]
          : [6, 6, 6, 6];

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: supr.spacing[1],
        height: supr.spacing[4],
      }}>
      {heights.map((h, i) => (
        <View
          key={i}
          style={{
            width: 4,
            height: h,
            borderRadius: supr.radii.circular,
            backgroundColor:
              aiState === 'IDLE' && !hasAttention && i > 0
                ? supr.colors.borderStrong
                : activeColor,
          }}
        />
      ))}
    </View>
  );
};

/**
 * Interactive Spatial Constellation Canvas (`DotsConstellationCanvas`)
 * Visualizes `#tag` clusters and connected `ThoughtDot` nodes as a playable,
 * tappable constellation map.
 */
export const DotsConstellationCanvas: React.FC<{
  dots: ThoughtDot[];
  activeTag: string;
  onSelectTag: (tag: string) => void;
}> = ({dots, activeTag, onSelectTag}) => {
  const supr = useSuprTheme();
  const tagCounts = new Map<string, number>();
  const safeDots = Array.isArray(dots) ? dots : [];
  for (const d of safeDots) {
    for (const raw of Array.isArray(d?.tags) ? d.tags : []) {
      const clean = raw.replace(/^#+/, '');
      if (clean) {
        tagCounts.set(clean, (tagCounts.get(clean) ?? 0) + 1);
      }
    }
  }
  const clusters = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  if (clusters.length === 0) {
    return null;
  }

  // Deterministic constellation coordinates in a 320x96 viewBox
  const anchors = [
    {x: 48, y: 32},
    {x: 128, y: 22},
    {x: 208, y: 36},
    {x: 276, y: 26},
    {x: 92, y: 70},
    {x: 232, y: 72},
  ];

  const nodes = clusters.map(([tag, count], idx) => ({
    tag: `#${tag}`,
    count,
    x: anchors[idx % anchors.length].x,
    y: anchors[idx % anchors.length].y,
  }));

  return (
    <View
      testID="dots-constellation-canvas"
      style={{
        backgroundColor: supr.colors.background,
        borderRadius: supr.radii.rounded,
        borderWidth: supr.borderWidth.thin,
        borderColor: supr.colors.border,
        padding: supr.spacing[3],
        gap: supr.spacing[2],
      }}>
      <View
        style={{
          height: 84,
          width: '100%',
          justifyContent: 'center',
        }}>
        <Svg width="100%" height={84} viewBox="0 0 320 92">
          {nodes.map((node, i) => {
            const next = nodes[(i + 1) % nodes.length];
            if (!next || nodes.length < 2) {
              return null;
            }
            const highlighted =
              activeTag === node.tag || activeTag === next.tag;
            return (
              <Line
                key={`edge-${node.tag}-${next.tag}`}
                x1={node.x}
                y1={node.y}
                x2={next.x}
                y2={next.y}
                stroke={
                  highlighted ? supr.colors.brand : supr.colors.borderStrong
                }
                strokeWidth={highlighted ? 1.5 : 0.9}
                strokeDasharray={highlighted ? undefined : '3 3'}
              />
            );
          })}
          {nodes.map(node => {
            const selected = activeTag === node.tag;
            const r = Math.min(10, 5 + node.count * 1.2);
            return (
              <React.Fragment key={node.tag}>
                {selected ? (
                  <Circle
                    cx={node.x}
                    cy={node.y}
                    r={r + 5}
                    fill="none"
                    stroke={supr.colors.brand}
                    strokeWidth={1.2}
                  />
                ) : null}
                <Circle
                  cx={node.x}
                  cy={node.y}
                  r={r}
                  fill={selected ? supr.colors.brand : supr.colors.brandHover}
                />
              </React.Fragment>
            );
          })}
        </Svg>
      </View>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: supr.spacing[2],
          alignItems: 'center',
        }}>
        {nodes.map(node => {
          const selected = activeTag === node.tag;
          return (
            <Pressable
              key={node.tag}
              accessibilityRole="button"
              accessibilityLabel={`Filter cluster ${node.tag}`}
              accessibilityState={{selected}}
              onPress={() => onSelectTag(selected ? '' : node.tag)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: supr.spacing[1],
                paddingHorizontal: supr.spacing[2],
                paddingVertical: supr.spacing[1],
                borderRadius: supr.radii.circular,
                borderWidth: supr.borderWidth.thin,
                borderColor: selected ? supr.colors.brand : supr.colors.border,
                backgroundColor: selected
                  ? supr.colors.brand
                  : supr.colors.surfaceRaised,
              }}>
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: supr.radii.circular,
                  backgroundColor: selected
                    ? supr.colors.brandForeground
                    : supr.colors.brand,
                }}
              />
              <Text
                style={{
                  color: selected
                    ? supr.colors.brandForeground
                    : supr.colors.text,
                  fontSize: supr.typography.sizes.xs.fontSize,
                  lineHeight: supr.typography.sizes.xs.lineHeight,
                  fontWeight: supr.typography.weights.semibold,
                }}>
                {node.tag} · {node.count}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

export const PendingApproval = observer(
  ({
    action,
    onFeedback,
  }: {
    action: ReturnType<typeof usePendingApprovals>[number];
    onFeedback: (message: string) => void;
  }) => {
    const supr = useSuprTheme();

    const [busy, setBusy] = useState(false);

    const {id, tool, summary, argsHash} = action;
    const resolve = async (decision: 'approved' | 'declined') => {
      if (busy) return;
      setBusy(true);
      try {
        await threadHubStore.resolvePendingAction(id, decision, argsHash);
        onFeedback(tool + ' ' + decision + '.');
      } catch {
        onFeedback(
          'Could not resolve the request. Check its status and try again.',
        );
      } finally {
        setBusy(false);
      }
    };
    return (
      <View
        key={id}
        style={{
          backgroundColor: supr.colors.surfaceRaised,
          borderRadius: supr.radii.rounded,
          padding: supr.spacing[4],
          gap: supr.spacing[3],
        }}>
        <Text
          style={{
            color: supr.colors.text,
            fontSize: supr.typography.sizes.xs.fontSize,
            lineHeight: supr.typography.sizes.xs.lineHeight,
            fontWeight: supr.typography.weights.semibold,
          }}>
          Review {tool}
        </Text>
        <Text
          style={{
            color: supr.colors.textMuted,
            fontSize: supr.typography.sizes.xs.fontSize,
            lineHeight: supr.typography.sizes.xs.lineHeight,
          }}>
          {summary}
        </Text>
        <Text style={{color: supr.colors.textMuted}}>
          Expires at {new Date(action.expiresAt).toLocaleTimeString()}
        </Text>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: supr.spacing[2],
          }}>
          <SuprButton
            testID={`companion-decline-${id}`}
            disabled={busy}
            variant="outline"
            onPress={() => {
              void resolve('declined');
            }}>
            Decline
          </SuprButton>
          <SuprButton
            testID={`companion-approve-${id}`}
            disabled={busy}
            onPress={() => {
              void resolve('approved');
            }}>
            Approve
          </SuprButton>
        </View>
      </View>
    );
  },
);
export {ThreadAttentionPill} from './ThreadAttentionPill';
export const CompanionActionSheet: React.FC<{
  routeName: string;
  onNavigate: (route: string) => void;
  expanded: boolean;
  setExpanded: (open: boolean) => void;
}> = observer(({routeName, onNavigate, expanded, setExpanded}) => {
  const supr = useSuprTheme();
  const avatarPrefs = useOptionalThreadAvatarConfig();
  const config = avatarPrefs?.config;
  const updateConfig = avatarPrefs?.updateConfig ?? (() => undefined);

  const [customizing, setCustomizing] = useState(false);
  const [quickDot, setQuickDot] = useState('');
  const [quickFeedback, setQuickFeedback] = useState<string | null>(null);
  useEffect(() => setExpanded(false), [routeName, setExpanded]);
  const cueLabel = cueLabels[useThreadAvatarState(false).aiState];
  const approvals = usePendingApprovals();

  const [saving, setSaving] = useState(false);
  const handleQuickCapture = async () => {
    const trimmed = quickDot.trim();
    if (!trimmed || saving) {
      return;
    }
    setSaving(true);
    try {
      const dot = await threadHubStore.captureThoughtDot(trimmed);
      setQuickDot('');
      if (dot.intent === 'commitment') {
        await workspaceStore.addTask({title: dot.text.slice(0, 200)});
        setQuickFeedback('Saved as a task in Inbox.');
      } else {
        setQuickFeedback(
          `Connected #dot to ${dot.canvasPosition.cluster} (${dot.linkedDotIds.length} links).`,
        );
      }
    } catch {
      setQuickFeedback(
        'Could not finish saving. Check Dots and Inbox before retrying.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Sheet
        isVisible={expanded}
        title="Quick actions"
        onClose={() => setExpanded(false)}
        snapPoints={['65%', '92%']}>
        {expanded ? (
          <Sheet.ScrollView
            testID="companion-action-sheet"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              padding: supr.spacing[4],
              gap: supr.spacing[3],
            }}>
            {cueLabel ? (
              <Text
                accessibilityLiveRegion="polite"
                style={{color: supr.colors.text}}>
                {cueLabel}
              </Text>
            ) : null}
            {approvals.map(action => (
              <PendingApproval
                key={action.id}
                action={action}
                onFeedback={setQuickFeedback}
              />
            ))}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: supr.spacing[2],
              }}>
              <Sheet.TextInput
                testID="companion-quick-dot-input"
                accessibilityLabel="Quick thought"
                placeholderTextColor={supr.colors.textMuted}
                style={{flex: 1, minHeight: 48, color: supr.colors.text}}
                placeholder="Save a thought, #tag or @task"
                editable={!saving}
                value={quickDot}
                onChangeText={setQuickDot}
                onSubmitEditing={() => {
                  void handleQuickCapture();
                }}
              />
              <SuprButton
                size="md"
                variant="primary"
                disabled={saving || !quickDot.trim()}
                onPress={() => {
                  void handleQuickCapture();
                }}>
                Save
              </SuprButton>
            </View>

            {quickFeedback ? (
              <Text
                accessibilityLiveRegion="polite"
                style={{
                  color: supr.colors.brand,
                  fontSize: supr.typography.sizes.xs.fontSize,
                  lineHeight: supr.typography.sizes.xs.lineHeight,
                }}>
                {quickFeedback}
              </Text>
            ) : null}

            <View>
              {[
                [ROUTES.CAPTURE, 'Capture', 'microphone-outline'],
                [ROUTES.CHAT, 'Chat', 'chat-outline'],
                [ROUTES.PATTERNS, 'Patterns', 'creation'],
                [ROUTES.LIBRARY, 'Library', 'bookshelf'],
                [ROUTES.SETTINGS, 'Settings', 'tune-variant'],
              ]
                .filter(([route]) => route !== routeName)
                .map(([route, label, icon]) => (
                  <Pressable
                    key={route}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    onPress={() => {
                      setExpanded(false);
                      onNavigate(route);
                    }}
                    style={({pressed}) => [
                      quickStyles.action,
                      {
                        backgroundColor: pressed
                          ? supr.colors.surfaceRaised
                          : 'transparent',
                      },
                    ]}>
                    <Icon name={icon} size={21} color={supr.colors.brand} />
                    <Text
                      style={[quickStyles.label, {color: supr.colors.text}]}>
                      {label}
                    </Text>
                    <Icon
                      name="chevron-right"
                      size={18}
                      color={supr.colors.textMuted}
                    />
                  </Pressable>
                ))}
            </View>
            <View style={quickStyles.action}>
              <SuprButton
                testID="companion-style-avatar"
                variant="ghost"
                onPress={() => {
                  setExpanded(false);
                  setCustomizing(true);
                }}>
                Personalize avatar
              </SuprButton>
              <SuprThemeToggle />
            </View>
          </Sheet.ScrollView>
        ) : null}
      </Sheet>

      {typeof ThreadCustomizationSheet === 'function' && config ? (
        <ThreadCustomizationSheet
          visible={customizing}
          config={config}
          onChange={updateConfig}
          onClose={() => setCustomizing(false)}
        />
      ) : null}
    </>
  );
});

const quickStyles = StyleSheet.create({
  stage: {alignItems: 'center', justifyContent: 'center'},
  wings: {position: 'absolute'},
  resting: {opacity: 0.25},
  action: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  label: {fontSize: 16, flex: 1},
});
