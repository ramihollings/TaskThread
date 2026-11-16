/* eslint-disable no-void */
import React, {useEffect, useState} from 'react';
import {Button, Text, TextInput} from 'react-native-paper';
import {observer} from 'mobx-react';
import {ProjectPicker} from '../../../components/ProjectPicker';
import {ThreadSection} from '../../../components/ThreadScaffold';
import {actionSuggestions} from '../../../services/meetings/review';
import {parseTaskDueDate} from '../../../services/workspace/taskDates';
import {workspaceStore} from '../../../store/WorkspaceStore';
import type {MeetingStore} from '../../../store/MeetingStore';
import {useTheme} from '../../../hooks/useTheme';
export const MeetingTaskPanel = observer(({store}: {store: MeetingStore}) => {
  const theme = useTheme();
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [sourceAction, setSourceAction] = useState<string | undefined>();
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const selected = store.selected;
  const selectedId = selected?.id;
  const workspaceLoaded = workspaceStore.loaded;
  useEffect(() => {
    void workspaceStore.load().catch(e => setMessage(String(e)));
  }, []);
  useEffect(() => {
    setTitle('');
    setDue('');
    setSourceAction(undefined);
    setMessage(null);
    setProjectId(
      selectedId
        ? (workspaceStore.projectForResource('meeting', selectedId)?.id ??
            workspaceStore.activeProjectId)
        : null,
    );
  }, [selectedId, workspaceLoaded]);
  if (!selected) {
    return null;
  }
  const add = async () => {
    if (saving || !title.trim()) {
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const source = {
        kind: 'meeting' as const,
        id: selected.id,
        title: selected.title,
      };
      await workspaceStore.addTask({
        title: title.trim(),
        dueAt: parseTaskDueDate(due),
        projectId,
        source,
        sourceActionId: sourceAction,
      });
      setMessage('Task saved to Projects with a link to this meeting.');
      setTitle('');
      setDue('');
      setSourceAction(undefined);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <ThreadSection
      title="Make the next step yours"
      description="Review a suggested action or write your own. Choose any project and due date yourself; nothing is scheduled automatically.">
      {actionSuggestions(store.summaryDraft).map((action, index) => (
        <Button
          key={`${index}-${action}`}
          disabled={saving || store.isBusy}
          onPress={() => {
            setTitle(action);
            setSourceAction(`action:${action}`);
            setMessage(null);
          }}>
          Review: {action}
        </Button>
      ))}
      <TextInput
        testID="meeting-task-title"
        label="Task to create"
        value={title}
        onChangeText={setTitle}
        maxLength={500}
        multiline
        mode="outlined"
        disabled={saving || store.isBusy}
      />
      <TextInput
        testID="meeting-task-due"
        label="Due date · optional (YYYY-MM-DD)"
        value={due}
        onChangeText={setDue}
        maxLength={10}
        mode="outlined"
        disabled={saving || store.isBusy}
      />
      <ProjectPicker
        value={projectId}
        onChange={setProjectId}
        disabled={saving || store.isBusy}
        label="Task project"
      />
      <Button
        mode="contained"
        disabled={!title.trim() || saving || store.isBusy}
        loading={saving}
        onPress={() => {
          void add();
        }}>
        Create reviewed task
      </Button>
      <Button
        disabled={!projectId || saving || store.isBusy}
        onPress={() => {
          if (!projectId) {
            return;
          }
          setSaving(true);
          void workspaceStore
            .linkResource(projectId, {
              kind: 'meeting',
              id: selected.id,
              title: selected.title,
            })
            .then(() =>
              setMessage(
                'Meeting linked to the selected project. Its previous project link, if any, was replaced.',
              ),
            )
            .catch(e => setMessage(String(e)))
            .finally(() => setSaving(false));
        }}>
        Link meeting to selected project
      </Button>
      {message ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{color: theme.colors.textSecondary}}>
          {message}
        </Text>
      ) : null}
    </ThreadSection>
  );
});
