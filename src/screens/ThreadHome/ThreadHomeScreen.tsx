import {SettingsButton} from '../../navigation/WorkspaceControls';
import {interests as notebook} from '../../services/interests/store';
import {PortraitDock} from '../../components/ThreadPresenceDock/PortraitDock';
import {usePendingApprovals} from '../../hooks/usePendingApprovals';
import React, {useEffect, useState, useSyncExternalStore} from 'react';
import {useScreenVisible} from '../../hooks/useScreenVisible';
import {
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../../services/privacy/contentPolicy';
import {
  Pressable,
  Keyboard,
  StyleSheet,
  Text,
  type TextInput,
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
import {savedInsight} from '../../services/notebook/curate';
import {Connections} from '../Connections';
import {DiscoverySheet, matchSummary} from './DiscoverySheet';
import {KnowledgeMap} from './KnowledgeMap';
import {PrivateRecall} from './PrivateRecall';
import {workspaceSyncStore} from '../../store/WorkspaceSyncStore';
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

// Suggest a single connection after a deliberate save. Recompute on edits,
// including writes from another linked phone. Never surface assistant memories.
const SavedConnection = observer(
  ({
    id,
    onAsk,
    onDraft,
  }: {
    id: string;
    onAsk: (topic: string) => void;
    onDraft: (text: string) => void;
  }) => {
    const navigation = useNavigation<any>();
    const {colors} = useSuprTheme();
    const notes = notebook.data.notes;
    const note = notes.find(n => n.id === id);
    if (!note) return null;
    const {hit, connection, query, ambiguous, prompt} = savedInsight(
      note,
      notes,
    );
    const open = (reviewId: string) =>
      navigation.navigate(ROUTES.WORKSPACE, {section: 'notebook', reviewId});
    if (prompt)
      return (
        <WorkspaceLink
          icon="note-edit-outline"
          title={prompt.question}
          description={'Start a second note · ' + prompt.draft + '…'}
          onPress={() => onDraft(prompt.draft)}
        />
      );
    if (ambiguous && query && query.length <= 40)
      return (
        <WorkspaceLink
          icon="help-circle-outline"
          title={'Which “' + query + '” note is current?'}
          description="I found more than one match. Review them together."
          onPress={() => onAsk(query)}
        />
      );
    if (connection && hit)
      return (
        <View style={styles.insight} accessibilityLiveRegion="polite">
          <Text style={[styles.finding, {color: colors.text}]}>
            {connection.headline}
          </Text>
          <Text style={{color: colors.text}}>{connection.suggestion}</Text>
          <Text style={{color: colors.textMuted}}>{connection.assumption}</Text>
          {[{id: note.id, title: note.text}, hit.entry].map(
            ({id: sourceId, title}) => (
              <WorkspaceLink
                key={sourceId}
                title={title}
                description={sourceId === id ? 'Just saved' : 'Earlier note'}
                icon="note-text-outline"
                onPress={() => open(sourceId)}
              />
            ),
          )}
          <SuprButton
            size="sm"
            variant="secondary"
            onPress={() =>
              navigation.navigate(ROUTES.PROJECTS, {
                createTask: true,
                projectId: null,
                taskTitle: connection.suggestion + ' · ' + connection.topic,
              })
            }>
            Draft task
          </SuprButton>
        </View>
      );
    if (hit)
      return (
        <WorkspaceLink
          icon="link-variant"
          title={hit.entry.title}
          description={'Related note · ' + hit.why}
          onPress={() => open(hit.entry.id)}
        />
      );
    return query && query.length <= 40 ? (
      <WorkspaceLink
        title={'Find more about “' + query + '”'}
        description="Look through my personal sources on this device"
        icon="magnify"
        onPress={() => onAsk(query)}
      />
    ) : (
      <WorkspaceLink
        title="Open saved note"
        description="Review or edit this thought"
        icon="note-text-outline"
        onPress={() => open(id)}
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
    const inputRef = React.useRef<TextInput>(null);
    const [connections, showConnections] = useState(false);
    const [more, setMore] = useState(false);
    const [asking, ask] = useState(false);
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState('');
    const [savedId, setSavedId] = useState('');
    const text = draft.trim();
    const syncs =
      workspaceSyncStore.enabled &&
      workspaceSyncStore.includeInterests &&
      workspaceSyncStore.owner === threadHubStore.user?.uid;
    const edit = (value: string) => {
      setDraft(value);
      setFeedback('');
      setSavedId('');
      ask(false);
    };
    const saveNote = async () => {
      setSaving(true);
      try {
        const id = await notebook.capture(draft);
        Keyboard.dismiss();
        setSavedId(id);
        setDraft(current => (current === draft ? '' : current));
        setFeedback(
          syncs
            ? 'Saved in Notebook · Firebase sync enabled.'
            : 'Saved in Notebook on this device.',
        );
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
        edit('');
      }
      navigation.navigate(ROUTES.CHAT);
    };

    return (
      <>
        <SuprCard style={{gap: supr.spacing[2]}}>
          <SuprInput
            testID="home-draft"
            inputRef={inputRef}
            value={draft}
            editable={!saving}
            onChangeText={edit}
            multiline
            accessibilityLabel="Note or question"
            placeholder="Save a thought, paste a link or ask a question…"
            inputStyle={styles.input}
          />

          {feedback ? (
            <Text
              accessibilityLiveRegion="polite"
              style={{color: supr.colors.textMuted}}>
              {feedback}
            </Text>
          ) : null}
          {!text && savedId && (
            <SavedConnection
              id={savedId}
              onDraft={value => {
                setMore(false);
                edit(value);
                inputRef.current?.focus();
              }}
              onAsk={q => {
                edit(q);
                setMore(false);
                ask(true);
              }}
            />
          )}
          {text.length > 4000 || (more && text.length > 2000) ? (
            <Text style={{color: supr.colors.textMuted}}>
              Notes hold up to 4,000 characters and recaps up to 2,000.
            </Text>
          ) : null}
          {!asking && reminder?.title ? (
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
            {!asking && (
              <>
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
              </>
            )}
            <View style={styles.spacer} />
            {asking ? (
              <SuprButton variant="secondary" onPress={() => edit('')}>
                Done
              </SuprButton>
            ) : (
              <>
                {text ? (
                  <SuprButton
                    size="sm"
                    variant="primary"
                    disabled={saving || text.length > 4000}
                    onPress={saveNote}>
                    Save note
                  </SuprButton>
                ) : (
                  <SuprButton
                    size="sm"
                    variant="primary"
                    onPress={() =>
                      navigation.navigate(ROUTES.WORKSPACE, {
                        section: 'notebook',
                      })
                    }>
                    Notebook
                  </SuprButton>
                )}
                <SuprButton
                  size="sm"
                  variant="ghost"
                  testID="home-new-chat"
                  disabled={saving || chatSessionStore.isPreparing}
                  onPress={openChat}>
                  Chat
                </SuprButton>
              </>
            )}
          </View>
          {!!text && text.length <= 512 && !asking && (
            <SuprButton
              variant="secondary"
              disabled={saving}
              onPress={() => {
                Keyboard.dismiss();
                setMore(false);
                ask(true);
              }}>
              Ask privately
            </SuprButton>
          )}
          {text.length > 512 && text.length <= 4000 ? (
            <Text style={{color: supr.colors.textMuted}}>
              Save this as a note, then ask a shorter question.
            </Text>
          ) : null}
          {syncs && !!text && !asking ? (
            <Text style={{color: supr.colors.textMuted}}>
              Saved notes sync with Firebase. Private questions stay here.
            </Text>
          ) : null}
          {more && (
            <View style={styles.actionsRow}>
              <SuprButton
                size="sm"
                variant="ghost"
                onPress={() => showConnections(true)}>
                Connections
              </SuprButton>
              {!modelStore.isContextLoading &&
                !modelStore.availableModels?.length && (
                  <SuprButton
                    size="sm"
                    variant="ghost"
                    onPress={() => navigation.navigate(ROUTES.MODELS)}>
                    Set up chat
                  </SuprButton>
                )}
              <AgreementEntry initial={text} />
              <AgreementEntry compact />
              <SuprButton
                testID="home-connected-dots"
                variant="ghost"
                size="sm"
                onPress={onDots}>
                {totalDots ? 'Dots (' + totalDots + ')' : 'Dots'}
              </SuprButton>
              <DeviceDraftButton
                draft={draft}
                onUse={value => edit(draft ? draft + '\n\n' + value : value)}
              />
            </View>
          )}
        </SuprCard>
        {connections && <Connections onClose={() => showConnections(false)} />}
        {asking && !!text && <PrivateRecall question={text} />}
      </>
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
  const visible = useScreenVisible();
  const allowed = useSyncExternalStore(
    subscribeContentPolicy,
    isContentNetworkAllowed,
  );
  const ready = notebook.ready;
  useEffect(() => {
    if (!visible || !ready || !allowed) return;
    const controller = new AbortController();
    void Promise.resolve().then(() => notebook.checkHome(controller.signal));
    return () => controller.abort();
  }, [visible, ready, allowed, profile]);
  const [resuming, resume] = useState<{uid: string; draft: Draft}>();
  useEffect(() => {
    resume(undefined);
  }, [profile]);
  const [discovery, showDiscovery] = useState(false);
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
  const matches = notebook.discoveries;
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
    matches.length && timing !== 'Overdue' && timing !== 'Due today'
      ? {
          key: 'thread-matches',
          icon: 'source-branch',
          title: matchSummary(matches.length),
          description: matches[0].story.title,
          onPress: () => showDiscovery(true),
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
        <KnowledgeMap>
          <PortraitDock
            size={compact ? 76 : 104}
            motion={config.motionSpeed !== 0}
            onPress={() => setCustomizing(true)}>
            <HomeAvatar
              compact={compact}
              hasAttention={pendingApprovals > 0}
              nodes={notebook.data.notes.length + notebook.data.saved.length}
            />
          </PortraitDock>
        </KnowledgeMap>
        <Text style={[styles.subhead, {color: supr.colors.textMuted}]}>
          {modelStore.activeModel?.origin === ModelOrigin.REMOTE
            ? 'Private search stays here · Chat uses cloud AI'
            : notebook.data.notes.length || notebook.data.saved.length
              ? 'Use #topics to tie a knot into several threads.'
              : 'Each save is a knot. Use #topics to tie knots into threads.'}
        </Text>
        {modelStore.isContextLoading ? (
          <Text style={{color: supr.colors.textMuted}}>Getting ready</Text>
        ) : null}
      </View>
      <HomeComposer
        key={profile}
        totalDots={totalDots}
        onDots={() => setDotsSheetVisible(true)}
      />
      {discovery && <DiscoverySheet onClose={() => showDiscovery(false)} />}
      {resuming && resuming.uid === profile && (
        <AgreementEntry
          resume={resuming.draft}
          onClose={() => resume(undefined)}
        />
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
  subhead: {textAlign: 'center'},
  insight: {gap: 8},
  finding: {fontSize: 18, fontWeight: '700'},
  hero: {alignItems: 'center', gap: 4},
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
