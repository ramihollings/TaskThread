import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AppState,
  DeviceEventEmitter,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import {Button, Text, TextInput} from 'react-native-paper';
import {SafeAreaView} from 'react-native-safe-area-context';
import {observer} from 'mobx-react-lite';
import {LocalKnotReview} from '../../screens/KnotReview';
import {fromIntake} from '../../services/inbox/items';
import {inbox} from '../../services/inbox/store';
import {interests} from '../../services/interests/store';
import {
  previewInput,
  previewFile,
  type Intake,
} from '../../services/notebook/intake';
import {threadHubStore} from '../../store/ThreadHubStore';
import {workspaceSyncStore as sync} from '../../store/WorkspaceSyncStore';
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

type Action =
  | 'inbox'
  | 'preview'
  | 'note'
  | 'read'
  | 'import'
  | 'saveText'
  | 'taskSaved'
  | 'dismiss';
const instructions: Record<SharedItem['kind'], string> = {
  image:
    'Read Latin-script text on this device. Check the words before saving. You can keep a private preview when you save a knot.',
  text: 'Check the words and links before saving. Links stay unopened in your reading inbox.',
  audio:
    'Keep this audio in Capture. Transcribe it when you are ready. Importing does not send it to a provider.',
  document:
    'Add to Documents to see the whole file in your reading inbox, or review an excerpt for a thread.',
  error: 'The source app could not provide a supported item.',
};

const ShareReview = ({
  navigate,
}: {
  navigate: (route: string, params?: any) => void;
}) => {
  const theme = useTheme();
  const uid = threadHubStore.user?.uid;
  const syncs =
    !!uid && sync.enabled && sync.includeInterests && sync.owner === uid;
  const [review, show] = useState<Intake>();
  const [keepImage, setKeepImage] = useState(false);
  const reading = useRef<AbortController | null>(null);
  useEffect(() => {
    show(undefined);
    setKeepImage(false);
    return () => reading.current?.abort();
  }, [uid, syncs]);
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
          reading.current?.abort();
          show(undefined);
          reviewing.current = next?.id;
          setText(next?.text ?? '');
          setCreatingTask(false);
          setKeepImage(false);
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
  const run = async (action: Action, approved?: string) => {
    if (!item || locked.current || (completed && action !== 'dismiss')) return;
    locked.current = true;
    setWorking(action);
    setError(null);
    try {
      if (action === 'preview') {
        const request = new AbortController();
        reading.current = request;
        const data =
          item.kind === 'document'
            ? await previewFile(item, request.signal)
            : previewInput(text);
        await interests.load();
        if (request.signal.aborted || reviewing.current !== item.id) return;
        if (!interests.ready) throw Error('Couldn’t open Notebook. Try again.');
        setKeepImage(false);
        show(
          data.kind === 'text'
            ? {
                ...data,
                source:
                  item.kind === 'image' ? 'Text from image' : 'Shared text',
              }
            : data,
        );
        return;
      }
      if (action === 'read') {
        const result = await readSharedImage(item);
        if (mounted.current && reviewing.current === item.id) setText(result);
        return;
      }
      if (action === 'inbox') {
        const copy = fromIntake(previewInput(text));
        await inbox.load();
        if (!mounted.current || reviewing.current !== item.id) return;
        if (!(await inbox.add(copy)))
          throw Error(inbox.notice || 'Couldn’t add this item.');
      }
      if (action === 'import') await importSharedItem(item, text, navigate);
      if (action === 'note') {
        if (!review || !approved || reviewing.current !== item.id) return;
        if (item.kind === 'image' && keepImage) {
          if (!reading.current) return;
          await importSharedItem(
            item,
            approved,
            navigate,
            'note',
            reading.current.signal,
          );
        } else {
          await importSharedItem(item, approved, navigate, 'note');
        }
        show(undefined);
      }
      if (action === 'saveText')
        await importSharedItem(item, text, navigate, 'document');
      if (action !== 'dismiss' && reviewing.current === item.id)
        setCompleted(true);
      if (action === 'inbox') navigate(ROUTES.ACTIVITY, {section: 'inbox'});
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
        if (review && !busy) show(undefined);
        else if (!busy) {
          void run('dismiss');
        }
      }}>
      <SafeAreaView
        style={[styles.root, {backgroundColor: theme.colors.background}]}>
        <ScrollView
          key={review ? 'review' : 'share'}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled">
          {review ? (
            <>
              {image && (
                <View
                  style={[styles.preview, {borderColor: theme.colors.outline}]}>
                  <Image
                    source={{uri: 'file://' + item.uri}}
                    resizeMode="contain"
                    resizeMethod="resize"
                    style={styles.thumbnail}
                  />
                  <View style={styles.copy}>
                    <Text variant="titleSmall">Keep image preview</Text>
                    <Text
                      variant="bodySmall"
                      style={{color: theme.colors.textSecondary}}>
                      Saves the full frame on this phone, including details
                      omitted from your text. Excluded from sync and exports.
                    </Text>
                  </View>
                  <Switch
                    accessibilityLabel="Keep image preview"
                    accessibilityState={{checked: keepImage}}
                    value={keepImage}
                    disabled={busy}
                    onValueChange={setKeepImage}
                  />
                </View>
              )}
              <LocalKnotReview
                key={item.id}
                review={review}
                syncs={syncs}
                pending={busy}
                save={approved => run('note', approved)}
              />
              {error && (
                <Text
                  accessibilityRole="alert"
                  style={{color: theme.colors.error}}>
                  {error}
                </Text>
              )}
              <Button
                disabled={busy}
                onPress={() => {
                  show(undefined);
                  setError(null);
                }}>
                Back to share
              </Button>
            </>
          ) : (
            <>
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
                  {length > 4000
                    ? 'Trim to 4,000 characters for the inbox or a knot.'
                    : 'Trim to ' +
                      WORKSPACE_LIMITS.taskTitle +
                      ' characters for a task.'}{' '}
                  Save all the text to Documents to keep a longer copy.
                </Text>
              ) : null}
              {item.kind === 'document' || item.kind === 'audio' ? (
                <Text>
                  {(item.size / 1024 / 1024).toFixed(1)} MiB · temporary local
                  copy
                </Text>
              ) : null}
              {error || item.error ? (
                <Text
                  accessibilityRole="alert"
                  style={{color: theme.colors.error}}>
                  {error ?? item.error}
                </Text>
              ) : null}
              {completed ? (
                <Text>
                  Imported successfully. Remove the temporary shared copy to
                  finish.
                </Text>
              ) : null}
              <View style={styles.actions}>
                {canUse ? (
                  <>
                    {editable && (
                      <Button
                        mode="contained"
                        disabled={disabled || length > 4000}
                        loading={working === 'inbox'}
                        onPress={() => run('inbox')}>
                        Add to reading inbox
                      </Button>
                    )}
                    {(editable || item.kind === 'document') && (
                      <Button
                        mode={editable ? 'outlined' : 'contained'}
                        disabled={disabled || length > 4000}
                        loading={working === 'preview'}
                        onPress={() => run('preview')}>
                        Review knot
                      </Button>
                    )}
                    <Button
                      mode={item.kind === 'audio' ? 'contained' : 'outlined'}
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
                Pending shares expire after 24 hours and may be removed by
                Android when storage is low.{' '}
                {items.length > 1 ? `${items.length - 1} more waiting.` : ''}
              </Text>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};
export const ShareIntakeReview = observer(ShareReview);
const styles = StyleSheet.create({
  root: {flex: 1},
  content: {
    padding: 24,
    gap: 18,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  preview: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    alignItems: 'center',
  },
  thumbnail: {width: 54, height: 70, borderRadius: 8},
  copy: {flex: 1, gap: 4},
  image: {height: 190, width: '100%', borderRadius: 12},
  editor: {minHeight: 112},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
});
