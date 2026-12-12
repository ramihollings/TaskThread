import React, {useState} from 'react';
import {Modal, ScrollView, StyleSheet, View} from 'react-native';
import {Button, Text} from 'react-native-paper';
import {useNavigation} from '@react-navigation/native';
import {useTheme} from '../../hooks';
import {ROUTES} from '../../utils/navigationConstants';
import type {ChatContextSnapshot} from '../../services/workspace/contextTypes';

export function ContextUsedButton({context}: {context: ChatContextSnapshot}) {
  const [visible, setVisible] = useState(false);
  const navigation = useNavigation<any>();
  const theme = useTheme();
  if (
    !context.documents?.length &&
    !context.memories?.length &&
    !context.project &&
    !context.skill
  ) {
    return null;
  }
  const open = (route: string, params?: any) => {
    setVisible(false);
    navigation.navigate(route, params);
  };
  return (
    <>
      <Button
        compact
        icon="text-box-search-outline"
        onPress={() => setVisible(true)}
        testID="context-used-button">
        Context used
      </Button>
      <Modal
        visible={visible}
        animationType="slide"
        onRequestClose={() => setVisible(false)}
        presentationStyle="pageSheet">
        <View style={[styles.page, {backgroundColor: theme.colors.background}]}>
          <Button onPress={() => setVisible(false)}>Close</Button>
          <ScrollView contentContainerStyle={styles.content}>
            <Text variant="headlineMedium">The threads behind this reply</Text>
            <Text>
              These are the excerpts supplied to the model for this turn. Check
              the answer against the sources; a citation does not guarantee
              accuracy. Earlier conversation messages are also part of the
              model’s context.
            </Text>
            {context.project ? (
              <View style={styles.card}>
                <Text variant="titleMedium">
                  Project · {context.project.name}
                </Text>
                <Text selectable>{context.project.text}</Text>
                <Button
                  onPress={() =>
                    open(ROUTES.PROJECTS, {projectId: context.project!.id})
                  }>
                  Open project
                </Button>
              </View>
            ) : null}
            {(context.documents ?? []).map((source, index) => (
              <View
                key={`${source.documentId}-${source.chunkId}-${index}`}
                style={styles.card}>
                <Text variant="titleMedium">
                  {source.title} · page {source.page}
                </Text>
                <Text selectable>{source.text}</Text>
                <Button
                  onPress={() =>
                    open(ROUTES.DOCUMENTS, {
                      documentId: source.documentId,
                      page: source.page,
                    })
                  }>
                  Open source
                </Button>
              </View>
            ))}
            {(context.memories ?? []).map(source => (
              <View key={source.id} style={styles.card}>
                <Text variant="titleMedium">Memory · {source.title}</Text>
                <Text>
                  {source.reason === 'pinned'
                    ? 'Pinned within this scope'
                    : source.reason === 'related'
                      ? 'Related meaning · on this device'
                      : 'Matched this question'}
                </Text>
                <Text selectable>{source.text}</Text>
                <Button
                  onPress={() => open(ROUTES.MEMORIES, {memoryId: source.id})}>
                  Review memory
                </Button>
              </View>
            ))}
            {context.skill ? (
              <View style={styles.card}>
                <Text variant="titleMedium">Skill · {context.skill.name}</Text>
                <Text selectable>{context.skill.text}</Text>
                <Button onPress={() => open(ROUTES.SKILLS)}>
                  Manage skills
                </Button>
              </View>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}
const styles = StyleSheet.create({
  page: {flex: 1, paddingTop: 24},
  content: {padding: 24, gap: 20},
  card: {gap: 10, paddingVertical: 12},
});
