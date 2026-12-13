import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AppState,
  DeviceEventEmitter,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {Button, Text, TextInput} from 'react-native-paper';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useTheme} from '../../hooks/useTheme';
import {ThreadAvatar} from '../ThreadAvatar';
import {TaskEditor} from '../../screens/ProjectsScreen/TaskEditor';
import {WORKSPACE_LIMITS} from '../../services/workspace/types';
import {ROUTES} from '../../utils/navigationConstants';
import {
  dismissSharedItem,
  importSharedItem,
  readPendingShares,
  readSharedImage,
  type SharedItem,
} from '../../services/share/inbox';

type Action = 'note' | 'read' | 'import' | 'saveText' | 'taskSaved' | 'dismiss';
const instructions: Record<SharedItem['kind'], string> = {
  image:
    'Read Latin-script text on this device. Check the words before using them. Only the edited text goes into your draft, notebook, task or document.',
  text: 'Edit the words before using them. Opening a draft does not send a message.',
  audio:
    'Keep this audio in Capture. Transcribe it when you are ready. Importing does not send it to a provider.',
  document:
    'Add this file to your local document library. Importing does not send its content to a model.',
  error: 'The source app could not provide a supported item.',
};

export const ShareIntakeReview = ({
  navigate,
}: {
  navigate: (route: string, params?: any) => void;
}) => {
  const theme = useTheme();
  const [items, setItems] = useState<SharedItem[]>([]);
  const [text, setText] = useState('');
  const [working, setWorking] = useState<Action | null>(null);
  const locked = useRef(false);
  const [creatingTask, setCreatingTask] = useState(false);
  const busy = working !== null;
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const version = useRef(0);
  const item = items[0];
  const reviewing = useRef<string | undefined>(undefined);
  const refresh = useCallback(async () => {
    const request = ++version.current;
    try {
      const result = await readPendingShares();
      if (mounted.current && request === version.current) {
        // Publish the new item and its editor state together. Background refreshes
        // for the same share must leave the user's edits intact.
        const next = result[0];
        if (reviewing.current !== next?.id) {
          reviewing.current = next?.id;
          setText(next?.text ?? '');
          setCreatingTask(false);
          setCompleted(false);
          setError(null);
        }
        setItems(result);
      }
    } catch (failure) {
      if (mounted.current) {
        setError(failure instanceof Error ? failure.message : String(failure));
      }
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    if (Platform.OS !== 'android') {
      return;
    }
    void refresh();
    const events = DeviceEventEmitter.addListener(
      'TaskThreadShareReady',
      () => {
        void refresh();
      },
    );
    const state = AppState.addEventListener('change', next => {
      if (next === 'active') {
        void refresh();
      }
    });
    return () => {
      mounted.current = false;
      version.current += 1;
      events.remove();
      state.remove();
    };
  }, [refresh]);
  const run = async (action: Action) => {
    if (!item || locked.current || (completed && action !== 'dismiss')) return;
    locked.current = true;
    setWorking(action);
    setError(null);
    try {
      if (action === 'read') {
        setText(await readSharedImage(item));
        return;
      }
      if (action === 'import') await importSharedItem(item, text, navigate);
      if (action === 'note')
        await importSharedItem(item, text, navigate, 'note');
      if (action === 'saveText')
        await importSharedItem(item, text, navigate, 'document');
      if (action !== 'dismiss') setCompleted(true);
      if (action === 'taskSaved') navigate(ROUTES.PROJECTS, {all: true});
      await dismissSharedItem(item.id);
      await refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      locked.current = false;
      setWorking(null);
    }
  };
  if (Platform.OS !== 'android' || !item) return null;
  if (creatingTask) {
    return (
      <TaskEditor
        initial={{title: text.trim(), projectId: null}}
        onClose={() => setCreatingTask(false)}
        onSaved={() => {
          setCreatingTask(false);
          void run('taskSaved');
        }}
      />
    );
  }
  const image = item.kind === 'image';
  const editable = image || item.kind === 'text';
  const length = text.trim().length;
  const tooLong = length > WORKSPACE_LIMITS.taskTitle;
  const disabled = busy || (editable && !length);
  const canUse = item.kind !== 'error' && !completed && (!image || length > 0);
  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={() => {
        if (!busy) {
          void run('dismiss');
        }
      }}>
      <SafeAreaView
        style={[styles.root, {backgroundColor: theme.colors.background}]}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled">
          <ThreadAvatar size={64} paused />
          <Text variant="headlineMedium" accessibilityRole="header">
            Review this share
          </Text>
          <Text variant="titleMedium">{item.name}</Text>
          <Text style={{color: theme.colors.textSecondary}}>
            {instructions[item.kind]}
          </Text>
          {image ? (
            <>
              <Image
                accessible
                accessibilityLabel="Shared image preview"
                style={styles.image}
                source={{uri: 'file://' + item.uri}}
                resizeMethod="resize"
                resizeMode="contain"
              />
              {!length && !completed ? (
                <Button
                  mode="contained"
                  loading={working === 'read'}
                  disabled={busy}
                  onPress={() => run('read')}>
                  Read text on device
                </Button>
              ) : null}
            </>
          ) : null}
          {editable ? (
            <TextInput
              mode="outlined"
              multiline
              label={image ? 'Text from image' : 'Shared text'}
              accessibilityLabel={image ? 'Text from image' : 'Shared text'}
              value={text}
              onChangeText={setText}
              maxLength={100_000}
              disabled={busy || completed}
              style={styles.editor}
            />
          ) : null}
          {editable && tooLong && !completed ? (
            <Text style={{color: theme.colors.textSecondary}}>
              Shorten the text to {WORKSPACE_LIMITS.taskTitle} characters to
              create a task, or save all of it as a document.
            </Text>
          ) : null}
          {item.kind === 'document' || item.kind === 'audio' ? (
            <Text>
              {(item.size / 1024 / 1024).toFixed(1)} MiB · temporary local copy
            </Text>
          ) : null}
          {error || item.error ? (
            <Text accessibilityRole="alert" style={{color: theme.colors.error}}>
              {error ?? item.error}
            </Text>
          ) : null}
          {completed ? (
            <Text>
              Imported successfully. Remove the temporary shared copy to finish.
            </Text>
          ) : null}
          <View style={styles.actions}>
            {canUse ? (
              <>
                <Button
                  mode="contained"
                  loading={working === 'import'}
                  disabled={disabled}
                  onPress={() => run('import')}>
                  {editable
                    ? 'Open editable draft'
                    : item.kind === 'audio'
                      ? 'Import into Capture'
                      : 'Add to Documents'}
                </Button>
                {editable ? (
                  <>
                    <Button
                      mode="outlined"
                      disabled={disabled || tooLong}
                      onPress={() => setCreatingTask(true)}>
                      Create task
                    </Button>
                    <Button
                      mode="outlined"
                      disabled={disabled || text.trim().length > 4000}
                      loading={working === 'note'}
                      onPress={() => run('note')}>
                      Save to Notebook
                    </Button>
                    <Button
                      mode="outlined"
                      disabled={disabled}
                      loading={working === 'saveText'}
                      onPress={() => run('saveText')}>
                      Save text to Documents
                    </Button>
                  </>
                ) : null}
              </>
            ) : null}
            <Button disabled={busy} onPress={() => run('dismiss')}>
              {completed ? 'Remove temporary copy' : 'Dismiss'}
            </Button>
          </View>
          <Text style={{color: theme.colors.textSecondary}}>
            Pending shares expire after 24 hours and may be removed by Android
            when storage is low.{' '}
            {items.length > 1 ? `${items.length - 1} more waiting.` : ''}
          </Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};
const styles = StyleSheet.create({
  root: {flex: 1},
  content: {
    padding: 24,
    gap: 18,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  image: {height: 190, width: '100%', borderRadius: 12},
  editor: {minHeight: 112},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
});
