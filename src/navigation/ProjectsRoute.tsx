import React from 'react';
import {Alert} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {ProjectsScreen} from '../screens/ProjectsScreen';
import {chatSessionStore, modelStore} from '../store';
import {inferenceOwnership} from '../services/inferenceOwnership';
import {memoryStore} from '../store/MemoryStore';
import {ROUTES} from '../utils/navigationConstants';
import type {WorkspaceResource} from '../services/workspace/types';

export const ProjectsRoute = (props: any) => {
  const navigation = useNavigation<any>();
  const openResource = async (source: WorkspaceResource) => {
    try {
      if (source.kind === 'chat') {
        const lease = inferenceOwnership.acquire(
          'workspace',
          () =>
            modelStore.inferencing ||
            chatSessionStore.isGenerating ||
            chatSessionStore.isPreparing ||
            memoryStore.isConsolidating,
        );
        chatSessionStore.setIsPreparing(true);
        const revision = chatSessionStore.sessionNavigationRevision;
        try {
          await chatSessionStore.loadSessionList({force: true});
          if (chatSessionStore.sessionNavigationRevision !== revision) {
            throw new Error(
              'The selected conversation changed. Open the project source again.',
            );
          }
          if (
            !chatSessionStore.sessions.some(session => session.id === source.id)
          ) {
            throw new Error(
              'This conversation has been deleted. You can remove its link from the project.',
            );
          }
          await chatSessionStore.setActiveSession(source.id);
          if (
            chatSessionStore.activeSessionId !== source.id ||
            chatSessionStore.sessionNavigationRevision !== revision + 2
          ) {
            throw new Error(
              'The selected conversation changed. Open the project source again.',
            );
          }
          navigation.navigate(ROUTES.CHAT);
        } finally {
          lease.release(() => chatSessionStore.setIsPreparing(false));
        }
      } else if (source.kind === 'document') {
        navigation.navigate(ROUTES.DOCUMENTS, {documentId: source.id});
      } else if (source.kind === 'meeting') {
        navigation.navigate(ROUTES.CAPTURE, {meetingId: source.id});
      } else if (source.kind === 'memory') {
        navigation.navigate(ROUTES.MEMORIES, {memoryId: source.id});
      } else {
        navigation.navigate(ROUTES.SPACES, {spaceId: source.id});
      }
    } catch (error) {
      Alert.alert('Could not open source', (error as Error).message);
    }
  };
  return <ProjectsScreen {...props} onOpenResource={openResource} />;
};
