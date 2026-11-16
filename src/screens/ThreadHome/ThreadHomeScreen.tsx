import React, {useEffect, useState} from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {Button} from 'react-native-paper';
import {useNavigation} from '@react-navigation/native';
import {observer} from 'mobx-react';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import {useTheme} from '../../hooks';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {
  ThreadAvatar,
  ThreadCustomizationSheet,
  useThreadAvatarConfig,
  useThreadAvatarState,
} from '../../components/ThreadAvatar';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {chatSessionStore, modelStore} from '../../store';
import {ModelOrigin} from '../../utils/types';
import {ROUTES} from '../../utils/navigationConstants';
import {describeReadiness, recentConversations} from './homeState';

export const ThreadHomeScreen: React.FC = observer(() => {
  const theme = useTheme();
  const navigation = useNavigation<any>();
  const {width} = useWindowDimensions();
  const wide = width >= 720;
  const {config, updateConfig} = useThreadAvatarConfig();
  const {aiState} = useThreadAvatarState();
  const [customizing, setCustomizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    chatSessionStore
      .loadSessionList()
      .catch(() =>
        setError(
          'Conversation history could not be loaded. Try opening History again.',
        ),
      );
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
  return (
    <ThreadPage
      testID="thread-home"
      eyebrow="Your personal space"
      title="A thought starts here."
      description="Talk it through. Make something useful. Keep what matters."
      action={
        <Button
          testID="home-history"
          mode="text"
          icon="history"
          onPress={() => navigation.openDrawer()}>
          History
        </Button>
      }>
      <View style={[styles.hero, wide && styles.heroWide]}>
        <View
          style={[styles.avatarStage, {backgroundColor: theme.colors.surface}]}>
          <View
            pointerEvents="none"
            style={[styles.orbit, {borderColor: theme.colors.outlineVariant}]}
          />
          <ThreadAvatar
            size={wide ? 228 : 204}
            config={config}
            aiState={aiState}
            onPress={() => setCustomizing(true)}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Personalize your Thread"
            onPress={() => setCustomizing(true)}
            style={styles.personalize}>
            <Icon
              name="tune-variant"
              size={16}
              color={theme.colors.onSurfaceVariant}
            />
            <Text
              style={[
                styles.smallText,
                {color: theme.colors.onSurfaceVariant},
              ]}>
              Make it yours
            </Text>
          </Pressable>
        </View>
        <View style={styles.invitation}>
          <Text style={[styles.heroTitle, {color: theme.colors.onBackground}]}>
            {'Your Thread,\nat your pace.'}
          </Text>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: modelStore.engine
                    ? theme.colors.primary
                    : theme.colors.onSurfaceVariant,
                },
              ]}
            />
            <Text
              style={[styles.statusTitle, {color: theme.colors.onBackground}]}>
              {status.title}
            </Text>
          </View>
          <Text style={[styles.body, {color: theme.colors.onSurfaceVariant}]}>
            {status.detail}
          </Text>
          <View style={styles.heroActions}>
            <Button
              testID="home-new-chat"
              disabled={isPreparing}
              accessibilityState={{disabled: isPreparing, busy: isPreparing}}
              mode="contained"
              icon="plus"
              onPress={openChat}
              contentStyle={styles.buttonContent}>
              Start a chat
            </Button>
            <Button
              testID="home-dictate"
              mode="outlined"
              icon="microphone-outline"
              onPress={() => navigation.navigate(ROUTES.CHAT)}
              contentStyle={styles.buttonContent}>
              Dictate in chat
            </Button>
          </View>
          <Text style={[styles.hint, {color: theme.colors.onSurfaceVariant}]}>
            Use the microphone in chat to turn your voice into editable text.
          </Text>
        </View>
      </View>
      {isPreparing ? (
        <Text
          testID="home-chat-preparing"
          accessible
          accessibilityLiveRegion="polite"
          style={[styles.body, {color: theme.colors.onSurfaceVariant}]}>
          Preparing your message. You can switch conversations when it is ready.
        </Text>
      ) : null}
      {error ? (
        <Text
          accessibilityRole="alert"
          style={[styles.body, {color: theme.colors.error}]}>
          {error}
        </Text>
      ) : null}
      <ThreadSection
        title="Pick up a conversation"
        trailing={
          <Button mode="text" onPress={() => navigation.openDrawer()}>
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
                  borderColor: theme.colors.outlineVariant,
                  opacity: isPreparing ? 0.5 : pressed ? 0.7 : 1,
                },
              ]}>
              <View
                style={[
                  styles.conversationIcon,
                  {backgroundColor: theme.colors.secondaryContainer},
                ]}>
                <Icon
                  name={session.pinned ? 'pin-outline' : 'chat-outline'}
                  size={20}
                  color={theme.colors.onSecondaryContainer}
                />
              </View>
              <View style={styles.conversationCopy}>
                <Text
                  numberOfLines={2}
                  style={[
                    styles.conversationTitle,
                    {color: theme.colors.onSurface},
                  ]}>
                  {session.title}
                </Text>
                <Text
                  style={[
                    styles.smallText,
                    {color: theme.colors.onSurfaceVariant},
                  ]}>
                  Continue your conversation
                </Text>
              </View>
              <Icon
                name="arrow-right"
                size={20}
                color={theme.colors.onSurfaceVariant}
              />
            </Pressable>
          ))
        ) : (
          <Text style={[styles.body, {color: theme.colors.onSurfaceVariant}]}>
            Your next conversation will be waiting here when you return.
          </Text>
        )}
      </ThreadSection>
      <View style={styles.links}>
        <WorkspaceLink
          title="Capture a meeting"
          label="Leave room to listen"
          icon="microphone-outline"
          description="Record or import audio, then work with a saved transcript."
          testID="home-capture"
          onPress={() => navigation.navigate(ROUTES.CAPTURE)}
        />
        <WorkspaceLink
          title="Find your next step"
          label="From thinking to doing"
          icon="view-dashboard-outline"
          description="Explore patterns, personal spaces, memories and routines."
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
  hero: {gap: 28, paddingBottom: 20},
  heroWide: {flexDirection: 'row', alignItems: 'center', gap: 40},
  avatarStage: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 272,
    borderRadius: 36,
    paddingTop: 20,
    paddingBottom: 16,
    overflow: 'hidden',
  },
  orbit: {
    position: 'absolute',
    width: 228,
    height: 228,
    borderRadius: 114,
    borderWidth: StyleSheet.hairlineWidth,
    opacity: 0.4,
  },
  personalize: {
    minHeight: 44,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  invitation: {flex: 1, minWidth: 220, gap: 14},
  heroTitle: {
    fontSize: 32,
    lineHeight: 40,
    fontWeight: '500',
    letterSpacing: -0.7,
  },
  statusRow: {flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4},
  statusDot: {height: 6, width: 6, borderRadius: 3},
  statusTitle: {fontSize: 14, lineHeight: 22, fontWeight: '600', flexShrink: 1},
  body: {fontSize: 15, lineHeight: 24},
  hint: {fontSize: 12, lineHeight: 18, maxWidth: 400},
  smallText: {fontSize: 12, lineHeight: 18},
  heroActions: {flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8},
  buttonContent: {minHeight: 48},
  conversation: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    minHeight: 70,
  },
  conversationIcon: {
    height: 42,
    width: 42,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  conversationCopy: {flex: 1, gap: 4},
  conversationTitle: {fontSize: 16, lineHeight: 24, fontWeight: '500'},
  links: {flexDirection: 'row', flexWrap: 'wrap', gap: 16},
});
