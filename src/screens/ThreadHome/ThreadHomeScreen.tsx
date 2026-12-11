import React, {useEffect, useState} from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {observer} from 'mobx-react';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Animated from 'react-native-reanimated';

import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {
  SuprButton,
  SuprCard,
  SuprChip,
  SuprInput,
  SuprThemeToggle,
  useSuprTheme,
} from '../../components/SuprSurface';
import {
  DotsConstellationCanvas,
  MuseDotsOrbitalStage,
  MuseSignalDots,
} from '../../components/ThreadPresenceDock';
import {
  ThreadCustomizationSheet,
  useThreadAvatarConfig,
  useThreadAvatarState,
} from '../../components/ThreadAvatar';
import {chatSessionStore, modelStore} from '../../store';
import {threadHubStore} from '../../store/ThreadHubStore';
import {workspaceStore} from '../../store/WorkspaceStore';
import {suprGentleLayout, suprSectionEntering} from '../../theme/transitions';
import {ModelOrigin} from '../../utils/types';
import {ROUTES} from '../../utils/navigationConstants';
import {describeReadiness, recentConversations} from './homeState';

const COBALT_AURORA = require('../../assets/supr/supr-cobalt-aurora.jpg');

export const ThreadHomeScreen: React.FC = observer(() => {
  const supr = useSuprTheme();
  const navigation = useNavigation<any>();
  const {width} = useWindowDimensions();
  const wide = width >= 720;
  const {config, updateConfig} = useThreadAvatarConfig();
  const {aiState} = useThreadAvatarState();
  const [customizing, setCustomizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dotDraft, setDotDraft] = useState('');
  const [activeTagFilter, setActiveTagFilter] = useState('');
  const [showAllDots, setShowAllDots] = useState(false);
  const [dotNotice, setDotNotice] = useState<string | null>(null);
  const [sparkCount, setSparkCount] = useState(0);

  useEffect(() => {
    chatSessionStore
      .loadSessionList()
      .catch(() =>
        setError(
          'Conversation history could not be loaded. Try opening History again.',
        ),
      );
    void threadHubStore.load();
    void workspaceStore.load();
  }, []);

  const status = describeReadiness({
    loading: modelStore.isContextLoading,
    ready: !!modelStore.engine,
    remote: modelStore.activeModel?.origin === ModelOrigin.REMOTE,
    name: modelStore.activeModel?.name,
  });
  const recent = recentConversations(chatSessionStore.sessions);
  const isPreparing = chatSessionStore.isPreparing;
  const pendingApprovals = threadHubStore.activePendingActions.length;

  const openChat = () => {
    if (chatSessionStore.isPreparing) {
      return;
    }
    chatSessionStore.resetActiveSession();
    navigation.navigate(ROUTES.CHAT);
  };

  const openConversation = async (id: string) => {
    if (chatSessionStore.isPreparing) {
      return;
    }
    setError(null);
    try {
      await chatSessionStore.setActiveSession(id);
      navigation.navigate(ROUTES.CHAT);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'This conversation could not be opened. Try again.',
      );
    }
  };

  const handleCaptureDot = async () => {
    const trimmed = dotDraft.trim();
    if (!trimmed) {
      return;
    }
    const dot = await threadHubStore.captureThoughtDot(trimmed);
    setDotDraft('');
    if (dot.intent === 'commitment') {
      await workspaceStore.addTask({
        title: dot.text.slice(0, 200),
      });
      setDotNotice(
        `Pinned commitment to Inbox · ${dot.tags.map(t => `#${t}`).join(' ')}`,
      );
    } else {
      setDotNotice(
        `Connected to ${dot.canvasPosition.cluster} (${dot.linkedDotIds.length} links)`,
      );
    }
  };

  const openTitles = workspaceStore.tasks
    .filter(t => t.status !== 'done')
    .map(t => t.title);
  const pulse = threadHubStore.getTodayPulse(openTitles);
  const matchingDots = threadHubStore.searchThoughtDots(activeTagFilter);
  const visibleDots = matchingDots.slice(0, showAllDots ? 10 : 3);

  return (
    <ThreadPage
      testID="thread-home"
      eyebrow="Task Thread"
      title="Your Thread"
      action={
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: supr.spacing[2],
          }}>
          <SuprThemeToggle />
          <SuprButton
            testID="home-history"
            variant="secondary"
            size="sm"
            shape="pill"
            onPress={() => navigation.openDrawer()}
            icon={<Icon name="history" size={15} color={supr.colors.brand} />}>
            History
          </SuprButton>
        </View>
      }>
      {/* Unified Companion Presence & Quick Launch Stage */}
      <Animated.View
        entering={suprSectionEntering(0)}
        layout={suprGentleLayout}
        style={[
          styles.heroCard,
          wide && styles.heroWide,
          {
            backgroundColor: supr.colors.surface,
            borderColor: supr.colors.border,
            borderRadius: supr.radii.extraRounded,
            borderWidth: supr.borderWidth.thin,
            padding: supr.spacing[4],
            gap: supr.spacing[4],
          },
        ]}>
        <Image
          source={COBALT_AURORA}
          resizeMode="cover"
          style={[
            styles.heroBackdrop,
            {opacity: supr.mode === 'dark' ? 0.3 : 0.06},
          ]}
        />

        <View style={styles.avatarCenter}>
          <MuseDotsOrbitalStage
            testID="home-companion-stage"
            avatarSize={wide ? 176 : 156}
            aiState={aiState}
            hasAttention={pendingApprovals > 0}
            emoteSignal={
              sparkCount > 0
                ? {
                    id: sparkCount,
                    code: ([1, 3, 2] as const)[(sparkCount - 1) % 3],
                  }
                : undefined
            }
            onPress={() => setSparkCount(prev => prev + 1)}
            onLongPress={() => setCustomizing(true)}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Personalize your Thread avatar"
            onPress={() => setCustomizing(true)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: supr.spacing[2],
              paddingHorizontal: supr.spacing[3],
              paddingVertical: supr.spacing[1],
              borderRadius: supr.radii.circular,
              borderWidth: supr.borderWidth.thin,
              borderColor: supr.colors.border,
              backgroundColor: supr.colors.surfaceRaised,
            }}>
            <MuseSignalDots
              aiState={aiState}
              hasAttention={pendingApprovals > 0}
            />
            <Text
              style={{
                color:
                  sparkCount > 0 ? supr.colors.brand : supr.colors.textMuted,
                fontSize: supr.typography.sizes.xs.fontSize,
                lineHeight: supr.typography.sizes.xs.lineHeight,
                fontWeight: supr.typography.weights.medium,
              }}>
              {aiState === 'LISTENING'
                ? 'Listening…'
                : aiState === 'THINKING'
                  ? 'Connecting dots…'
                  : aiState === 'SPEAKING'
                    ? 'Speaking…'
                    : sparkCount > 0
                      ? [
                          '✦ Warm greeting · tap again to glance',
                          '◔ Attentive glance · watching your #dots',
                          '↻ Harmonic spin · tap here to customize',
                        ][(sparkCount - 1) % 3]
                      : 'Customize optical presence'}
            </Text>
            <Icon name="tune-variant" size={13} color={supr.colors.brand} />
          </Pressable>
        </View>

        <View style={styles.invitation}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: supr.spacing[2],
            }}>
            <View
              style={{
                width: supr.spacing[2],
                height: supr.spacing[2],
                borderRadius: supr.radii.circular,
                backgroundColor: modelStore.engine
                  ? supr.colors.success
                  : supr.colors.brand,
              }}
            />
            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                color: supr.colors.text,
                fontSize: supr.typography.sizes.sm.fontSize,
                lineHeight: supr.typography.sizes.sm.lineHeight,
                fontWeight: supr.typography.weights.semibold,
              }}>
              {status.title}
            </Text>
          </View>

          <Text
            style={{
              color: supr.colors.text,
              fontSize: supr.typography.sizes.xl.fontSize,
              lineHeight: supr.typography.sizes.xl.lineHeight,
              fontWeight: supr.typography.weights.bold,
            }}>
            {pulse.headline}
          </Text>

          <Text
            numberOfLines={2}
            style={{
              color: supr.colors.textMuted,
              fontSize: supr.typography.sizes.sm.fontSize,
              lineHeight: supr.typography.sizes.sm.lineHeight,
            }}>
            {status.detail}
          </Text>

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: supr.spacing[2],
              alignItems: 'center',
            }}>
            <SuprButton
              testID="home-new-chat"
              variant="primary"
              size="md"
              disabled={isPreparing}
              onPress={openChat}
              icon={
                <Icon
                  name="plus"
                  size={17}
                  color={supr.colors.brandForeground}
                />
              }>
              New chat
            </SuprButton>
            <SuprButton
              testID="home-capture"
              variant="secondary"
              size="md"
              onPress={() => navigation.navigate(ROUTES.CAPTURE)}
              icon={
                <Icon
                  name="microphone-outline"
                  size={17}
                  color={supr.colors.brand}
                />
              }>
              Voice
            </SuprButton>
            <SuprButton
              testID="home-workspace"
              variant="outline"
              size="md"
              onPress={() => navigation.navigate(ROUTES.WORKSPACE)}
              icon={
                <Icon
                  name="view-dashboard-outline"
                  size={16}
                  color={supr.colors.text}
                />
              }>
              Workspace
            </SuprButton>
          </View>
        </View>
      </Animated.View>

      {isPreparing ? (
        <Text
          testID="home-chat-preparing"
          accessible
          accessibilityLiveRegion="polite"
          style={{
            color: supr.colors.textMuted,
            fontSize: supr.typography.sizes.sm.fontSize,
            lineHeight: supr.typography.sizes.sm.lineHeight,
          }}>
          Preparing your message. You can switch conversations when it is ready.
        </Text>
      ) : null}

      {error ? (
        <Text
          accessibilityRole="alert"
          style={{
            color: supr.colors.danger,
            fontSize: supr.typography.sizes.sm.fontSize,
            lineHeight: supr.typography.sizes.sm.lineHeight,
          }}>
          {error}
        </Text>
      ) : null}

      {/* Connected #Dots Spatial Constellation */}
      <ThreadSection
        index={1}
        title="Connected Dots"
        description="Drop a quick thought, #tag, or @person task — auto-linked on your constellation."
        trailing={
          activeTagFilter ? (
            <SuprChip selected onPress={() => setActiveTagFilter('')}>
              {`${activeTagFilter} ×`}
            </SuprChip>
          ) : null
        }>
        <DotsConstellationCanvas
          dots={threadHubStore.dots}
          activeTag={activeTagFilter}
          onSelectTag={setActiveTagFilter}
        />

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: supr.spacing[2],
          }}>
          <SuprInput
            testID="home-dot-input"
            style={{flex: 1}}
            placeholder="Drop a thought, #tag, or @task…"
            value={dotDraft}
            onChangeText={setDotDraft}
            onSubmitEditing={() => {
              void handleCaptureDot();
            }}
          />
          <SuprButton
            testID="home-dot-capture"
            variant="primary"
            size="md"
            disabled={!dotDraft.trim()}
            onPress={() => {
              void handleCaptureDot();
            }}>
            Connect
          </SuprButton>
        </View>

        {dotNotice ? (
          <Text
            style={{
              color: supr.colors.brand,
              fontSize: supr.typography.sizes.xs.fontSize,
              lineHeight: supr.typography.sizes.xs.lineHeight,
            }}>
            {dotNotice}
          </Text>
        ) : null}

        {visibleDots.length > 0 ? (
          <View style={{gap: supr.spacing[2]}}>
            {visibleDots.map(dot => (
              <SuprCard
                key={dot.id}
                raised
                style={{padding: supr.spacing[3], gap: supr.spacing[1]}}>
                <Text
                  numberOfLines={2}
                  style={{
                    color: supr.colors.text,
                    fontSize: supr.typography.sizes.sm.fontSize,
                    lineHeight: supr.typography.sizes.sm.lineHeight,
                    fontWeight: supr.typography.weights.medium,
                  }}>
                  {dot.text}
                </Text>
                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: supr.spacing[2],
                  }}>
                  <Text
                    style={{
                      color: supr.colors.brand,
                      fontSize: supr.typography.sizes.xs.fontSize,
                      lineHeight: supr.typography.sizes.xs.lineHeight,
                      fontWeight: supr.typography.weights.semibold,
                    }}>
                    {dot.tags.map(t => `#${t}`).join(' ')}
                  </Text>
                  <Text
                    style={{
                      color: supr.colors.textMuted,
                      fontSize: supr.typography.sizes.xs.fontSize,
                      lineHeight: supr.typography.sizes.xs.lineHeight,
                    }}>
                    {dot.canvasPosition.cluster}
                    {dot.linkedDotIds.length > 0
                      ? ` · ${dot.linkedDotIds.length} linked`
                      : ''}
                  </Text>
                </View>
              </SuprCard>
            ))}
            {matchingDots.length > 3 ? (
              <SuprButton
                variant="ghost"
                size="sm"
                onPress={() => setShowAllDots(prev => !prev)}>
                {showAllDots
                  ? 'Show fewer dots'
                  : `View all ${matchingDots.length} dots`}
              </SuprButton>
            ) : null}
          </View>
        ) : null}
      </ThreadSection>

      {/* Compact Recent Conversations */}
      <ThreadSection
        index={2}
        title="Recent threads"
        trailing={
          <SuprButton
            variant="ghost"
            size="sm"
            onPress={() => navigation.openDrawer()}>
            All history
          </SuprButton>
        }>
        {recent.length ? (
          <View style={{gap: supr.spacing[1]}}>
            {recent.map(session => (
              <Pressable
                key={session.id}
                testID={`home-conversation-${session.id}`}
                accessibilityRole="button"
                accessibilityLabel={`Continue ${session.title}`}
                disabled={isPreparing}
                accessibilityState={{disabled: isPreparing, busy: isPreparing}}
                onPress={() => {
                  void openConversation(session.id);
                }}
                style={({pressed}) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: supr.spacing[3],
                  paddingVertical: supr.spacing[2],
                  paddingHorizontal: supr.spacing[2],
                  borderRadius: supr.radii.rounded,
                  backgroundColor: pressed
                    ? supr.colors.surfaceRaised
                    : 'transparent',
                  opacity: isPreparing ? 0.5 : 1,
                })}>
                <View
                  style={{
                    width: supr.spacing[8],
                    height: supr.spacing[8],
                    borderRadius: supr.radii.rounded,
                    backgroundColor: supr.colors.surfaceRaised,
                    borderColor: supr.colors.border,
                    borderWidth: supr.borderWidth.thin,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Icon
                    name={session.pinned ? 'pin-outline' : 'chat-outline'}
                    size={16}
                    color={supr.colors.brand}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={{
                    flex: 1,
                    color: supr.colors.text,
                    fontSize: supr.typography.sizes.sm.fontSize,
                    lineHeight: supr.typography.sizes.sm.lineHeight,
                    fontWeight: supr.typography.weights.medium,
                  }}>
                  {session.title}
                </Text>
                <Icon
                  name="chevron-right"
                  size={16}
                  color={supr.colors.textMuted}
                />
              </Pressable>
            ))}
          </View>
        ) : (
          <Text
            style={{
              color: supr.colors.textMuted,
              fontSize: supr.typography.sizes.sm.fontSize,
              lineHeight: supr.typography.sizes.sm.lineHeight,
            }}>
            Your next conversation will be waiting here when you return.
          </Text>
        )}
      </ThreadSection>

      <ThreadCustomizationSheet
        visible={customizing}
        config={config}
        onChange={updateConfig}
        onClose={() => setCustomizing(false)}
      />
    </ThreadPage>
  );
});

const styles = StyleSheet.create({
  heroCard: {
    position: 'relative',
    overflow: 'hidden',
  },
  heroWide: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  avatarCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  invitation: {
    flex: 1,
    minWidth: 210,
    gap: 10,
  },
});
