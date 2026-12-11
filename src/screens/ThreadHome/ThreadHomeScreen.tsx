import React, {useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {observer} from 'mobx-react';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Animated from 'react-native-reanimated';

import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {
  SuprButton,
  SuprCard,
  SuprChip,
  SuprThemeToggle,
  useSuprTheme,
} from '../../components/SuprSurface';
import {Sheet} from '../../components/Sheet';
import {
  DotsConstellationCanvas,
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

export const ThreadHomeScreen: React.FC = observer(() => {
  const supr = useSuprTheme();
  const navigation = useNavigation<any>();
  const {config, updateConfig} = useThreadAvatarConfig();
  const {aiState} = useThreadAvatarState();
  const [customizing, setCustomizing] = useState(false);
  const [dotsSheetVisible, setDotsSheetVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dotDraft, setDotDraft] = useState('');
  const [activeTagFilter, setActiveTagFilter] = useState('');
  const [showAllDots, setShowAllDots] = useState(false);
  const [dotNotice, setDotNotice] = useState<string | null>(null);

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

  const matchingDots = threadHubStore.searchThoughtDots(activeTagFilter);
  const visibleDots = matchingDots.slice(0, showAllDots ? 10 : 3);
  const totalDots = threadHubStore.dots.length;

  return (
    <ThreadPage
      testID="thread-home"
      eyebrow="Task Thread"
      title="Your Thread"
      action={
        <View style={[styles.row, {gap: supr.spacing[2]}]}>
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
      {/* Compact Primary Launch Bar */}
      <Animated.View
        entering={suprSectionEntering(0)}
        layout={suprGentleLayout}
        style={[
          styles.launchBar,
          {
            backgroundColor: supr.colors.surface,
            borderColor: supr.colors.border,
            borderRadius: supr.radii.extraRounded,
            borderWidth: supr.borderWidth.thin,
            padding: supr.spacing[3],
            gap: supr.spacing[3],
          },
        ]}>
        <View style={styles.presenceRow}>
          <Pressable
            testID="home-presence-customize"
            accessibilityRole="button"
            accessibilityLabel="Personalize your Thread avatar"
            onPress={() => setCustomizing(true)}
            style={({pressed}) => [
              styles.presencePill,
              {
                borderColor: pressed ? supr.colors.brand : supr.colors.border,
                backgroundColor: supr.colors.surfaceRaised,
                borderRadius: supr.radii.circular,
                borderWidth: supr.borderWidth.thin,
                paddingHorizontal: supr.spacing[3],
                paddingVertical: supr.spacing[1],
                gap: supr.spacing[2],
              },
            ]}>
            <MuseSignalDots
              aiState={aiState}
              hasAttention={pendingApprovals > 0}
            />
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: modelStore.engine
                    ? supr.colors.success
                    : supr.colors.brand,
                },
              ]}
            />
            <Text
              numberOfLines={1}
              style={{
                flexShrink: 1,
                color: supr.colors.text,
                fontSize: supr.typography.sizes.xs.fontSize,
                lineHeight: supr.typography.sizes.xs.lineHeight,
                fontWeight: supr.typography.weights.semibold,
              }}>
              {status.title}
            </Text>
            <Icon name="tune-variant" size={13} color={supr.colors.brand} />
          </Pressable>
        </View>

        <View style={[styles.actionsRow, {gap: supr.spacing[2]}]}>
          <SuprButton
            testID="home-new-chat"
            variant="primary"
            size="sm"
            shape="pill"
            disabled={isPreparing}
            onPress={openChat}
            icon={
              <Icon
                name="plus"
                size={16}
                color={supr.colors.brandForeground}
              />
            }>
            New chat
          </SuprButton>
          <SuprButton
            testID="home-capture"
            variant="secondary"
            size="sm"
            shape="pill"
            onPress={() => navigation.navigate(ROUTES.CAPTURE)}
            icon={
              <Icon
                name="microphone-outline"
                size={16}
                color={supr.colors.brand}
              />
            }>
            Voice
          </SuprButton>
          <SuprButton
            testID="home-connected-dots"
            variant="outline"
            size="sm"
            shape="pill"
            onPress={() => setDotsSheetVisible(true)}
            icon={
              <Icon
                name="hubspot"
                size={15}
                color={supr.colors.brand}
              />
            }>
            {totalDots > 0 ? `Connected Dots (${totalDots})` : 'Connected Dots'}
          </SuprButton>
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

      {/* Primary Content: Recent Conversations Directly Below Launch Bar */}
      <ThreadSection
        index={1}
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

      {/* Connected Dots Bottom Sheet */}
      <Sheet
        isVisible={dotsSheetVisible}
        onClose={() => setDotsSheetVisible(false)}
        title="Connected Dots"
        snapPoints={['75%', '92%']}>
        {dotsSheetVisible ? (
          <Sheet.ScrollView
            contentContainerStyle={[
              styles.sheetContent,
              {gap: supr.spacing[3]},
            ]}>
            <View style={styles.sheetHeaderRow}>
              <Text
                style={{
                  flex: 1,
                  color: supr.colors.textMuted,
                  fontSize: supr.typography.sizes.sm.fontSize,
                  lineHeight: supr.typography.sizes.sm.lineHeight,
                }}>
                Drop a quick thought, #tag, or @person task — auto-linked on
                your constellation.
              </Text>
              {activeTagFilter ? (
                <SuprChip selected onPress={() => setActiveTagFilter('')}>
                  {`${activeTagFilter} ×`}
                </SuprChip>
              ) : null}
            </View>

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
              <Sheet.TextInput
                testID="home-dot-input"
                accessibilityLabel="Drop a thought, #tag, or @task"
                placeholder="Drop a thought, #tag, or @task…"
                placeholderTextColor={supr.colors.textMuted}
                value={dotDraft}
                onChangeText={setDotDraft}
                onSubmitEditing={() => {
                  void handleCaptureDot();
                }}
                style={{
                  flex: 1,
                  height: supr.spacing[10],
                  paddingHorizontal: supr.spacing[3],
                  borderRadius: supr.radii.rounded,
                  borderWidth: supr.borderWidth.thin,
                  borderColor: supr.colors.border,
                  backgroundColor: supr.colors.surfaceRaised,
                  color: supr.colors.text,
                  fontSize: supr.typography.sizes.sm.fontSize,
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
          </Sheet.ScrollView>
        ) : null}
      </Sheet>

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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  launchBar: {
    overflow: 'hidden',
  },
  presenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  presencePill: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 9999,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  sheetContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
