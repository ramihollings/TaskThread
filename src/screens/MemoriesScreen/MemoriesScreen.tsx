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

import React, {useCallback, useContext, useState} from 'react';
import {View, FlatList, Alert} from 'react-native';
import {Text, Button, IconButton, TextInput} from 'react-native-paper';
import {observer} from 'mobx-react-lite';
import {useFocusEffect} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';

import {useTheme} from '../../hooks';
import {L10nContext} from '../../utils';
import {AccessibleActivityIndicator} from '../../components/AccessibleActivityIndicator';
import Animated from 'react-native-reanimated';
import {ThreadAvatar} from '../../components/ThreadAvatar';
import {fadeInEntering} from '../../theme/transitions';

// Direct import (not via the store index) — same module-cycle lesson as
// providerAuthStore: stores pulled in during the index's own evaluation
// can resolve to undefined through the index re-export.
import {memoryStore} from '../../store/MemoryStore';
import {workspaceStore} from '../../store/WorkspaceStore';
import {ProjectPicker} from '../../components/ProjectPicker';
import type {MemoryKind, MemoryRecord} from '../../services/memory/types';
import {Sheet} from '../../components/Sheet';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {connectionsFor, linkSuggestions} from './connections';
import {createMemoriesStyles} from './styles';

const KIND_LABELS: Record<MemoryKind, string> = {
  fact: 'Fact',
  preference: 'Preference',
  decision: 'Decision',
  page: 'Page',
};

const KIND_ORDER: MemoryKind[] = ['fact', 'preference', 'decision', 'page'];

function projectIdFor(note: MemoryRecord) {
  if (note.scope)
    return note.scope.startsWith('project:') ? note.scope.slice(8) : null;
  return (
    workspaceStore.projectForResource('memory', note.id)?.id ??
    (note.sourceSessionId
      ? workspaceStore.projectForResource('chat', note.sourceSessionId)?.id
      : null) ??
    null
  );
}

export const MemoriesScreen: React.FC<{
  route?: {params?: {memoryId?: string}};
}> = observer(({route}) => {
  const theme = useTheme();
  const l10n = useContext(L10nContext);
  const styles = createMemoriesStyles(theme);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftKind, setDraftKind] = useState<MemoryKind>('fact');
  const [draftPinned, setDraftPinned] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<MemoryKind | null>(null);
  const [draftProjectId, setDraftProjectId] = useState<string | null>(null);
  const selectedMemoryId = route?.params?.memoryId;
  const [trail, setTrail] = useState<{scope: string; ids: string[]} | null>(
    null,
  );
  // Observe project hydration here. FlatList renders individual rows outside MobX.
  const ready = workspaceStore.loaded;
  const projects = new Map(workspaceStore.projects.map(p => [p.id, p.name]));
  const connectionScope = (
    note: MemoryRecord,
    projectId = projectIdFor(note),
  ) => {
    if (!ready) return null;
    if (projectId)
      return projects.has(projectId) ? 'project:' + projectId : null;
    return !note.scope || note.scope === 'global' ? 'global' : null;
  };
  const focus =
    trail &&
    memoryStore.memories.find(
      note =>
        note.id === trail.ids[trail.ids.length - 1] &&
        connectionScope(note) === trail.scope,
    );

  useFocusEffect(
    useCallback(() => {
      void Promise.all([memoryStore.loadMemories(), workspaceStore.load()])
        .then(() => {
          if (selectedMemoryId) {
            const selected = memoryStore.memories.find(
              item => item.id === selectedMemoryId,
            );
            if (selected) {
              setQuery(selected.title);
              setKindFilter(null);
            } else {
              setError(
                'This memory has been deleted. Its earlier excerpt may still appear in conversation history.',
              );
            }
          }
        })
        .catch(reason => setError(String(reason.message ?? reason)));
    }, [selectedMemoryId]),
  );

  const startEdit = (memory: MemoryRecord) => {
    setAdding(false);
    setError(null);
    setEditingId(memory.id);
    setDraftTitle(memory.title);
    setDraftContent(memory.content);
    setDraftKind(memory.kind);
    setDraftPinned(memory.pinnedToIndex);
    setDraftProjectId(projectIdFor(memory));
  };

  const startAdd = () => {
    setEditingId(null);
    setError(null);
    setDraftTitle('');
    setDraftContent('');
    setDraftKind('fact');
    setDraftPinned(false);
    setAdding(true);
    setDraftProjectId(workspaceStore.activeProjectId);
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
        scope: draftProjectId ? `project:${draftProjectId}` : 'global',
      });
      setEditingId(null);
      if (draftProjectId) {
        await workspaceStore.linkResource(draftProjectId, {
          kind: 'memory',
          id,
          title: draftTitle,
        });
      } else {
        await workspaceStore.unlinkResource('memory', id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const saveAdd = async () => {
    setError(null);
    try {
      const created = await memoryStore.addMemory({
        kind: draftKind,
        title: draftTitle,
        content: draftContent,
        pinnedToIndex: draftPinned,
        scope: draftProjectId ? `project:${draftProjectId}` : 'global',
      });
      setAdding(false);
      if (draftProjectId) {
        try {
          await workspaceStore.linkResource(draftProjectId, {
            kind: 'memory',
            id: created.id,
            title: created.title,
          });
        } catch (reason) {
          // Scope is stored atomically with the note; a failed navigation link
          // cannot broaden access or discard the user's saved content.
          setError(
            `Memory saved with its scope, but the project link needs retrying: ${(reason as Error).message}`,
          );
        }
      }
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

  const partialLink =
    ready &&
    (adding || editingId) &&
    draftContent.match(/\[\[([^\n[\]]{0,180})$/u);
  const suggestions = partialLink
    ? linkSuggestions(
        partialLink[1],
        memoryStore.memories,
        connectionScope,
        draftProjectId ? 'project:' + draftProjectId : 'global',
        editingId,
        draftTitle,
      )
    : [];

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
        placeholder="Type [[ to link another memory"
        value={draftContent}
        onChangeText={setDraftContent}
        mode="outlined"
        multiline
      />
      {suggestions.length ? (
        <View style={styles.editorActions}>
          {suggestions.map(note => (
            <Button
              key={note.id}
              compact
              icon="link"
              mode="contained-tonal"
              testID={`memory-link-${note.id}`}
              accessibilityLabel={`Link to ${note.title}`}
              onPress={() =>
                setDraftContent(
                  draftContent.slice(0, draftContent.lastIndexOf('[[')) +
                    '[[' +
                    note.title +
                    ']] ',
                )
              }>
              {note.title}
            </Button>
          ))}
        </View>
      ) : null}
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
        {draftPinned ? 'Pinned within its scope ✓' : 'Pin within its scope'}
      </Button>
      <ProjectPicker
        value={draftProjectId}
        onChange={setDraftProjectId}
        label="Memory scope"
      />
      <Text>
        A project limits this memory to conversations in that project.
        Unassigned memories can be used across projects. Removing a project does
        not broaden the scope of its saved memories.
      </Text>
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
    const projectId = projectIdFor(item);
    const scope = connectionScope(item, projectId);
    return (
      <ThreadSection style={styles.card}>
        <View style={styles.cardHeading}>
          <View style={styles.cardCopy}>
            <Text variant="labelSmall" style={styles.kindLabel}>
              {KIND_LABELS[item.kind]}
              {item.pinnedToIndex ? ' · Pinned within scope' : ''}
            </Text>
            <Text accessibilityRole="header" variant="titleLarge">
              {item.title}
            </Text>
          </View>
          {!isEditing ? (
            <View style={styles.editorActions}>
              <IconButton
                testID={`memory-edit-${item.id}`}
                icon="pencil-outline"
                accessibilityLabel={`Edit ${item.title}`}
                onPress={() => startEdit(item)}
              />
              <IconButton
                testID={`memory-delete-${item.id}`}
                icon="delete-outline"
                accessibilityLabel={`Delete ${item.title}`}
                onPress={() => confirmDelete(item)}
              />
            </View>
          ) : null}
        </View>
        {isEditing ? (
          renderEditor(false, () => {
            void saveEdit(item.id);
          })
        ) : (
          <>
            <Text style={styles.content}>{item.content}</Text>
            <Text variant="labelSmall">
              {projectId
                ? (projects.get(projectId) ??
                  'Archived project · excluded from other chats')
                : item.scope && item.scope !== 'global'
                  ? 'Scope needs review · excluded from chats'
                  : 'Available across projects'}
            </Text>
            {scope && memoryStore.memories.length > 1 ? (
              <Button
                compact
                mode="text"
                icon="graph-outline"
                style={styles.connectionsButton}
                testID={`memory-connections-${item.id}`}
                accessibilityLabel={`Connections for ${item.title}`}
                onPress={() => setTrail({scope, ids: [item.id]})}>
                Connections
              </Button>
            ) : null}
          </>
        )}
      </ThreadSection>
    );
  };

  if (!memoryStore.loaded) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <ThreadPage
          title="Memories"
          description="Loading the context you've saved…"
          scroll={false}>
          <AccessibleActivityIndicator
            style={styles.loading}
            color={theme.colors.champagne}
            accessibilityLabel={l10n.accessibility.loadingMemories}
            announceOnMount
          />
        </ThreadPage>
      </SafeAreaView>
    );
  }

  const filteredMemories = [...memoryStore.memories]
    .filter(
      memory =>
        (!kindFilter || memory.kind === kindFilter) &&
        `${memory.title} ${memory.content}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.pinnedToIndex) - Number(a.pinnedToIndex) ||
        b.updatedAt - a.updatedAt,
    );

  const connections = focus
    ? connectionsFor(focus, memoryStore.memories, connectionScope)
    : [];

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ThreadPage
        title="Memories"
        description="Review, edit or delete what your assistant remembers."
        scroll={false}
        action={
          !adding && editingId === null ? (
            <Button
              testID="memory-add-button"
              mode="contained"
              icon="plus"
              onPress={startAdd}>
              Add memory
            </Button>
          ) : undefined
        }>
        <FlatList
          data={filteredMemories}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={styles.listHeader}>
              {error && !adding && editingId === null ? (
                <Text
                  accessibilityRole="alert"
                  style={{color: theme.colors.error}}>
                  {error}
                </Text>
              ) : null}
              <TextInput
                testID="memory-search"
                label="Find a memory"
                value={query}
                onChangeText={setQuery}
                mode="outlined"
              />
              <View style={styles.editorActions}>
                <Button
                  compact
                  mode={kindFilter === null ? 'contained-tonal' : 'text'}
                  onPress={() => setKindFilter(null)}>
                  All {memoryStore.memories.length}
                </Button>
                {KIND_ORDER.map(kind => (
                  <Button
                    key={kind}
                    testID={`memory-filter-${kind}`}
                    compact
                    mode={kindFilter === kind ? 'contained-tonal' : 'text'}
                    onPress={() => setKindFilter(kind)}>
                    {KIND_LABELS[kind]}
                  </Button>
                ))}
              </View>
              {adding ? (
                <ThreadSection
                  title="New memory"
                  description="Choose what should travel into future conversations.">
                  {renderEditor(true, () => {
                    void saveAdd();
                  })}
                </ThreadSection>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            !adding ? (
              <Animated.View entering={fadeInEntering} style={styles.empty}>
                <ThreadAvatar size={88} aiState="IDLE" paused />
                <Text variant="titleMedium">
                  {memoryStore.memories.length
                    ? 'No matching memories'
                    : 'No memories yet'}
                </Text>
                <Text variant="bodyMedium" style={styles.emptySub}>
                  {memoryStore.memories.length
                    ? 'Try another word or memory type.'
                    : 'Add a fact, preference, decision, or page. Memories stay on this device and can be edited or deleted at any time.'}
                </Text>
              </Animated.View>
            ) : null
          }
        />
      </ThreadPage>
      <Sheet
        title="Connections"
        isVisible={!!focus}
        onClose={() => setTrail(null)}
        snapPoints={['70%', '92%']}>
        {trail && focus ? (
          <Sheet.ScrollView
            key={focus.id}
            contentContainerStyle={styles.connections}>
            {trail.ids.length > 1 ? (
              <Button
                compact
                icon="arrow-left"
                style={styles.connectionsButton}
                onPress={() =>
                  setTrail({...trail, ids: trail.ids.slice(0, -1)})
                }>
                Previous memory
              </Button>
            ) : null}
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              variant="titleLarge">
              {focus.title}
            </Text>
            <Text selectable>{focus.content}</Text>
            {connections.map(({note, reason, icon}) => (
              <WorkspaceLink
                key={note.id}
                title={note.title}
                description={reason}
                icon={icon}
                testID={`memory-open-${note.id}`}
                onPress={() =>
                  setTrail({...trail, ids: [...trail.ids, note.id].slice(-20)})
                }
              />
            ))}
            <Text style={styles.hint}>
              {!connections.length ? 'No connections yet. ' : ''}
              Type [[Memory title]] in a note to link it to another memory in
              the same scope.
            </Text>
          </Sheet.ScrollView>
        ) : null}
      </Sheet>
    </SafeAreaView>
  );
});
