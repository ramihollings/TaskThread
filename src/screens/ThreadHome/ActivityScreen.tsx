import {usePendingApprovals} from '../../hooks/usePendingApprovals';
import React, {useState} from 'react';
import {Text} from 'react-native';
import {observer} from 'mobx-react';
import {useNavigation} from '@react-navigation/native';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {PendingApproval} from '../../components/ThreadPresenceDock';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {chatSessionStore} from '../../store';

import {ROUTES} from '../../utils/navigationConstants';
import {formatTaskDueDate} from '../../services/workspace/taskDates';
import {recentConversations, taskTiming} from './homeState';
import {useMuseActivity} from './useMuseActivity';

export const ActivityScreen = observer(() => {
  const navigation = useNavigation<any>();
  const {colors} = useSuprTheme();
  const {meetings, tasks, error} = useMuseActivity();
  const [notice, setNotice] = useState('');
  const approvals = usePendingApprovals();
  const recent = recentConversations(chatSessionStore.sessions, 5);
  const resume = async (id: string) => {
    if (chatSessionStore.isPreparing) return;
    try {
      await chatSessionStore.setActiveSession(id);
      navigation.navigate(ROUTES.CHAT);
    } catch {
      setNotice('Could not open this conversation. Try History.');
    }
  };
  return (
    <ThreadPage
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
      {tasks.length ? (
        <ThreadSection
          title="Up next"
          trailing={
            <SuprButton
              variant="ghost"
              onPress={() => navigation.navigate(ROUTES.PROJECTS, {all: true})}>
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
                    formatTaskDueDate(task.dueAt)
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
      <ThreadSection
        title="Conversations"
        trailing={
          <SuprButton variant="ghost" onPress={() => navigation.openDrawer()}>
            History
          </SuprButton>
        }>
        {recent.length ? (
          recent.map(session => (
            <WorkspaceLink
              key={session.id}
              testID={'activity-chat-' + session.id}
              title={session.title}
              description={new Date(session.date).toLocaleDateString()}
              icon="chat-outline"
              disabled={chatSessionStore.isPreparing}
              onPress={() => {
                void resume(session.id);
              }}
            />
          ))
        ) : (
          <WorkspaceLink
            title="Start a conversation"
            description="Ask a question or bring an idea."
            icon="chat-outline"
            onPress={() => navigation.navigate(ROUTES.THREAD)}
          />
        )}
      </ThreadSection>
      <ThreadSection
        title="Captures"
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
    </ThreadPage>
  );
});
