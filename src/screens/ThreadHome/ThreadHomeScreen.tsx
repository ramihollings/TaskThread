import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {observer} from 'mobx-react';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';

import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {
  SuprButton,
  SuprCard,
  SuprChip,
  SuprInput,
  useSuprTheme,
} from '../../components/SuprSurface';
import {Sheet} from '../../components/Sheet';
import {
  DotsConstellationCanvas,
  MuseDotsOrbitalStage,
} from '../../components/ThreadPresenceDock';
import {
  ThreadCustomizationSheet,
  useThreadAvatarConfig,
  useThreadAvatarState,
} from '../../components/ThreadAvatar';
import {chatSessionStore, modelStore} from '../../store';
import {threadHubStore} from '../../store/ThreadHubStore';
import {workspaceStore} from '../../store/WorkspaceStore';
import {deepLinkStore} from '../../store/DeepLinkStore';
import {useMuseActivity} from './useMuseActivity';
import {formatTaskDueDate} from '../../services/workspace/taskDates';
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

  const [draft, setDraft] = useState('');
  const [dismissed, setDismissed] = useState<string[]>([]);
  const {meetings, tasks, error: activityError} = useMuseActivity();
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
    if (draft.trim()) {
      deepLinkStore.setPendingMessage(draft.trim() + '\n\n', 'prepend');
      setDraft('');
    }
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

  const [saving, setSaving] = useState(false);
  const handleCaptureDot = async () => {
    const trimmed = dotDraft.trim();
    if (!trimmed || saving) {
      return;
    }
    setSaving(true);
    try {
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
    } catch {
      setDotNotice(
        'Could not finish saving. Check Dots and Inbox before retrying.',
      );
    } finally {
      setSaving(false);
    }
  };

  const matchingDots = threadHubStore.searchThoughtDots(activeTagFilter);
  const visibleDots = matchingDots.slice(0, showAllDots ? 10 : 3);
  const totalDots = threadHubStore.dots.length;

  const next = tasks.find(task => task.dueAt !== null);
  const recording = meetings.find(
    m => !m.transcriptPath && (m.audioPaths.length || m.originalPath),
  );
  const suggestion = [
    pendingApprovals
      ? {
          key: 'approval-' + threadHubStore.activePendingActions[0].id,
          icon: 'shield-check-outline',
          title: 'Review a request',
          description: 'An action is waiting for your approval.',
          onPress: () => navigation.navigate(ROUTES.ACTIVITY),
        }
      : null,
    next
      ? {
          key: 'task-' + next.id + '-' + next.dueAt,
          icon: 'calendar-outline',
          title: next.title,
          description:
            'Due ' + formatTaskDueDate(next.dueAt) + ' · Review task',
          onPress: () =>
            navigation.navigate(ROUTES.PROJECTS, {taskId: next.id}),
        }
      : null,
    recording
      ? {
          key: 'audio-' + recording.id,
          icon: 'waveform',
          title: recording.title,
          description: 'Audio saved · Open to transcribe',
          onPress: () =>
            navigation.navigate(ROUTES.CAPTURE, {meetingId: recording.id}),
        }
      : null,
    !modelStore.engine && !modelStore.isContextLoading
      ? {
          key: 'setup',
          icon: 'cellphone',
          title: 'Set up chat',
          description: 'Choose a model to start getting replies.',
          onPress: () => navigation.navigate(ROUTES.MODELS),
        }
      : null,
  ].find(item => item && !dismissed.includes(item.key));

  return (
    <ThreadPage
      testID="thread-home"
      title="Task Thread"
      action={
        <View style={styles.row}>
          <Pressable
            testID="home-history"
            accessibilityRole="button"
            accessibilityLabel="History"
            style={styles.iconButton}
            onPress={() => navigation.openDrawer()}>
            <Icon name="history" size={23} color={supr.colors.text} />
          </Pressable>
          <Pressable
            testID="home-settings"
            accessibilityRole="button"
            accessibilityLabel="Settings"
            style={styles.iconButton}
            onPress={() => navigation.navigate(ROUTES.SETTINGS)}>
            <Icon
              name="account-circle-outline"
              size={25}
              color={supr.colors.text}
            />
          </Pressable>
        </View>
      }>
      <View style={styles.hero}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Personalize your Thread avatar"
          testID="home-presence-customize"
          onPress={() => setCustomizing(true)}>
          <MuseDotsOrbitalStage
            avatarSize={108}
            aiState={aiState}
            hasAttention={pendingApprovals > 0}
          />
        </Pressable>
        <Text
          accessibilityRole="header"
          style={{
            color: supr.colors.text,
            fontSize: supr.typography.sizes['2xl'].fontSize,
            fontWeight: supr.typography.weights.semibold,
            textAlign: 'center',
          }}>
          What’s on your mind?
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Choose a model"
          style={styles.readiness}
          onPress={() => navigation.navigate(ROUTES.MODELS)}>
          <Text style={{color: supr.colors.textMuted, textAlign: 'center'}}>
            {status.title}
            {modelStore.engine &&
            !modelStore.isContextLoading &&
            modelStore.activeModel?.name
              ? ' · ' + modelStore.activeModel.name
              : ''}
          </Text>
        </Pressable>
      </View>
      <SuprCard style={{gap: supr.spacing[2]}}>
        <SuprInput
          testID="home-draft"
          value={draft}
          onChangeText={setDraft}
          multiline
          accessibilityLabel="Chat draft"
          placeholder="Ask a question or start an idea…"
          inputStyle={styles.input}
        />
        <View style={styles.actionsRow}>
          <Pressable
            testID="home-capture"
            accessibilityLabel="Voice capture"
            accessibilityRole="button"
            onPress={() => navigation.navigate(ROUTES.CAPTURE)}
            style={styles.iconButton}>
            <Icon
              name="microphone-outline"
              size={23}
              color={supr.colors.text}
            />
          </Pressable>
          <SuprButton
            testID="home-connected-dots"
            variant="ghost"
            size="sm"
            onPress={() => setDotsSheetVisible(true)}>
            {totalDots ? 'Dots (' + totalDots + ')' : 'Dots'}
          </SuprButton>
          <View style={styles.spacer} />
          <SuprButton
            testID="home-new-chat"
            disabled={isPreparing}
            onPress={openChat}>
            {draft.trim() ? 'Continue in chat' : 'New chat'}
          </SuprButton>
        </View>
      </SuprCard>
      {suggestion ? (
        <View style={styles.row}>
          <View style={styles.spacer}>
            <WorkspaceLink
              testID="home-suggestion"
              title={suggestion.title}
              description={suggestion.description}
              icon={suggestion.icon}
              onPress={suggestion.onPress}
            />
          </View>
          <Pressable
            testID="dismiss-suggestion"
            accessibilityRole="button"
            accessibilityLabel="Dismiss suggestion"
            onPress={() =>
              setDismissed(previous => [...previous, suggestion.key])
            }
            style={styles.iconButton}>
            <Icon name="close" size={18} color={supr.colors.textMuted} />
          </Pressable>
        </View>
      ) : null}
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

      {error || activityError ? (
        <Text
          accessibilityRole="alert"
          style={{
            color: supr.colors.danger,
            fontSize: supr.typography.sizes.sm.fontSize,
            lineHeight: supr.typography.sizes.sm.lineHeight,
          }}>
          {error || activityError}
        </Text>
      ) : null}

      {recent.length ? (
        <ThreadSection title="Continue">
          {recent.map(session => (
            <WorkspaceLink
              key={session.id}
              testID={'home-conversation-' + session.id}
              title={session.title}
              icon={session.pinned ? 'pin-outline' : 'chat-outline'}
              disabled={isPreparing}
              description={new Date(session.date).toLocaleDateString()}
              onPress={() => {
                void openConversation(session.id);
              }}
            />
          ))}
        </ThreadSection>
      ) : null}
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
                Use a #tag to group thoughts. Commitments also become tasks in
                your Inbox.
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
                editable={!saving}
                value={dotDraft}
                onChangeText={setDotDraft}
                onSubmitEditing={() => {
                  void handleCaptureDot();
                }}
                style={{
                  flex: 1,
                  minHeight: 44,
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
                disabled={saving || !dotDraft.trim()}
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
  hero: {alignItems: 'center', gap: 4},
  readiness: {minHeight: 44, justifyContent: 'center'},
  input: {
    borderWidth: 0,
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    minHeight: 60,
    maxHeight: 160,
    textAlignVertical: 'top',
  },
  spacer: {flex: 1},
  iconButton: {
    minHeight: 48,
    minWidth: 48,
    alignItems: 'center',
    justifyContent: 'center',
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
