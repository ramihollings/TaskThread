import {SettingsButton} from '../../navigation/WorkspaceControls';
import {interests as notebook} from '../../services/interests/store';
import {PortraitDock} from '../../components/ThreadPresenceDock/PortraitDock';
import {usePendingApprovals} from '../../hooks/usePendingApprovals';
import React, {useEffect, useState} from 'react';
import {
  Pressable,
  Image,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {observer} from 'mobx-react';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';

import {ThreadPage} from '../../components/ThreadScaffold';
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
  AvatarStage,
} from '../../components/ThreadPresenceDock';
import {
  ThreadCustomizationSheet,
  useThreadAvatarConfig,
  useThreadAvatarState,
} from '../../components/ThreadAvatar';
import {chatSessionStore, modelStore, uiStore} from '../../store';
import {threadHubStore} from '../../store/ThreadHubStore';
import {workspaceStore} from '../../store/WorkspaceStore';
import {deepLinkStore} from '../../store/DeepLinkStore';
import {useThreadActivity} from './useThreadActivity';
import {
  formatTaskDeadline,
  parseReminder,
} from '../../services/workspace/parseReminder';
import {useNextReview, type Draft} from '../WorkspaceHome/privateDrafts';
import {AgreementEntry} from '../WorkspaceHome/Agreements';
import {DeviceDraftButton} from './DeviceDraftButton';
import {RecentChats} from './RecentChats';
import {ModelOrigin} from '../../utils/types';
import {ROUTES} from '../../utils/navigationConstants';
import {dailyBrief, followUpTask, taskTiming} from './homeState';

// Isolate high-frequency microphone and playback updates from the page and draft.
const HomeAvatar = observer(
  ({
    compact,
    hasAttention,
    nodes,
  }: {
    compact: boolean;
    hasAttention: boolean;
    nodes: number;
  }) => {
    const {aiState, audioAmplitude} = useThreadAvatarState();
    return (
      <AvatarStage
        avatarSize={compact ? 76 : 104}
        aiState={aiState}
        audioAmplitude={audioAmplitude}
        nodes={nodes}
        hasAttention={hasAttention}
      />
    );
  },
);

// Keep typing local so each keystroke doesn't sort activity or rebuild a brief.
const HomeComposer = observer(
  ({totalDots, onDots}: {totalDots: number; onDots: () => void}) => {
    const navigation = useNavigation<any>();
    const supr = useSuprTheme();
    const [draft, setDraft] = useState('');
    const [more, setMore] = useState(false);
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState('');
    const saveNote = async () => {
      setSaving(true);
      try {
        await notebook.capture(draft);
        setDraft(current => (current === draft ? '' : current));
        setFeedback('Saved in Projects → Notebook.');
      } catch {
        setFeedback('Could not save. Check the Notebook in Projects.');
      } finally {
        setSaving(false);
      }
    };
    const reminder = draft.trim() ? parseReminder(draft) : null;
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

    return (
      <SuprCard style={{gap: supr.spacing[2]}}>
        <SuprInput
          testID="home-draft"
          value={draft}
          onChangeText={value => {
            setDraft(value);
            setFeedback('');
          }}
          multiline
          accessibilityLabel="Recap or question"
          placeholder="Paste a brief, recap a conversation or ask a question…"
          inputStyle={styles.input}
        />
        {feedback ? (
          <Text
            accessibilityLiveRegion="polite"
            style={{color: supr.colors.textMuted}}>
            {feedback}
          </Text>
        ) : null}
        {draft.trim().length > 2000 ? (
          <Text style={{color: supr.colors.textMuted}}>
            Recaps can use up to 2,000 characters. Chat can use the full text.
          </Text>
        ) : null}
        {reminder?.title ? (
          <WorkspaceLink
            testID="review-reminder"
            title="Review reminder"
            icon="bell-outline"
            description={formatTaskDeadline(
              reminder.startsAt ?? reminder.dueAt,
            )}
            onPress={() =>
              navigation.navigate(ROUTES.PROJECTS, {
                createTask: true,
                taskTitle: draft.trim(),
              })
            }
          />
        ) : null}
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
          <Pressable
            testID="home-more"
            accessibilityLabel="More capture options"
            accessibilityRole="button"
            accessibilityState={{expanded: more}}
            onPress={() => setMore(!more)}
            style={styles.iconButton}>
            <Icon
              name={more ? 'chevron-up' : 'dots-horizontal'}
              size={22}
              color={supr.colors.text}
            />
          </Pressable>
          <View style={styles.spacer} />
          <SuprButton
            testID="home-new-chat"
            variant="ghost"
            disabled={chatSessionStore.isPreparing}
            onPress={openChat}>
            Chat
          </SuprButton>
          <AgreementEntry initial={draft.trim()} />
        </View>
        {more && (
          <View style={styles.actionsRow}>
            {draft.trim() && draft.trim().length <= 4000 ? (
              <SuprButton
                size="sm"
                variant="ghost"
                disabled={saving}
                onPress={saveNote}>
                Save to Notebook
              </SuprButton>
            ) : null}
            <SuprButton
              testID="home-connected-dots"
              variant="ghost"
              size="sm"
              onPress={onDots}>
              {totalDots ? 'Dots (' + totalDots + ')' : 'Dots'}
            </SuprButton>
            <DeviceDraftButton
              draft={draft}
              onUse={text =>
                setDraft(current => (current ? current + '\n\n' + text : text))
              }
            />
          </View>
        )}
      </SuprCard>
    );
  },
);

export const ThreadHomeScreen: React.FC<{
  route?: {params?: {section?: string}};
}> = observer(({route}) => {
  const supr = useSuprTheme();
  const navigation = useNavigation<any>();
  const {config, updateConfig} = useThreadAvatarConfig();
  const profile = threadHubStore.user?.uid;
  const pendingReview = useNextReview(profile);
  const [resuming, resume] = useState<{uid: string; draft: Draft}>();
  useEffect(() => {
    resume(undefined);
  }, [profile]);
  const [showSample, setShowSample] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [dotsSheetVisible, setDotsSheetVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const section = route?.params?.section;
  useEffect(() => {
    if (section !== 'dots') return;
    setDotsSheetVisible(true);
    navigation.setParams({section: undefined});
  }, [navigation, section]);
  const [dotDraft, setDotDraft] = useState('');
  const [activeTagFilter, setActiveTagFilter] = useState('');
  const [dotLimit, setDotLimit] = useState(3);
  const [search, setSearch] = useState('');
  const {height, fontScale} = useWindowDimensions();
  const compact = height < 700 || fontScale > 1.3;
  const filterTag = (tag: string) => {
    setActiveTagFilter(tag);
    setDotLimit(3);
  };
  const [dotNotice, setDotNotice] = useState<string | null>(null);

  const day = new Date().toDateString();
  const dismissed =
    uiStore.homeDismissals?.day === day ? uiStore.homeDismissals.keys : [];
  const {meetings, tasks, error: activityError} = useThreadActivity(true);
  const isPreparing = chatSessionStore.isPreparing;
  const approvals = usePendingApprovals();
  const pendingApprovals = approvals.length;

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

  const results = dotsSheetVisible
    ? threadHubStore.searchThoughtDots(search)
    : [];
  const matchingDots = activeTagFilter
    ? results.filter(dot =>
        dot.tags.some(
          tag =>
            tag.replace(/^#/, '').toLowerCase() ===
            activeTagFilter.slice(1).toLowerCase(),
        ),
      )
    : results;
  const visibleDots = matchingDots.slice(0, dotLimit);
  const totalDots = threadHubStore.dots.length;

  const next = followUpTask(tasks, dismissed);
  const recording = meetings.find(
    m => !m.transcriptPath && (m.audioPaths.length || m.originalPath),
  );
  const timing = next?.dueAt != null ? taskTiming(next.dueAt) : null;
  const taskSuggestion = next
    ? {
        key: next.key,
        icon: 'calendar-outline',
        title: next.title,
        description: timing
          ? timing + ' · ' + formatTaskDeadline(next.dueAt) + ' · Review task'
          : next.status === 'doing'
            ? 'Still in progress · Pick up where you left off'
            : 'Still on your list · Pick a date or mark it done',
        onPress: () => navigation.navigate(ROUTES.PROJECTS, {taskId: next.id}),
      }
    : null;
  const brief = activityError
    ? null
    : dailyBrief(
        threadHubStore.wakes ?? [],
        tasks,
        workspaceStore.tasks ?? [],
        uiStore.localBriefings,
      );
  const priorities = [
    pendingApprovals
      ? {
          key: 'approval-' + approvals[0].id,
          icon: 'shield-check-outline',
          title: 'Review a request',
          description: 'An action is waiting for your approval.',
          onPress: () => navigation.navigate(ROUTES.ACTIVITY),
        }
      : null,
    pendingReview && profile
      ? {
          key: 'review-' + pendingReview.id,
          icon: 'clipboard-check-outline',
          title: pendingReview.terms.split('\n')[0],
          description:
            pendingReview.check &&
            pendingReview.check.terms === pendingReview.terms.trim()
              ? 'Open findings · Draft a follow-up'
              : 'Private recap · Check what arrived',
          onPress: () => resume({uid: profile, draft: pendingReview}),
        }
      : null,
    brief
      ? {
          ...brief,
          icon: brief.evening ? 'weather-sunset-down' : 'weather-sunset-up',
          onPress: () =>
            navigation.navigate(
              ROUTES.PROJECTS,
              brief.taskId ? {taskId: brief.taskId} : undefined,
            ),
        }
      : null,
    timing !== 'Upcoming' ? taskSuggestion : null,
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
    timing === 'Upcoming' ? taskSuggestion : null,
  ];
  const suggestion = priorities.find(
    item => item && !dismissed.includes(item.key),
  );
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
          <SettingsButton testID="home-settings" />
        </View>
      }>
      <View style={styles.hero}>
        <PortraitDock
          size={compact ? 76 : 104}
          motion={config.motionSpeed !== 0}
          onPress={() => setCustomizing(true)}>
          <HomeAvatar
            compact={compact}
            hasAttention={pendingApprovals > 0}
            nodes={
              threadHubStore.dots.length +
              workspaceStore.tasks.filter(t => t.status !== 'done').length
            }
          />
        </PortraitDock>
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
        <Text style={[styles.subhead, {color: supr.colors.textMuted}]}>
          {modelStore.activeModel?.origin === ModelOrigin.REMOTE
            ? 'Recaps start privately · Chat uses cloud AI'
            : 'Save an idea, check a delivery or plan your day.'}
        </Text>
        {modelStore.isContextLoading ? (
          <Text style={{color: supr.colors.textMuted}}>Getting ready</Text>
        ) : null}
      </View>
      <HomeComposer
        totalDots={totalDots}
        onDots={() => setDotsSheetVisible(true)}
      />
      <Pressable
        testID="home-sample"
        accessibilityRole="button"
        accessibilityLabel="Try a sample review"
        accessibilityHint="Compare ten seconds of client feedback with a delivered design. No sign-in needed."
        onPress={() => setShowSample(true)}
        style={({pressed}) => [
          styles.spotlight,
          {
            borderColor: supr.colors.border,
            backgroundColor: pressed
              ? supr.colors.surfaceRaised
              : supr.colors.surface,
          },
        ]}>
        <View style={styles.preview}>
          <Image
            source={require('../../../firebase/hosting/public/demo/poster-A.jpg')}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
          <View style={styles.play}>
            <Icon name="play" size={22} color="#ffffff" />
          </View>
        </View>
        <View style={styles.spotlightText}>
          <Text style={[styles.eyebrow, {color: supr.colors.brand}]}>
            SAVED ASTRA REVIEW · 0:10
          </Text>
          <Text style={[styles.cta, {color: supr.colors.text}]}>
            Try a sample review
          </Text>
          <Text style={{color: supr.colors.textMuted}}>
            Check a design video or a fence invoice. No setup needed.
          </Text>
        </View>
      </Pressable>
      <View style={[styles.actionsRow, styles.center]}>
        <AgreementEntry compact />
        {!modelStore.isContextLoading &&
          !modelStore.availableModels?.length && (
            <SuprButton
              size="sm"
              variant="ghost"
              onPress={() => navigation.navigate(ROUTES.MODELS)}>
              Set up chat
            </SuprButton>
          )}
      </View>
      {resuming && resuming.uid === profile && (
        <AgreementEntry
          resume={resuming.draft}
          onClose={() => resume(undefined)}
        />
      )}
      {showSample && (
        <AgreementEntry sample onClose={() => setShowSample(false)} />
      )}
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
            accessibilityHint="Hide until tomorrow"
            onPress={() => uiStore.dismissHome(day, suggestion.key)}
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

      <RecentChats home onError={setError} />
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
                <SuprChip selected onPress={() => filterTag('')}>
                  {`${activeTagFilter} ×`}
                </SuprChip>
              ) : null}
            </View>

            {totalDots > 3 ? (
              <Sheet.TextInput
                testID="dot-search"
                accessibilityLabel="Search thoughts"
                value={search}
                onChangeText={text => {
                  setSearch(text);
                  setDotLimit(3);
                }}
                placeholder="Search thoughts, tags or people"
                placeholderTextColor={supr.colors.textMuted}
                style={[
                  styles.search,
                  {
                    color: supr.colors.text,
                    backgroundColor: supr.colors.surfaceRaised,
                  },
                ]}
              />
            ) : null}
            {(search.trim() || activeTagFilter) && !matchingDots.length ? (
              <Text style={{color: supr.colors.textMuted}}>
                No matching thoughts.
              </Text>
            ) : null}
            <DotsConstellationCanvas
              dots={threadHubStore.dots}
              activeTag={activeTagFilter}
              onSelectTag={filterTag}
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
                      selectable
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
                    testID="dots-more"
                    onPress={() =>
                      setDotLimit(limit =>
                        limit >= matchingDots.length ? 3 : limit + 10,
                      )
                    }>
                    {dotLimit >= matchingDots.length
                      ? 'Show fewer dots'
                      : `Show more (${matchingDots.length - dotLimit} left)`}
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
  search: {minHeight: 48, paddingHorizontal: 12, borderRadius: 12},
  center: {justifyContent: 'center'},
  subhead: {textAlign: 'center'},
  hero: {alignItems: 'center', gap: 4},
  spotlight: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    padding: 12,
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  spotlightText: {flex: 1, gap: 4},
  preview: {
    width: '27%',
    aspectRatio: 1.08,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  play: {backgroundColor: '#0b1422cc', borderRadius: 24, padding: 6},
  eyebrow: {fontWeight: '700', fontSize: 11, letterSpacing: 0.5},
  cta: {fontSize: 18, fontWeight: '700', letterSpacing: -0.4},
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
