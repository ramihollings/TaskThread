import {usePendingApprovals} from '../../hooks/usePendingApprovals';
/** The Home avatar and the global quick actions sheet share live assistant state. */
import React, {useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Svg, {Circle, Defs, Line, RadialGradient, Stop} from 'react-native-svg';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {observer} from 'mobx-react-lite';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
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
import {chatSessionStore, ttsStore} from '../../store';
import {sttStore} from '../../store/STTStore';
import {meetingStore} from '../../store/MeetingStore';
import {threadHubStore} from '../../store/ThreadHubStore';
import {workspaceStore} from '../../store/WorkspaceStore';
import {ROUTES} from '../../utils/navigationConstants';
import type {ThoughtDot} from '../../services/firebase';

function readCompanionCue() {
  const listening =
    Boolean(sttStore?.isListening) || meetingStore?.state === 'recording';
  const speaking =
    Boolean(ttsStore?.playbackState?.mode) &&
    ttsStore.playbackState.mode !== 'idle';
  const thinking =
    Boolean(chatSessionStore?.isGenerating) ||
    ['importing', 'downloading-model', 'transcribing', 'summarizing'].includes(
      meetingStore?.state ?? '',
    );
  const errored = meetingStore?.state === 'error';

  const cueLabel = listening
    ? 'Listening'
    : speaking
      ? 'Speaking'
      : thinking
        ? 'Working…'
        : errored
          ? 'Check your last capture'
          : null;
  return cueLabel;
}

const fallbackAvatarConfigHook = () => undefined;
function useOptionalThreadAvatarConfig() {
  const hook =
    typeof useThreadAvatarConfig === 'function'
      ? useThreadAvatarConfig
      : fallbackAvatarConfigHook;
  return hook();
}

/**
 * Meta Muse × OpenAI Dots Orbital Cue Stage (`MuseDotsOrbitalStage`)
 * Wraps `ThreadAvatar` with 4 kinetic state-reactive signal dots and
 * orbital/synaptic SVG rings. Used
 * on the Home screen.
 */
export const MuseDotsOrbitalStage: React.FC<{
  avatarSize: number;
  audioAmplitude?: number;
  aiState: ThreadAiState;
  hasAttention?: boolean;
  emoteSignal?: ThreadEmoteTrigger;
  onPress?: () => void;
  onLongPress?: () => void;
  testID?: string;
}> = ({
  avatarSize,
  audioAmplitude,
  aiState,
  hasAttention = false,
  emoteSignal,
  onPress,
  onLongPress,
  testID,
}) => {
  const supr = useSuprTheme();
  const avatarPrefs = useOptionalThreadAvatarConfig();
  const config = avatarPrefs?.config;
  const ringPadding = avatarSize >= 120 ? supr.spacing[8] : supr.spacing[4];
  const stageSize = avatarSize + ringPadding;

  const spin = useSharedValue(0);
  const pulse = useSharedValue(1);
  const shouldAnimate = useAnimationGate() && config?.motionSpeed !== 0;

  useEffect(() => {
    if (!shouldAnimate) {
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

  const orbitStyle = useAnimatedStyle(() => ({
    transform: [{rotate: `${spin.value}deg`}, {scale: pulse.value}],
  }));

  const cueColor =
    aiState === 'LISTENING'
      ? supr.colors.success
      : aiState === 'ERROR'
        ? supr.colors.danger
        : hasAttention
          ? supr.colors.warning
          : (config?.baseColor ?? supr.colors.brand);

  const secondaryCueColor = config?.accentColor ?? supr.colors.brand;
  const dotRadius = avatarSize >= 120 ? 3.4 : 2.3;

  return (
    <View
      testID={testID}
      style={{
        width: stageSize,
        height: stageSize,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, orbitStyle]}>
        <Svg width={stageSize} height={stageSize} viewBox="0 0 120 120">
          <Defs>
            <RadialGradient id="museStageHalo" cx="50%" cy="50%" r="50%">
              <Stop
                offset="0%"
                stopColor={cueColor}
                stopOpacity={supr.mode === 'dark' ? 0.2 : 0.1}
              />
              <Stop offset="100%" stopColor={cueColor} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx="60" cy="60" r="56" fill="url(#museStageHalo)" />
          <Circle
            cx="60"
            cy="60"
            r="53"
            fill="none"
            stroke={cueColor}
            strokeWidth="0.85"
            strokeOpacity={aiState === 'IDLE' ? 0.22 : 0.52}
            strokeDasharray={aiState === 'THINKING' ? '14 8' : undefined}
          />
          {/* 4 Restrained Cardinal Presence Nodes */}
          <Circle
            cx="60"
            cy="7"
            r={dotRadius}
            fill={cueColor}
            fillOpacity={aiState === 'IDLE' ? 0.78 : 0.96}
          />
          <Circle
            cx="113"
            cy="60"
            r={dotRadius * 0.82}
            fill={secondaryCueColor}
            fillOpacity={0.72}
          />
          <Circle
            cx="60"
            cy="113"
            r={dotRadius}
            fill={cueColor}
            fillOpacity={aiState === 'IDLE' ? 0.78 : 0.96}
          />
          <Circle
            cx="7"
            cy="60"
            r={dotRadius * 0.82}
            fill={hasAttention ? supr.colors.warning : secondaryCueColor}
            fillOpacity={hasAttention ? 0.98 : 0.72}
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
 * OpenAI-Dots 4-Dot Live Rhythm Pill (`MuseSignalDots`)
 * Compact visual cue bar that pairs motion/shape with state labels.
 */
export const MuseSignalDots: React.FC<{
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
 * tappable Meta-Muse / Dots constellation map.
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
            disabled={busy}
            variant="outline"
            onPress={() => {
              void resolve('declined');
            }}>
            Decline
          </SuprButton>
          <SuprButton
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
export const ThreadPresenceDock: React.FC<{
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
  const cueLabel = readCompanionCue();
  const approvals = usePendingApprovals();
  const pendingCount = approvals.length;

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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          pendingCount
            ? pendingCount + ' waiting. Open assistant actions'
            : 'Open assistant actions'
        }
        testID="thread-presence-dock"
        onPress={() => setExpanded(true)}
        style={({pressed}) => ({
          minWidth: 48,
          minHeight: 48,
          alignSelf: 'center',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: supr.radii.circular,
          backgroundColor: pressed
            ? supr.colors.surfaceRaised
            : supr.colors.background,
        })}>
        <Icon
          name={pendingCount ? 'bell-alert-outline' : 'plus'}
          size={24}
          color={pendingCount ? supr.colors.warning : supr.colors.brand}
        />
        {pendingCount ? (
          <Text style={{color: supr.colors.text}}>{pendingCount}</Text>
        ) : null}
      </Pressable>
      <Sheet
        isVisible={expanded}
        title="Quick actions"
        onClose={() => setExpanded(false)}
        snapPoints={['65%', '92%']}>
        {expanded ? (
          <Sheet.ScrollView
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
            {approvals[0] ? (
              <PendingApproval
                key={approvals[0].id}
                action={approvals[0]}
                onFeedback={setQuickFeedback}
              />
            ) : null}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: supr.spacing[2],
              }}>
              <Sheet.TextInput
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
