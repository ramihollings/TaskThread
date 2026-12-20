import {ThreadAvatar} from '../../components/ThreadAvatar';
import {ThreadTabs} from '../../components/ThreadTabs';
import {MailSheet} from '../inbox/MailSheet';
import {Connections} from '../Connections';
import {ReadingInbox} from '../inbox/ReadingInbox';
import {ThreadReveal} from '../../components/ThreadReveal';
import {InterestPanel} from './InterestPanel';
import {usePendingApprovals} from '../../hooks/usePendingApprovals';
import React, {useEffect, useState} from 'react';
import {StyleSheet, Text} from 'react-native';
import {observer} from 'mobx-react';
import {useNavigation} from '@react-navigation/native';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {useSuprTheme} from '../../components/SuprSurface';
import {PendingApproval} from '../../components/ThreadPresenceDock';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';

import {ROUTES} from '../../utils/navigationConstants';
import {formatTaskDeadline} from '../../services/workspace/parseReminder';
import {taskTiming} from './homeState';
import {useThreadActivity} from './useThreadActivity';

const sections = ['inbox', 'ideas', 'today'];
export const ActivityScreen: React.FC<{
  route?: {params?: {section?: string; notice?: string}};
}> = observer(({route}) => {
  const [tab, setTab] = useState(() =>
    Math.max(0, sections.indexOf(route?.params?.section ?? '')),
  );
  const navigation = useNavigation<any>();

  const [panel, showPanel] = useState<'email' | 'connections'>();
  const [reading, setReading] = useState({key: 0, feed: false, notice: ''});
  const section = route?.params?.section;
  useEffect(() => {
    if (!section) return;
    const index = sections.indexOf(section);
    if (index >= 0) setTab(index);
    if (
      section === 'connections' ||
      section === 'email' ||
      section === 'feed' ||
      section === 'inbox'
    ) {
      setTab(0);
      if (section === 'email' || section === 'connections') showPanel(section);
      const message = route?.params?.notice || '';
      setReading(prev => ({
        key: prev.key + 1,
        feed: section === 'feed',
        notice: message,
      }));
    }
    navigation.setParams({section: undefined, notice: undefined});
  }, [section, navigation, route?.params?.notice]);
  const {colors} = useSuprTheme();
  const {meetings, tasks, error} = useThreadActivity();
  const [notice, setNotice] = useState('');
  const approvals = usePendingApprovals();
  return (
    <ThreadPage
      tabRoute={ROUTES.ACTIVITY}
      leading={<ThreadAvatar live size={44} paused />}
      title="Inbox"
      testID="activity-screen">
      {error ? (
        <Text accessibilityRole="alert" style={{color: colors.danger}}>
          {error}
        </Text>
      ) : null}
      {approvals.length ? (
        <ThreadSection title="Waiting for your approval">
          {approvals.map(action => (
            <PendingApproval
              key={action.id}
              action={action}
              onFeedback={setNotice}
            />
          ))}
        </ThreadSection>
      ) : null}
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={{color: colors.text}}>
          {notice}
        </Text>
      ) : null}
      <ThreadTabs
        labels={['Reading', 'Ideas', 'Today']}
        index={tab}
        onChange={v => {
          if (v !== tab) setReading({key: 0, feed: false, notice: ''});
          setTab(v);
        }}
      />
      <ThreadReveal key={tab} style={styles.section}>
        {tab === 0 ? (
          <ReadingInbox
            key={reading.key}
            initialFeed={reading.feed}
            initialNotice={reading.notice}
          />
        ) : tab === 1 ? (
          <InterestPanel tasks={tasks} meetings={meetings} error={error} />
        ) : (
          <>
            {tasks.length ? (
              <ThreadSection title="Up next">
                {tasks.slice(0, 3).map(task => (
                  <WorkspaceLink
                    key={task.id}
                    title={task.title}
                    icon="checkbox-blank-circle-outline"
                    description={
                      task.dueAt !== null
                        ? taskTiming(task.dueAt) +
                          ' · ' +
                          formatTaskDeadline(task.dueAt)
                        : task.status === 'doing'
                          ? 'In progress'
                          : 'To do'
                    }
                    onPress={() =>
                      navigation.navigate(ROUTES.PROJECTS, {taskId: task.id})
                    }
                  />
                ))}
              </ThreadSection>
            ) : null}

            {meetings.length ? (
              <ThreadSection title="Recent recordings">
                {meetings.slice(0, 4).map(m => (
                  <WorkspaceLink
                    key={m.id}
                    title={m.title}
                    description={
                      m.summaryPath
                        ? 'Review summary'
                        : m.transcriptPath
                          ? 'Review transcript'
                          : 'Audio saved · Transcribe'
                    }
                    icon="waveform"
                    onPress={() =>
                      navigation.navigate(ROUTES.CAPTURE, {meetingId: m.id})
                    }
                  />
                ))}
              </ThreadSection>
            ) : null}
            {!tasks.length && !meetings.length && !error ? (
              <Text style={{color: colors.textMuted}}>
                You’re caught up. Open Library → Projects to plan what’s next.
              </Text>
            ) : null}
          </>
        )}
      </ThreadReveal>
      {panel === 'connections' && (
        <Connections onClose={() => showPanel(undefined)} />
      )}
      {panel === 'email' && <MailSheet onClose={() => showPanel(undefined)} />}
    </ThreadPage>
  );
});

const styles = StyleSheet.create({section: {gap: 16}});
