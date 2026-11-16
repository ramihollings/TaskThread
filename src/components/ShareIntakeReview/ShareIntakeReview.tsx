import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AppState,
  DeviceEventEmitter,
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
import {
  dismissSharedItem,
  importSharedItem,
  readPendingShares,
  type SharedItem,
} from '../../services/share/inbox';

export const ShareIntakeReview = ({
  navigate,
}: {
  navigate: (route: string, params?: any) => void;
}) => {
  const theme = useTheme();
  const [items, setItems] = useState<SharedItem[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const version = useRef(0);
  const item = items[0];
  const refresh = useCallback(async () => {
    const request = ++version.current;
    try {
      const result = await readPendingShares();
      if (mounted.current && request === version.current) {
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
  useEffect(() => {
    setText(item?.text ?? '');
    setCompleted(false);
    setError(null);
  }, [item?.id, item?.text]);
  const dismiss = async () => {
    if (!item || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await dismissSharedItem(item.id);
      await refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };
  const accept = async () => {
    if (!item || busy || completed) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await importSharedItem(item, text, navigate);
      setCompleted(true);
      await dismissSharedItem(item.id);
      await refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };
  if (Platform.OS !== 'android' || !item) {
    return null;
  }
  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={() => {
        if (!busy) {
          void dismiss();
        }
      }}>
      <SafeAreaView
        style={[styles.root, {backgroundColor: theme.colors.background}]}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled">
          <ThreadAvatar size={92} paused />
          <Text variant="headlineMedium" accessibilityRole="header">
            Bring it into your Thread
          </Text>
          <Text variant="titleMedium">{item.name}</Text>
          <Text style={{color: theme.colors.textSecondary}}>
            {item.kind === 'text'
              ? 'Review the shared words below. Opening a draft does not send a message.'
              : item.kind === 'audio'
                ? 'Keep this audio in Capture. Transcribe it when you are ready; importing does not send it to a provider.'
                : item.kind === 'document'
                  ? 'Add this file to your local document library. Importing does not send its content to a model.'
                  : 'The source app could not provide a supported item.'}
          </Text>
          {item.kind === 'text' ? (
            <TextInput
              mode="outlined"
              multiline
              label="Shared text"
              accessibilityLabel="Shared text"
              value={text}
              onChangeText={setText}
              maxLength={100_000}
              disabled={busy || completed}
              style={styles.editor}
            />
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
            {item.kind !== 'error' && !completed ? (
              <Button
                mode="contained"
                loading={busy}
                disabled={busy || (item.kind === 'text' && !text.trim())}
                onPress={() => {
                  void accept();
                }}>
                {item.kind === 'text'
                  ? 'Open editable draft'
                  : item.kind === 'audio'
                    ? 'Import into Capture'
                    : 'Add to Documents'}
              </Button>
            ) : null}
            <Button
              disabled={busy}
              onPress={() => {
                void dismiss();
              }}>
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
  editor: {minHeight: 180},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
});
