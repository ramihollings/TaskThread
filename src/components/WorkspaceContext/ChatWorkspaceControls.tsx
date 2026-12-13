import React, {useEffect, useState} from 'react';
import {Alert, Modal, ScrollView, StyleSheet, View} from 'react-native';
import {Button, Text} from 'react-native-paper';
import {observer} from 'mobx-react';
import {useNavigation} from '@react-navigation/native';
import {useTheme} from '../../hooks';
import {ProjectPicker} from '../ProjectPicker';
import {workspaceStore} from '../../store/WorkspaceStore';
import {skillStore} from '../../store/SkillStore';

import {documentStore} from '../../store/DocumentStore';
import {chatSessionStore, modelStore} from '../../store';
import {deepLinkStore} from '../../store/DeepLinkStore';
import {chatContextDraft} from '../../services/workspace/chatContext';
import {ROUTES} from '../../utils/navigationConstants';

export const ChatWorkspaceControls = observer(() => {
  const navigation = useNavigation<any>();
  const theme = useTheme();
  const [panel, setPanel] = useState<'context' | 'skills' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = chatSessionStore.isGenerating || chatSessionStore.isPreparing;
  useEffect(() => {
    void Promise.all([
      workspaceStore.load(),
      skillStore.load(),
      documentStore.load(),
    ]).catch(reason => setError(String(reason.message ?? reason)));
  }, []);
  const sessionId = chatSessionStore.activeSessionId;
  const projectId = sessionId
    ? (workspaceStore.projectForResource('chat', sessionId)?.id ?? null)
    : workspaceStore.activeProjectId;
  const project = workspaceStore.projects.find(item => item.id === projectId);
  const ids = chatContextDraft.selectedDocuments(
    chatSessionStore.sessionNavigationRevision,
    chatSessionStore.currentSessionMessages,
  );
  const changeProject = async (id: string | null) => {
    try {
      if (chatSessionStore.isPreparing || chatSessionStore.isGenerating) {
        return;
      }
      if (sessionId) {
        if (id) {
          await workspaceStore.linkResource(id, {
            kind: 'chat',
            id: sessionId,
            title:
              chatSessionStore.sessions.find(item => item.id === sessionId)
                ?.title ?? 'Conversation',
          });
        } else {
          await workspaceStore.unlinkResource('chat', sessionId);
        }
      } else {
        await workspaceStore.setActiveProject(id);
      }
    } catch (reason) {
      setError(String((reason as Error).message));
    }
  };
  const navigate = (route: string) => {
    setPanel(null);
    navigation.navigate(route);
  };
  return (
    <>
      {modelStore.activeModel &&
        modelStore.cpuRecoveryId === modelStore.activeModel.id && (
          <Button
            mode="contained-tonal"
            disabled={busy || modelStore.isContextLoading}
            onPress={async () => {
              const current = modelStore.activeModel;
              if (!current) return;
              try {
                await modelStore.manualReleaseContext();
                await modelStore.chooseForChat(current);
              } catch {
                Alert.alert(
                  'Could not reload',
                  'Choose another model or try again.',
                );
              }
            }}>
            Reload using CPU
          </Button>
        )}
      <View style={styles.row}>
        <Button
          compact
          icon="folder-outline"
          disabled={busy}
          onPress={() => setPanel('context')}>
          {project?.name ?? 'Chat tools'}
          {ids.length ? ' · ' + ids.length : ''}
        </Button>
      </View>
      <Modal
        visible={panel !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setPanel(null)}>
        <View style={[styles.page, {backgroundColor: theme.colors.background}]}>
          <View style={styles.row}>
            <Button
              compact
              mode={panel === 'context' ? 'contained-tonal' : 'text'}
              onPress={() => setPanel('context')}>
              Context
            </Button>
            <Button
              compact
              mode={panel === 'skills' ? 'contained-tonal' : 'text'}
              onPress={() => setPanel('skills')}>
              Skills
            </Button>
            <Button compact onPress={() => setPanel(null)}>
              Close
            </Button>
          </View>
          <ScrollView contentContainerStyle={styles.content}>
            <Text variant="headlineMedium">
              {panel === 'skills'
                ? 'Start with a skill'
                : 'Conversation context'}
            </Text>
            {error ? (
              <Text style={{color: theme.colors.error}}>{error}</Text>
            ) : null}
            {panel === 'context' ? (
              <>
                <Text>
                  A project adds its open tasks and matching document excerpts.
                  Memories from other projects stay out of this conversation.
                  Moving a chat does not remove text already sent in its
                  history.
                </Text>
                <ProjectPicker
                  value={projectId}
                  onChange={changeProject}
                  disabled={busy}
                  label="Conversation project"
                />
                <Button onPress={() => navigate(ROUTES.PROJECTS)}>
                  Manage projects
                </Button>
                <Text variant="titleMedium">Selected documents</Text>
                {ids.length ? (
                  ids.map(id => (
                    <View key={id} style={styles.row}>
                      <Text style={styles.grow}>
                        {documentStore.documents.find(item => item.id === id)
                          ?.title ?? 'Unavailable document'}
                      </Text>
                      <Button
                        disabled={busy}
                        onPress={() =>
                          chatContextDraft.setDocuments(
                            chatSessionStore.sessionNavigationRevision,
                            ids.filter(value => value !== id),
                          )
                        }>
                        Remove
                      </Button>
                    </View>
                  ))
                ) : (
                  <Text>
                    No individual documents selected. You can start a focused
                    conversation from the document library.
                  </Text>
                )}
                {project ? (
                  <Text>
                    Project documents are included through project links. Change
                    those links in the project to remove them from future
                    replies.
                  </Text>
                ) : null}
                <Button onPress={() => navigate(ROUTES.DOCUMENTS)}>
                  Open document library
                </Button>
              </>
            ) : (
              <>
                <Text>
                  Choose a skill to insert its /command into your draft. Review
                  your message before sending. Skills supply instructions; they
                  cannot grant tools or run scripts.
                </Text>
                {skillStore.skills.map(skill => (
                  <Button
                    key={skill.id}
                    disabled={busy}
                    mode="outlined"
                    onPress={() => {
                      deepLinkStore.setPendingMessage(
                        `/${skill.command} `,
                        'prepend',
                      );
                      setPanel(null);
                    }}>
                    {skill.name} · /{skill.command}
                  </Button>
                ))}
                {!skillStore.skills.length ? (
                  <Text>
                    Create a reusable brief for writing, planning or reviewing.
                  </Text>
                ) : null}
                <Button onPress={() => navigate(ROUTES.PATTERNS)}>
                  Browse patterns
                </Button>
                <Button onPress={() => navigate(ROUTES.SKILLS)}>
                  Create or import skills
                </Button>
              </>
            )}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
});
const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6},
  grow: {flex: 1},
  page: {flex: 1, paddingTop: 24},
  content: {padding: 24, gap: 16},
});
