/**
 * ThreadPresenceDock & MuseDotsOrbitalStage (`src/components/ThreadPresenceDock/`)
 *
 * Gives the user's `ThreadAvatar` a dedicated, living presence stage that:
 * 1. Follows the user across screens inside `AppNavigationShell` with smooth
 *    spring transitions (`supr.motion.springGentle`).
 * 2. Surrounds `ThreadAvatar` with expressive Meta-Muse & OpenAI-Dots visual
 *    cues (`IDLE`, `LISTENING`, `THINKING`, `SPEAKING`, `APPROVAL`) combining
 *    kinetic orbital dots, synaptic filaments, and accessible text badges
 *    (honoring Supr UI Principles 5 & 6: color/motion are never the only signal).
 * 3. Expands on tap into a featherlight Quick Companion Tray for dropping a
 *    `#tag` Dot from any screen, launching Voice/Chat, approving pending
 *    Assistant actions, toggling Dark/Light theme, or customizing the avatar.
 * 4. Exports `DotsConstellationCanvas` — an interactive visual node-graph for
 *    browsing and filtering `#tag` ThoughtDot clusters.
 */

import React, {useEffect, useState} from 'react';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {Circle, Defs, Line, RadialGradient, Stop} from 'react-native-svg';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {observer} from 'mobx-react-lite';
import Animated, {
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
import {
  SuprButton,
  SuprInput,
  SuprThemeToggle,
  useSuprTheme,
} from '../SuprSurface';
import {chatSessionStore, ttsStore} from '../../store';
import {sttStore} from '../../store/STTStore';
import {meetingStore} from '../../store/MeetingStore';
import {threadHubStore} from '../../store/ThreadHubStore';
import {workspaceStore} from '../../store/WorkspaceStore';
import {SUPR_COBALT_RAMP} from '../../theme/suprTokens';
import {suprGentleLayout} from '../../theme/transitions';
import {ROUTES} from '../../utils/navigationConstants';
import type {ThoughtDot} from '../../services/firebase';

export interface CompanionCueSnapshot {
  aiState: ThreadAiState;
  cueLabel: string;
  cueSubtle: string;
  pendingCount: number;
}

function readCompanionCue(): CompanionCueSnapshot {
  const pendingCount = threadHubStore?.activePendingActions?.length ?? 0;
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

  if (listening) {
    return {
      aiState: 'LISTENING',
      cueLabel: 'Listening',
      cueSubtle: 'Voice mic active · speak naturally',
      pendingCount,
    };
  }
  if (speaking) {
    return {
      aiState: 'SPEAKING',
      cueLabel: 'Speaking',
      cueSubtle: 'Playing voice response',
      pendingCount,
    };
  }
  if (thinking) {
    return {
      aiState: 'THINKING',
      cueLabel: 'Connecting dots…',
      cueSubtle: 'Synthesizing context & tools',
      pendingCount,
    };
  }
  if (errored) {
    return {
      aiState: 'ERROR',
      cueLabel: 'Needs attention',
      cueSubtle: 'Tap to inspect capture status',
      pendingCount,
    };
  }
  if (pendingCount > 0) {
    return {
      aiState: 'IDLE',
      cueLabel: `${pendingCount} approval${pendingCount === 1 ? '' : 's'} waiting`,
      cueSubtle: 'Tap companion to review & confirm',
      pendingCount,
    };
  }
  const dotCount = threadHubStore?.dots?.length ?? 0;
  return {
    aiState: 'IDLE',
    cueLabel: 'Companion ready',
    cueSubtle:
      dotCount > 0
        ? `${dotCount} connected #dot${dotCount === 1 ? '' : 's'} · tap for quick actions`
        : 'Tap to drop a #dot, talk, or personalize',
    pendingCount: 0,
  };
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
 * orbital/synaptic SVG rings. Used both in the Hero Stage (`size=164`) and
 * in the persistent `ThreadPresenceDock` (`size=64`).
 */
export const MuseDotsOrbitalStage: React.FC<{
  avatarSize: number;
  aiState: ThreadAiState;
  hasAttention?: boolean;
  emoteSignal?: ThreadEmoteTrigger;
  onPress?: () => void;
  onLongPress?: () => void;
  testID?: string;
}> = ({
  avatarSize,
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

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then(reduced => {
        if (cancelled || reduced) {
          spin.value = 0;
          pulse.value = 1;
          return;
        }
        const orbitDuration =
          aiState === 'THINKING'
            ? 3200
            : aiState === 'LISTENING' || aiState === 'SPEAKING'
              ? 5200
              : 14000;
        spin.value = 0;
        spin.value = withRepeat(
          withTiming(360, {duration: orbitDuration, easing: Easing.linear}),
          -1,
          false,
        );
        const targetScale =
          aiState === 'LISTENING' || aiState === 'SPEAKING'
            ? 1.08
            : aiState === 'THINKING'
              ? 1.05
              : 1.02;
        const pulseMs =
          aiState === 'IDLE' ? 2400 : aiState === 'THINKING' ? 680 : 520;
        pulse.value = withRepeat(
          withSequence(
            withTiming(targetScale, {duration: pulseMs}),
            withTiming(0.97, {duration: pulseMs}),
          ),
          -1,
          true,
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [aiState, pulse, spin]);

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
          : supr.colors.brand;

  const resolvedAvatarConfig = config
    ? {
        ...config,
        baseColor:
          config.baseColor === '#FFE5B4' ? supr.colors.brand : config.baseColor,
      }
    : undefined;

  const dotRadius = avatarSize >= 120 ? 4.2 : 2.8;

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
                stopOpacity={supr.mode === 'dark' ? 0.24 : 0.12}
              />
              <Stop offset="100%" stopColor={cueColor} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx="60" cy="60" r="56" fill="url(#museStageHalo)" />
          <Circle
            cx="60"
            cy="60"
            r="52"
            fill="none"
            stroke={cueColor}
            strokeWidth="1"
            strokeOpacity={aiState === 'IDLE' ? 0.28 : 0.62}
            strokeDasharray={aiState === 'THINKING' ? '8 6' : undefined}
          />
          {aiState === 'THINKING' ? (
            <>
              <Line
                x1="60"
                y1="8"
                x2="112"
                y2="60"
                stroke={SUPR_COBALT_RAMP[300]}
                strokeWidth="0.9"
                strokeOpacity={0.5}
              />
              <Line
                x1="112"
                y1="60"
                x2="60"
                y2="112"
                stroke={SUPR_COBALT_RAMP[300]}
                strokeWidth="0.9"
                strokeOpacity={0.5}
              />
              <Line
                x1="60"
                y1="112"
                x2="8"
                y2="60"
                stroke={SUPR_COBALT_RAMP[300]}
                strokeWidth="0.9"
                strokeOpacity={0.5}
              />
            </>
          ) : null}
          {/* 4 OpenAI-Dots / Meta-Muse Cardinal Cue Nodes */}
          <Circle cx="60" cy="8" r={dotRadius} fill={cueColor} />
          <Circle
            cx="112"
            cy="60"
            r={dotRadius * 0.85}
            fill={SUPR_COBALT_RAMP[300]}
          />
          <Circle cx="60" cy="112" r={dotRadius} fill={cueColor} />
          <Circle
            cx="8"
            cy="60"
            r={dotRadius * 0.85}
            fill={hasAttention ? supr.colors.warning : SUPR_COBALT_RAMP[300]}
          />
        </Svg>
      </Animated.View>
      <ThreadAvatar
        size={avatarSize}
        config={resolvedAvatarConfig}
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
                  fill={selected ? supr.colors.brand : SUPR_COBALT_RAMP[300]}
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

/**
 * Persistent Companion Presence Stage (`ThreadPresenceDock`)
 * Follows the user across screens inside `AppNavigationShell` so the avatar
 * is always visible in a dedicated zone with live visual cues and 1-tap tools.
 */
export const ThreadPresenceDock: React.FC<{
  routeName: string;
  onNavigate: (route: string) => void;
}> = observer(({routeName, onNavigate}) => {
  const supr = useSuprTheme();
  const avatarPrefs = useOptionalThreadAvatarConfig();
  const config = avatarPrefs?.config;
  const updateConfig = avatarPrefs?.updateConfig ?? (() => undefined);
  const [expanded, setExpanded] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [quickDot, setQuickDot] = useState('');
  const [quickFeedback, setQuickFeedback] = useState<string | null>(null);
  const [moodIndex, setMoodIndex] = useState(0);

  const dockReveal = useSharedValue(1);

  useEffect(() => {
    setExpanded(false);
    dockReveal.value = 0.94;
    dockReveal.value = withSpring(1, supr.motion.springGentle);
  }, [routeName, dockReveal, supr.motion.springGentle]);

  useEffect(() => {
    const timer = setInterval(() => {
      setMoodIndex(prev => (prev + 1) % 4);
    }, 11000);
    return () => clearInterval(timer);
  }, []);

  const dockAnimStyle = useAnimatedStyle(() => ({
    transform: [{scale: dockReveal.value}],
  }));

  // Screens that already render a full-size hero ThreadAvatar front-and-center
  const screenHasHeroStage =
    routeName === ROUTES.THREAD ||
    routeName === ROUTES.CAPTURE ||
    routeName === ROUTES.VOICE_CONVERSATION;

  if (screenHasHeroStage) {
    return null;
  }

  const baseCue = readCompanionCue();
  const dotTotal = threadHubStore?.dots?.length ?? 0;
  const idleWhispers = [
    baseCue.cueSubtle,
    dotTotal > 0
      ? `Drifting · watching ${dotTotal} connected #dot${dotTotal === 1 ? '' : 's'}`
      : 'Drifting · tap to capture a thought or #dot',
    'Observing quietly · long-press avatar to sculpt',
    'Ready · tap for quick voice, chat, or #dot pin',
  ];
  const cue =
    baseCue.aiState === 'IDLE' && baseCue.pendingCount === 0
      ? {...baseCue, cueSubtle: idleWhispers[moodIndex % idleWhispers.length]}
      : baseCue;
  const pendingFirst = threadHubStore?.activePendingActions?.[0];

  const handleQuickCapture = async () => {
    const trimmed = quickDot.trim();
    if (!trimmed) {
      return;
    }
    const dot = await threadHubStore.captureThoughtDot(trimmed);
    setQuickDot('');
    if (dot.intent === 'commitment') {
      await workspaceStore.addTask({title: dot.text.slice(0, 200)});
      setQuickFeedback('Saved commitment to Inbox & connected #dot.');
    } else {
      setQuickFeedback(
        `Connected #dot to ${dot.canvasPosition.cluster} (${dot.linkedDotIds.length} links).`,
      );
    }
  };

  return (
    <Animated.View
      testID="thread-presence-dock"
      layout={suprGentleLayout}
      style={[
        dockAnimStyle,
        {
          marginHorizontal: supr.spacing[3],
          marginTop: supr.spacing[2],
          marginBottom: supr.spacing[1],
          borderRadius: supr.radii.extraRounded,
          borderWidth: supr.borderWidth.thin,
          borderColor:
            cue.pendingCount > 0 ? supr.colors.warning : supr.colors.border,
          backgroundColor: supr.colors.surface,
          paddingHorizontal: supr.spacing[3],
          paddingVertical: supr.spacing[2],
          gap: supr.spacing[3],
        },
      ]}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: supr.spacing[3],
        }}>
        <MuseDotsOrbitalStage
          testID="presence-dock-avatar"
          avatarSize={68}
          aiState={cue.aiState}
          hasAttention={cue.pendingCount > 0}
          onPress={() => setExpanded(prev => !prev)}
          onLongPress={() => setCustomizing(true)}
        />

        <Pressable
          testID="presence-dock-toggle"
          accessibilityRole="button"
          accessibilityLabel={`${cue.cueLabel}. ${cue.cueSubtle}`}
          onPress={() => setExpanded(prev => !prev)}
          style={{flex: 1, gap: 2}}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: supr.spacing[2],
            }}>
            <MuseSignalDots
              aiState={cue.aiState}
              hasAttention={cue.pendingCount > 0}
            />
            <Text
              numberOfLines={1}
              style={{
                color: supr.colors.text,
                fontSize: supr.typography.sizes.sm.fontSize,
                lineHeight: supr.typography.sizes.sm.lineHeight,
                fontWeight: supr.typography.weights.semibold,
              }}>
              {cue.cueLabel}
            </Text>
          </View>
          <Text
            numberOfLines={1}
            style={{
              color: supr.colors.textMuted,
              fontSize: supr.typography.sizes.xs.fontSize,
              lineHeight: supr.typography.sizes.xs.lineHeight,
            }}>
            {cue.cueSubtle}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            expanded ? 'Collapse companion tray' : 'Expand companion tray'
          }
          onPress={() => setExpanded(prev => !prev)}
          style={{
            width: supr.spacing[8],
            height: supr.spacing[8],
            borderRadius: supr.radii.circular,
            borderWidth: supr.borderWidth.thin,
            borderColor: supr.colors.border,
            backgroundColor: supr.colors.surfaceRaised,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Icon
            name={expanded ? 'chevron-up' : 'dots-horizontal'}
            size={18}
            color={supr.colors.text}
          />
        </Pressable>
      </View>

      {expanded ? (
        <View
          testID="presence-dock-tray"
          style={{
            borderTopWidth: supr.borderWidth.thin,
            borderTopColor: supr.colors.border,
            paddingTop: supr.spacing[3],
            gap: supr.spacing[3],
          }}>
          {pendingFirst ? (
            <View
              style={{
                backgroundColor: supr.colors.surfaceRaised,
                borderRadius: supr.radii.rounded,
                borderWidth: supr.borderWidth.thin,
                borderColor: supr.colors.warning,
                padding: supr.spacing[3],
                gap: supr.spacing[2],
              }}>
              <Text
                style={{
                  color: supr.colors.text,
                  fontSize: supr.typography.sizes.xs.fontSize,
                  lineHeight: supr.typography.sizes.xs.lineHeight,
                  fontWeight: supr.typography.weights.semibold,
                }}>
                Confirm tool: {pendingFirst.tool}
              </Text>
              <Text
                style={{
                  color: supr.colors.textMuted,
                  fontSize: supr.typography.sizes.xs.fontSize,
                  lineHeight: supr.typography.sizes.xs.lineHeight,
                }}>
                {pendingFirst.summary}
              </Text>
              <View style={{flexDirection: 'row', gap: supr.spacing[2]}}>
                <SuprButton
                  size="sm"
                  variant="primary"
                  onPress={() => {
                    void threadHubStore
                      .resolvePendingAction(
                        pendingFirst.id,
                        'approved',
                        pendingFirst.argsHash,
                      )
                      .then(() => setQuickFeedback('Action approved.'));
                  }}>
                  Approve
                </SuprButton>
                <SuprButton
                  size="sm"
                  variant="outline"
                  onPress={() => {
                    void threadHubStore
                      .resolvePendingAction(
                        pendingFirst.id,
                        'declined',
                        pendingFirst.argsHash,
                      )
                      .then(() => setQuickFeedback('Action declined.'));
                  }}>
                  Decline
                </SuprButton>
              </View>
            </View>
          ) : null}

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: supr.spacing[2],
            }}>
            <SuprInput
              style={{flex: 1}}
              placeholder="Drop a quick #dot or @task from here…"
              value={quickDot}
              onChangeText={setQuickDot}
              onSubmitEditing={() => {
                void handleQuickCapture();
              }}
            />
            <SuprButton
              size="md"
              variant="primary"
              disabled={!quickDot.trim()}
              onPress={() => {
                void handleQuickCapture();
              }}>
              Pin
            </SuprButton>
          </View>

          {quickFeedback ? (
            <Text
              style={{
                color: supr.colors.brand,
                fontSize: supr.typography.sizes.xs.fontSize,
                lineHeight: supr.typography.sizes.xs.lineHeight,
              }}>
              {quickFeedback}
            </Text>
          ) : null}

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: supr.spacing[2],
            }}>
            {routeName !== ROUTES.CHAT ? (
              <SuprButton
                size="sm"
                variant="secondary"
                icon={
                  <Icon
                    name="chat-processing-outline"
                    size={15}
                    color={supr.colors.brand}
                  />
                }
                onPress={() => {
                  setExpanded(false);
                  onNavigate(ROUTES.CHAT);
                }}>
                Chat
              </SuprButton>
            ) : null}
            <SuprButton
              size="sm"
              variant="secondary"
              icon={
                <Icon name="waveform" size={15} color={supr.colors.brand} />
              }
              onPress={() => {
                setExpanded(false);
                onNavigate(ROUTES.CAPTURE);
              }}>
              Voice Capture
            </SuprButton>
            <SuprButton
              size="sm"
              variant="outline"
              icon={
                <Icon name="tune-variant" size={15} color={supr.colors.text} />
              }
              onPress={() => setCustomizing(true)}>
              Style Avatar
            </SuprButton>
            <SuprThemeToggle />
          </View>
        </View>
      ) : null}

      {typeof ThreadCustomizationSheet === 'function' && config ? (
        <ThreadCustomizationSheet
          visible={customizing}
          config={config}
          onChange={updateConfig}
          onClose={() => setCustomizing(false)}
        />
      ) : null}
    </Animated.View>
  );
});
