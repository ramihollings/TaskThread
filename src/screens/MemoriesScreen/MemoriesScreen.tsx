/**
 * MemoriesScreen — the user's durable notes about themselves.
 *
 * The agent keeps these notes across sessions (facts, preferences,
 * decisions, short wiki-style pages). Everything here is editable
 * and deletable: a wrong or stale memory must never be carried into
 * every session with no way out.
 *
 * NOTE on localization: strings are hardcoded English for now,
 * matching the convention noted in PatternsScreen / RoutinesScreen
 * (other locales fall back to English).
 */

import React, {useCallback, useState} from 'react';
import {View, FlatList, Alert} from 'react-native';
import {
  Text,
  Button,
  Card,
  FAB,
  ActivityIndicator,
  IconButton,
  TextInput,
} from 'react-native-paper';
import {observer} from 'mobx-react-lite';
import {useFocusEffect} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';

import {useTheme} from '../../hooks';
import Animated from 'react-native-reanimated';
import {ThreadAvatar} from '../../components/ThreadAvatar';
import {fadeInEntering} from '../../theme/transitions';

// Direct import (not via the store index) — same module-cycle lesson as
// providerAuthStore: stores pulled in during the index's own evaluation
// can resolve to undefined through the index re-export.
import {memoryStore} from '../../store/MemoryStore';
import type {
  MemoryKind,
  MemoryRecord,
} from '../../services/memory/types';
import {createMemoriesStyles} from './styles';

const KIND_LABELS: Record<MemoryKind, string> = {
  fact: 'Fact',
  preference: 'Preference',
  decision: 'Decision',
  page: 'Page',
};

const KIND_ORDER: MemoryKind[] = ['fact', 'preference', 'decision', 'page'];

export const MemoriesScreen: React.FC = observer(() => {
  const theme = useTheme();
  const styles = createMemoriesStyles(theme);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftKind, setDraftKind] = useState<MemoryKind>('fact');
  const [draftPinned, setDraftPinned] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void memoryStore.loadMemories();
    }, []),
  );

  const startEdit = (memory: MemoryRecord) => {
    setAdding(false);
    setError(null);
    setEditingId(memory.id);
    setDraftTitle(memory.title);
    setDraftContent(memory.content);
    setDraftKind(memory.kind);
    setDraftPinned(memory.pinnedToIndex);
  };

  const startAdd = () => {
    setEditingId(null);
    setError(null);
    setDraftTitle('');
    setDraftContent('');
    setDraftKind('fact');
    setDraftPinned(false);
    setAdding(true);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setAdding(false);
    setError(null);
  };

  const saveEdit = async (id: string) => {
    setError(null);
    try {
      await memoryStore.updateMemory(id, {
        title: draftTitle,
        content: draftContent,
        kind: draftKind,
        pinnedToIndex: draftPinned,
      });
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const saveAdd = async () => {
    setError(null);
    try {
      await memoryStore.addMemory({
        kind: draftKind,
        title: draftTitle,
        content: draftContent,
        pinnedToIndex: draftPinned,
      });
      setAdding(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const confirmDelete = (memory: MemoryRecord) => {
    Alert.alert(
      'Delete this memory?',
      `"${memory.title}" will be removed and will no longer be remembered.`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void memoryStore.deleteMemory(memory.id);
          },
        },
      ],
    );
  };

  const renderEditor = (isNew: boolean, onSave: () => void) => (
    <View style={styles.editor}>
      <TextInput
        testID="memory-title-input"
        label="Title"
        value={draftTitle}
        onChangeText={setDraftTitle}
        mode="outlined"
      />
      <TextInput
        testID="memory-content-input"
        label="What should be remembered?"
        value={draftContent}
        onChangeText={setDraftContent}
        mode="outlined"
        multiline
      />
      <View style={styles.editorActions}>
        {KIND_ORDER.map(kind => (
          <Button
            key={kind}
            testID={`memory-kind-${kind}`}
            mode={draftKind === kind ? 'contained' : 'outlined'}
            onPress={() => setDraftKind(kind)}>
            {KIND_LABELS[kind]}
          </Button>
        ))}
      </View>
      <Button
        testID="memory-pinned-toggle"
        mode={draftPinned ? 'contained' : 'outlined'}
        onPress={() => setDraftPinned(!draftPinned)}>
        {draftPinned
          ? 'Pinned to every chat ✓'
          : 'Pin to every chat'}
      </Button>
      {error ? <Text style={{color: theme.colors.error}}>{error}</Text> : null}
      <View style={styles.editorActions}>
        <Button testID="memory-save-button" mode="contained" onPress={onSave}>
          {isNew ? 'Add memory' : 'Save'}
        </Button>
        <Button mode="outlined" onPress={cancelEdit}>
          Cancel
        </Button>
      </View>
    </View>
  );

  const renderItem = ({item}: {item: MemoryRecord}) => {
    const isEditing = editingId === item.id;
    return (
      <Card elevation={0} style={styles.card}>
        <Card.Title
          title={item.title}
          subtitle={KIND_LABELS[item.kind]}
          subtitleStyle={styles.kindLabel}
          right={() =>
            isEditing ? null : (
              <>
                <IconButton
                  testID={`memory-edit-${item.id}`}
                  icon="pencil"
                  onPress={() => startEdit(item)}
                />
                <IconButton
                  testID={`memory-delete-${item.id}`}
                  icon="delete"
                  onPress={() => confirmDelete(item)}
                />
              </>
            )
          }
        />
        <Card.Content>
          {isEditing ? (
            renderEditor(false, () => void saveEdit(item.id))
          ) : (
            <>
              <Text style={styles.content}>{item.content}</Text>
              {item.links.length > 0 ? (
                <Text style={styles.links}>
                  See also: {item.links.join(', ')}
                </Text>
              ) : null}
              {item.pinnedToIndex ? (
                <Text style={styles.links}>Pinned to every chat</Text>
              ) : null}
            </>
          )}
        </Card.Content>
      </Card>
    );
  };

  if (!memoryStore.loaded) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ActivityIndicator
          style={styles.loading}
          color={theme.colors.champagne}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <Text variant="bodyMedium" style={styles.intro}>
          Things the assistant remembers about you across chats. Edit or
          delete anything here — a wrong memory is fixed here, not carried
          into every chat.
        </Text>
        {memoryStore.memories.length === 0 && !adding ? (
          <Animated.View entering={fadeInEntering} style={styles.empty}>
            <ThreadAvatar size={72} aiState="IDLE" />
            <Text variant="titleMedium">No memories yet</Text>
            <Text variant="bodyMedium" style={styles.emptySub}>
              When the app is idle, the assistant re-reads recent chats and
              saves the durable bits here — on this device only.
            </Text>
          </Animated.View>
        ) : (
          <FlatList
            data={[...memoryStore.memories].sort(
              (a, b) => b.updatedAt - a.updatedAt,
            )}
            keyExtractor={item => item.id}
            renderItem={renderItem}
            contentContainerStyle={styles.listContent}
          />
        )}
        {adding ? (
          <Card elevation={0} style={styles.card}>
            <Card.Title title="New memory" />
            <Card.Content>{renderEditor(true, () => void saveAdd())}</Card.Content>
          </Card>
        ) : null}
        {!adding && editingId === null ? (
          <FAB
            testID="memory-add-button"
            icon="plus"
            style={styles.fabAdd}
            onPress={startAdd}
          />
        ) : null}
      </View>
    </SafeAreaView>
  );
});
