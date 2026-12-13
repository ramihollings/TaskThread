import {ThreadAvatar} from '../../components/ThreadAvatar';
import {ThreadTabs} from '../../components/ThreadTabs';
import {InterestPanel} from './InterestPanel';
import {usePendingApprovals} from '../../hooks/usePendingApprovals';
import React, {useState} from 'react';
import {Text} from 'react-native';
import {observer} from 'mobx-react';
import {useNavigation} from '@react-navigation/native';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {PendingApproval} from '../../components/ThreadPresenceDock';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {RecentChats} from './RecentChats';

import {ROUTES} from '../../utils/navigationConstants';
import {formatTaskDeadline} from '../../services/workspace/parseReminder';
import {taskTiming} from './homeState';
import {useThreadActivity} from './useThreadActivity';

export const ActivityScreen = observer(() => {
  const [tab, setTab] = useState(0);
  const navigation = useNavigation<any>();
  const {colors} = useSuprTheme();
  const {meetings, tasks, error} = useThreadActivity();
  const [notice, setNotice] = useState('');
  const approvals = usePendingApprovals();
  return (
    <ThreadPage
      leading={<ThreadAvatar size={44} paused />}
      title="Activity"
      testID="activity-screen"
      action={
        <SuprButton
          variant="secondary"
          onPress={() => navigation.navigate(ROUTES.CAPTURE)}>
          Capture
        </SuprButton>
      }>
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
        labels={['Today', 'Feed', 'Ideas']}
        index={tab}
        onChange={setTab}
      />
      {tab ? (
        <InterestPanel
          ideas={tab === 2}
          tasks={tasks}
          meetings={meetings}
          error={error}
        />
      ) : (
        <>
          {' '}
          {tasks.length ? (
            <ThreadSection
              title="Up next"
              trailing={
                <SuprButton
                  variant="ghost"
                  onPress={() =>
                    navigation.navigate(ROUTES.PROJECTS, {all: true})
                  }>
                  All tasks
                </SuprButton>
              }>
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
          <RecentChats onError={setNotice} />
          <ThreadSection
            title="Recordings and transcripts"
            trailing={
              <SuprButton
                variant="ghost"
                onPress={() => navigation.navigate(ROUTES.CAPTURE)}>
                View all
              </SuprButton>
            }>
            {meetings.length ? (
              meetings
                .slice(0, 4)
                .map(m => (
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
                ))
            ) : (
              <WorkspaceLink
                title="Record or import audio"
                description="Review the transcript before sharing."
                icon="microphone-outline"
                onPress={() => navigation.navigate(ROUTES.CAPTURE)}
              />
            )}
          </ThreadSection>
        </>
      )}
    </ThreadPage>
  );
});
