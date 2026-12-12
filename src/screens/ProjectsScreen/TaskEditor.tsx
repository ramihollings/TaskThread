import React, {useMemo, useRef, useState} from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {ThreadSection} from '../../components/ThreadScaffold';
import {
  SuprButton,
  SuprChip,
  SuprInput,
  useSuprTheme,
} from '../../components/SuprSurface';
import {ProjectPicker} from '../../components/ProjectPicker';
import NativeShareInbox from '../../specs/NativeShareInbox';
import {workspaceStore, type WorkspaceStore} from '../../store/WorkspaceStore';
import {
  formatTaskDeadline,
  parseReminder,
  parseTaskDeadline,
} from '../../services/workspace/parseReminder';
import {
  TASK_STATUS_LABELS,
  WORKSPACE_LIMITS,
  type AddWorkspaceTask,
  type TaskStatus,
  type WorkspaceTask,
} from '../../services/workspace/types';

export function useWorkspaceOperation() {
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const perform = async (operation: () => Promise<unknown>) => {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await operation();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'That change could not be saved. Please try again.',
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  return {busy, error, setError, perform};
}

export const WorkspaceEditor: React.FC<{
  title: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  children: React.ReactNode;
}> = ({title, busy, error, onClose, children}) => {
  const supr = useSuprTheme();
  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={() => {
        if (!busy) {
          onClose();
        }
      }}>
      <SafeAreaView
        style={[styles.root, {backgroundColor: supr.colors.background}]}>
        <View
          style={[
            styles.editorHeader,
            {borderBottomColor: supr.colors.border},
          ]}>
          <Text
            accessibilityRole="header"
            style={[
              styles.taskTitle,
              {
                color: supr.colors.text,
                fontSize: supr.typography.sizes.xl.fontSize,
                lineHeight: supr.typography.sizes.xl.lineHeight,
                fontWeight: supr.typography.weights.bold,
              },
            ]}>
            {title}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close editor"
            disabled={busy}
            onPress={onClose}
            style={[
              styles.iconCircle,
              {
                backgroundColor: supr.colors.surfaceRaised,
                borderColor: supr.colors.border,
              },
            ]}>
            <Icon name="close" size={18} color={supr.colors.text} />
          </Pressable>
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.editorContent}>
          {error ? (
            <Text
              accessibilityRole="alert"
              style={{
                color: supr.colors.danger,
                fontSize: supr.typography.sizes.sm.fontSize,
                lineHeight: supr.typography.sizes.sm.lineHeight,
              }}>
              {error}
            </Text>
          ) : null}
          {children}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {flex: 1},
  taskTitle: {flex: 1, minWidth: 0},
  editorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editorContent: {padding: 20, gap: 16, paddingBottom: 40},
  row: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8},
});

export type TaskDraft = AddWorkspaceTask & {id?: string; status?: TaskStatus};

export function TaskEditor({
  initial,
  store = workspaceStore,
  onClose,
  onSaved,
}: {
  initial: TaskDraft;
  store?: WorkspaceStore;
  onClose: () => void;
  onSaved: (task: WorkspaceTask) => void;
}) {
  const theme = useSuprTheme();
  const {busy, error, perform} = useWorkspaceOperation();
  const [title, setTitle] = useState(initial.title);
  const [status, setStatus] = useState<TaskStatus>(initial.status ?? 'todo');
  const [projectId, setProjectId] = useState(initial.projectId ?? null);
  const [manualDate, setManualDate] = useState(
    initial.id || initial.dueAt != null
      ? formatTaskDeadline(initial.dueAt ?? null)
      : null,
  );
  // Freeze relative times until the wording changes. Opening a picker or
  // saving a task cannot silently shift the time the user reviewed.
  const suggestion = useMemo(
    () => (manualDate === null ? parseReminder(title) : null),
    [manualDate, title],
  );
  const taskTitle = (suggestion?.title ?? title).trim();
  const date =
    manualDate ??
    formatTaskDeadline(suggestion?.startsAt ?? suggestion?.dueAt ?? null);
  const timed = !!suggestion?.startsAt || /^\d{4}-\d{2}-\d{2}\s+\S/.test(date);
  const offerCalendar =
    timed && status !== 'done' && !!NativeShareInbox?.draftCalendarEvent;
  const save = (calendar = false) =>
    perform(async () => {
      const dueAt =
        initial.id && date === formatTaskDeadline(initial.dueAt ?? null)
          ? (initial.dueAt ?? null)
          : (suggestion?.startsAt ?? parseTaskDeadline(date));
      if (calendar && (dueAt === null || dueAt <= Date.now()))
        throw new Error('Choose a future time to open Calendar.');
      const fields = {title: taskTitle, projectId, dueAt};
      const task = initial.id
        ? await store.updateTask(initial.id, {...fields, status})
        : await store.addTask({
            ...fields,
            source: initial.source,
            sourceActionId: initial.sourceActionId,
          });
      if (calendar && dueAt !== null) {
        try {
          await NativeShareInbox!.draftCalendarEvent(taskTitle, dueAt);
        } catch {
          Alert.alert(
            'Task saved',
            'Calendar could not open. No alert was set. Edit the task to try again.',
          );
        }
      }
      onSaved(task);
    });

  return (
    <WorkspaceEditor
      title={initial.id ? 'Edit task' : 'Add task'}
      busy={busy}
      error={error}
      onClose={onClose}>
      <ThreadSection
        title={initial.id ? 'Shape the next step' : 'One clear next step'}
        description={
          initial.id
            ? 'Add a time after the date, like 15:30.'
            : 'Try “Call Sam tomorrow at 3 pm” or “Check the oven in 20 minutes”.'
        }>
        <SuprInput
          label="Task title"
          accessibilityLabel="Task title"
          value={title}
          maxLength={WORKSPACE_LIMITS.taskTitle}
          onChangeText={setTitle}
        />
        {suggestion ? (
          <View>
            <Text
              accessibilityLiveRegion="polite"
              style={{color: theme.colors.text}}>
              {taskTitle || 'Add a task title'} · {date}
            </Text>
            <View style={styles.row}>
              <SuprButton
                variant="ghost"
                size="sm"
                disabled={busy}
                onPress={() => setManualDate('')}>
                Keep original text
              </SuprButton>
            </View>
          </View>
        ) : null}
        <ProjectPicker
          store={store}
          value={projectId}
          disabled={busy}
          onChange={setProjectId}
        />
        <SuprInput
          label="Due date (YYYY-MM-DD)"
          accessibilityLabel="Due date (YYYY-MM-DD)"
          placeholder="Optional · add HH:mm for a time"
          autoCapitalize="none"
          value={date}
          maxLength={20}
          onChangeText={value => {
            if (suggestion) setTitle(suggestion.title);
            setManualDate(value || (initial.id ? '' : null));
          }}
        />
        {initial.id ? (
          <View style={styles.row}>
            {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map(option => (
              <SuprChip
                key={option}
                selected={status === option}
                onPress={() => {
                  if (!busy) setStatus(option);
                }}>
                {TASK_STATUS_LABELS[option]}
              </SuprChip>
            ))}
          </View>
        ) : null}
        {timed ? (
          <Text style={{color: theme.colors.textMuted}}>
            {offerCalendar
              ? 'To get an alert, open Calendar with this title and time, choose an alert and save there.'
              : 'This task shows the time without sending an alert.'}
          </Text>
        ) : null}
        {offerCalendar ? (
          <SuprButton
            disabled={busy || !taskTitle}
            onPress={() => {
              void save(true);
            }}>
            Save and open Calendar
          </SuprButton>
        ) : null}
        <View style={styles.row}>
          <SuprButton
            variant={offerCalendar ? 'outline' : 'primary'}
            disabled={busy || !taskTitle}
            onPress={() => {
              void save();
            }}>
            Save task
          </SuprButton>
          <SuprButton variant="ghost" disabled={busy} onPress={onClose}>
            Cancel
          </SuprButton>
        </View>
      </ThreadSection>
    </WorkspaceEditor>
  );
}
