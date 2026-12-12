import React from 'react';
import {useNavigation} from '@react-navigation/native';
import {observer} from 'mobx-react';

import {ThreadSection} from '../../components/ThreadScaffold';
import {SuprButton} from '../../components/SuprSurface';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {chatSessionStore} from '../../store';
import {ROUTES} from '../../utils/navigationConstants';
import {recentConversations} from './homeState';

export const RecentChats = observer(
  ({
    home = false,
    onError,
  }: {
    home?: boolean;
    onError: (message: string) => void;
  }) => {
    const navigation = useNavigation<any>();
    const recent = recentConversations(chatSessionStore.sessions, home ? 3 : 5);
    if (home && !recent.length) return null;
    const resume = async (id: string) => {
      if (chatSessionStore.isPreparing) return;
      onError('');
      try {
        await chatSessionStore.setActiveSession(id);
        navigation.navigate(ROUTES.CHAT);
      } catch (error) {
        onError(
          error instanceof Error
            ? error.message
            : 'Could not open this conversation. Try History.',
        );
      }
    };
    return (
      <ThreadSection
        title={home ? 'Continue' : 'Conversations'}
        trailing={
          home ? undefined : (
            <SuprButton variant="ghost" onPress={() => navigation.openDrawer()}>
              History
            </SuprButton>
          )
        }>
        {recent.length ? (
          recent.map(session => (
            <WorkspaceLink
              key={session.id}
              testID={
                (home ? 'home-conversation-' : 'activity-chat-') + session.id
              }
              title={session.title}
              description={new Date(session.date).toLocaleDateString()}
              icon={session.pinned ? 'pin-outline' : 'chat-outline'}
              disabled={chatSessionStore.isPreparing}
              onPress={() => resume(session.id)}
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
    );
  },
);
