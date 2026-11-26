import React, {useEffect, useState} from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {Button, Chip, TextInput} from 'react-native-paper';
import {useNavigation} from '@react-navigation/native';
import {observer} from 'mobx-react';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Animated from 'react-native-reanimated';

import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {
  SuprButton,
  SuprCard,
  useSuprTheme,
} from '../../components/SuprSurface';
import {
  ThreadAvatar,
  ThreadCustomizationSheet,
  useThreadAvatarConfig,
  useThreadAvatarState,
} from '../../components/ThreadAvatar';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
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

  const cobaltAvatarConfig = {
    ...config,
    baseColor:
      config.baseColor === '#FFE5B4' ? supr.colors.brand : config.baseColor,
  };

  return (
    <ThreadPage
      testID="thread-home"
      eyebrow="Supr Workspace · Task Thread"
      title="A thought starts here."
      description="Talk it through. Connect every #tag Dot. Ship finished work."
      action={
        <Button
          testID="home-history"
          mode="text"
          textColor={supr.colors.brand}
          icon="history"
          onPress={() => navigation.openDrawer()}>
          History
        </Button>
      }>
      {/* Supr UI Black + Cobalt Luminous Hero Stage */}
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
          },
        ]}>
        <Image
          source={COBALT_AURORA}
          resizeMode="cover"
          style={[
            styles.heroBackdrop,
            {opacity: supr.mode === 'dark' ? 0.36 : 0.08},
          ]}
        />
        <View
          style={[
            styles.avatarStage,
            {
              backgroundColor:
                supr.mode === 'dark'
                  ? 'rgba(10, 10, 10, 0.78)'
                  : 'rgba(255, 255, 255, 0.88)',
              borderColor: supr.colors.border,
              borderWidth: supr.borderWidth.thin,
            },
          ]}>
          <View
            pointerEvents="none"
            style={[styles.orbit, {borderColor: supr.colors.cobaltGlowLine}]}
          />
          <ThreadAvatar
            size={wide ? 212 : 188}
            config={cobaltAvatarConfig}
            aiState={aiState}
            onPress={() => setCustomizing(true)}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Personalize your Thread"
            onPress={() => setCustomizing(true)}
            style={styles.personalize}>
            <Icon name="tune-variant" size={15} color={supr.colors.brand} />
            <Text style={[styles.smallText, {color: supr.colors.textMuted}]}>
              Make it yours
            </Text>
          </Pressable>
        </View>

        <View style={styles.invitation}>
          <Text style={[styles.heroTitle, {color: supr.colors.text}]}>
            {'Your Thread,\nat your pace.'}
          </Text>
          <View style={styles.statusRow}>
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
            <Text style={[styles.statusTitle, {color: supr.colors.text}]}>
              {status.title}
            </Text>
          </View>
          <Text style={[styles.body, {color: supr.colors.textMuted}]}>
            {status.detail}
          </Text>
          <View style={styles.heroActions}>
            <SuprButton
              testID="home-new-chat"
              variant="primary"
              size="lg"
              disabled={isPreparing}
              onPress={openChat}
              icon={
                <Icon
                  name="plus"
                  size={18}
                  color={supr.colors.brandForeground}
                />
              }>
              Start a chat
            </SuprButton>
            <SuprButton
              testID="home-dictate"
              variant="outline"
              size="lg"
              onPress={() => navigation.navigate(ROUTES.CHAT)}
              icon={
                <Icon
                  name="microphone-outline"
                  size={18}
                  color={supr.colors.text}
                />
              }>
              Dictate in chat
            </SuprButton>
          </View>
          <Text style={[styles.hint, {color: supr.colors.textMuted}]}>
            Use the microphone in chat to turn your voice into editable text.
          </Text>
        </View>
      </Animated.View>

      {isPreparing ? (
        <Text
          testID="home-chat-preparing"
          accessible
          accessibilityLiveRegion="polite"
          style={[styles.body, {color: supr.colors.textMuted}]}>
          Preparing your message. You can switch conversations when it is ready.
        </Text>
      ) : null}

      {error ? (
        <Text
          accessibilityRole="alert"
          style={[styles.body, {color: supr.colors.danger}]}>
          {error}
        </Text>
      ) : null}

      {/* Today's Pulse & Muse / Dots Spatial Canvas */}
      <ThreadSection
        index={1}
        title="Today’s Pulse & Connected Dots"
        description={
          threadHubStore.getTodayPulse(
            workspaceStore.tasks
              .filter(t => t.status !== 'done')
              .map(t => t.title),
          ).headline
        }>
        {(() => {
          const openTitles = workspaceStore.tasks
            .filter(t => t.status !== 'done')
            .map(t => t.title);
          const pulse = threadHubStore.getTodayPulse(openTitles);
          const visibleDots = threadHubStore
            .searchThoughtDots(activeTagFilter)
            .slice(0, 6);
          return (
            <View style={{gap: 12}}>
              {pulse.bullets.map((bullet, idx) => (
                <Text
                  key={idx}
                  style={[styles.body, {color: supr.colors.textMuted}]}>
                  • {bullet}
                </Text>
              ))}
              <View style={styles.heroActions}>
                <TextInput
                  mode="outlined"
                  dense
                  placeholder="Drop a quick thought, #tag, or @person commitment…"
                  value={dotDraft}
                  onChangeText={setDotDraft}
                  outlineColor={supr.colors.border}
                  activeOutlineColor={supr.colors.brand}
                  textColor={supr.colors.text}
                  style={{
                    flex: 1,
                    minWidth: 220,
                    backgroundColor: supr.colors.surfaceRaised,
                  }}
                  testID="home-dot-input"
                />
                <SuprButton
                  testID="home-dot-capture"
                  variant="primary"
                  size="md"
                  disabled={!dotDraft.trim()}
                  onPress={() => {
                    void (async () => {
                      const dot =
                        await threadHubStore.captureThoughtDot(dotDraft);
                      setDotDraft('');
                      if (dot.intent === 'commitment') {
                        await workspaceStore.addTask({
                          title: dot.text.slice(0, 200),
                        });
                        setDotNotice(
                          `Connected Dot (${dot.tags.map(t => `#${t}`).join(' ')}) & added commitment to Inbox tasks.`,
                        );
                      } else {
                        setDotNotice(
                          `Connected Dot to “${dot.canvasPosition.cluster}” canvas (${dot.linkedDotIds.length} links).`,
                        );
                      }
                    })();
                  }}>
                  Connect Dot
                </SuprButton>
              </View>
              {dotNotice ? (
                <Text style={[styles.smallText, {color: supr.colors.brand}]}>
                  {dotNotice}
                </Text>
              ) : null}
              {pulse.topTags.length > 0 && (
                <View style={styles.heroActions}>
                  <Chip
                    selected={!activeTagFilter}
                    onPress={() => setActiveTagFilter('')}>
                    All Canvas
                  </Chip>
                  {pulse.topTags.map(tag => (
                    <Chip
                      key={tag}
                      selected={activeTagFilter === tag}
                      onPress={() =>
                        setActiveTagFilter(cur => (cur === tag ? '' : tag))
                      }>
                      {tag}
                    </Chip>
                  ))}
                </View>
              )}
              {visibleDots.map(dot => (
                <SuprCard key={dot.id} raised>
                  <Text
                    style={{
                      color: supr.colors.text,
                      fontSize: supr.typography.sizes.base.fontSize,
                      lineHeight: supr.typography.sizes.base.lineHeight,
                      fontWeight: supr.typography.weights.medium,
                    }}>
                    {dot.text}
                  </Text>
                  <Text
                    style={[styles.smallText, {color: supr.colors.textMuted}]}>
                    {dot.intent.toUpperCase()} · Canvas:{' '}
                    {dot.canvasPosition.cluster} ·{' '}
                    {dot.tags.map(t => `#${t}`).join(' ')}
                    {dot.linkedDotIds.length > 0
                      ? ` · ${dot.linkedDotIds.length} connected`
                      : ''}
                  </Text>
                </SuprCard>
              ))}
            </View>
          );
        })()}
      </ThreadSection>

      <ThreadSection
        index={2}
        title="Pick up a conversation"
        trailing={
          <Button
            mode="text"
            textColor={supr.colors.brand}
            onPress={() => navigation.openDrawer()}>
            View all
          </Button>
        }>
        {recent.length ? (
          recent.map(session => (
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
              style={({pressed}) => [
                styles.conversation,
                {
                  borderColor: supr.colors.border,
                  backgroundColor: pressed
                    ? supr.colors.surfaceRaised
                    : 'transparent',
                  opacity: isPreparing ? 0.5 : 1,
                },
              ]}>
              <View
                style={[
                  styles.conversationIcon,
                  {
                    backgroundColor: supr.colors.surfaceRaised,
                    borderColor: supr.colors.border,
                    borderWidth: supr.borderWidth.thin,
                  },
                ]}>
                <Icon
                  name={session.pinned ? 'pin-outline' : 'chat-outline'}
                  size={18}
                  color={supr.colors.brand}
                />
              </View>
              <View style={styles.conversationCopy}>
                <Text
                  numberOfLines={2}
                  style={[styles.conversationTitle, {color: supr.colors.text}]}>
                  {session.title}
                </Text>
                <Text style={[styles.smallText, {color: supr.colors.textMuted}]}>
                  Continue your conversation
                </Text>
              </View>
              <Icon
                name="arrow-right"
                size={18}
                color={supr.colors.textMuted}
              />
            </Pressable>
          ))
        ) : (
          <Text style={[styles.body, {color: supr.colors.textMuted}]}>
            Your next conversation will be waiting here when you return.
          </Text>
        )}
      </ThreadSection>

      <View style={styles.links}>
        <WorkspaceLink
          title="Capture a meeting"
          label="Whisper & transcripts"
          icon="microphone-outline"
          description="Record or import audio, then work with a saved transcript."
          testID="home-capture"
          onPress={() => navigation.navigate(ROUTES.CAPTURE)}
        />
        <WorkspaceLink
          title="Find your next step"
          label="Projects · Spaces · Routines"
          icon="view-dashboard-outline"
          description="Explore patterns, collaborative spaces, memories and routines."
          testID="home-workspace"
          onPress={() => navigation.navigate(ROUTES.WORKSPACE)}
        />
      </View>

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
    padding: 20,
    gap: 20,
  },
  heroWide: {flexDirection: 'row', alignItems: 'center', gap: 32},
  heroBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  avatarStage: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 248,
    borderRadius: 16,
    paddingTop: 16,
    paddingBottom: 12,
    overflow: 'hidden',
  },
  orbit: {
    position: 'absolute',
    width: 204,
    height: 204,
    borderRadius: 102,
    borderWidth: 1,
  },
  personalize: {
    minHeight: 40,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  invitation: {flex: 1, minWidth: 220, gap: 12},
  heroTitle: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  statusRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  statusDot: {height: 8, width: 8, borderRadius: 4},
  statusTitle: {fontSize: 14, lineHeight: 20, fontWeight: '600', flexShrink: 1},
  body: {fontSize: 14, lineHeight: 20},
  hint: {fontSize: 12, lineHeight: 16, maxWidth: 400},
  smallText: {fontSize: 12, lineHeight: 16},
  heroActions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center'},
  conversation: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderTopWidth: 1,
    minHeight: 60,
  },
  conversationIcon: {
    height: 36,
    width: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  conversationCopy: {flex: 1, gap: 2},
  conversationTitle: {fontSize: 16, lineHeight: 24, fontWeight: '500'},
  links: {flexDirection: 'row', flexWrap: 'wrap', gap: 12},
});
