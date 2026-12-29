import React, {useEffect, useState} from 'react';
import {Alert, Keyboard, Platform, StyleSheet, Text} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {WorkspaceLink} from '../navigation/WorkspaceLink';
import {Sheet} from './Sheet';
import {
  SuprButton,
  SuprTabs,
  SuprTabsList,
  SuprTabsTrigger,
  useSuprTheme,
} from './SuprSurface';
import {
  saveArchive,
  openArchive,
  restoreArchive,
} from '../services/vault/backup';
import {indexed} from '../services/vault/rows';
import {
  personalCloud,
  supportsPersonalCloud,
} from '../store/PersonalCloudStore';
import {standalone} from '../config/distribution';
import {workspaceSyncStore as sync} from '../store/WorkspaceSyncStore';

const lastExport = 'TaskThread.backup.lastExport';
const allowed = () =>
  standalone
    ? !supportsPersonalCloud() ||
      (personalCloud.ready && !personalCloud.busy && !personalCloud.host)
    : sync.ready && !sync.busy && !sync.enabled;
const supported = () =>
  indexed && Platform.OS === 'android' && Number(Platform.Version) >= 26;

export function KnowledgeBackup() {
  const [visible, show] = useState(false);
  const [saved, setSaved] = useState<Date>();
  useEffect(() => {
    if (!supported()) return;
    void AsyncStorage.getItem(lastExport)
      .then(stamp => {
        if (stamp && Number.isFinite(Date.parse(stamp))) {
          setSaved(current => current ?? new Date(stamp));
        }
      })
      .catch(() => {});
  }, []);
  if (!supported()) return null;
  const exported = () => {
    // The picker confirms the write. Only the provider can confirm upload.
    const now = new Date();
    setSaved(now);
    void AsyncStorage.setItem(lastExport, now.toISOString()).catch(() => {});
  };
  return (
    <>
      <WorkspaceLink
        title="Back up & restore"
        icon="cloud-lock-outline"
        testID="knowledge-backup"
        description={
          saved
            ? 'Last export · ' + saved.toLocaleString()
            : 'Encrypted backup on your phone or in your cloud storage.'
        }
        onPress={() => show(true)}
      />
      {visible && (
        <Sheet title="Back up & restore" isVisible onClose={() => show(false)}>
          <BackupForm onExport={exported} onClose={() => show(false)} />
        </Sheet>
      )}
    </>
  );
}

function BackupForm({
  onExport,
  onClose,
}: {
  onExport: () => void;
  onClose: () => void;
}) {
  const {colors} = useSuprTheme();
  const [busy, setBusy] = useState(false);
  const [password, change] = useState('');
  const [confirmation, confirm] = useState('');
  const [opening, setOpening] = useState(false);
  const [message, tell] = useState('');
  const [preview, review] = useState<Awaited<ReturnType<typeof openArchive>>>();

  function clear() {
    change('');
    confirm('');
    tell('');
    review(undefined);
  }

  const run = async () => {
    if (busy) return;
    Keyboard.dismiss();
    setBusy(true);
    clear();
    try {
      if (preview) {
        await restoreArchive(preview, allowed);
        tell('Library restored on this phone.');
      } else if (opening) {
        // Checking an archive is read-only, even with an active library.
        review(await openArchive(password));
      } else {
        await saveArchive(password);
        onExport();
        tell(
          'Backup exported. If you chose cloud storage, check the upload in your provider’s app.',
        );
      }
    } catch (error) {
      const code = (error as {code?: string} | null)?.code;
      if (code === 'OPERATION_CANCELED' || code === 'DOCUMENT_PICKER_CANCELED')
        return;
      const reason = error instanceof Error ? error.message : '';
      if (reason === 'Archive too large')
        tell('This library exceeds the 16 MiB backup limit.');
      else if (reason === 'Library busy')
        tell('Your library is busy. Try again in a moment.');
      else if (reason === 'Disable sync first')
        tell(
          standalone
            ? 'Disconnect cloud sync before restoring a backup.'
            : 'Pause sync before restoring a backup.',
        );
      else if (reason === 'Use an empty library')
        tell(
          'Restore needs an empty Notebook and reading list. Nothing was replaced.',
        );
      else if (preview)
        tell('Couldn’t restore this backup. Check your storage space.');
      else if (opening)
        tell('Couldn’t open this backup. Check the file and passphrase.');
      else tell('Backup failed. Check storage space and try again.');
    } finally {
      setBusy(false);
    }
  };

  const input = {
    style: [styles.input, {color: colors.text, borderColor: colors.border}],
    secureTextEntry: true,
    autoCorrect: false,
    autoCapitalize: 'none' as const,
    maxLength: 256,
    editable: !busy,
    placeholderTextColor: colors.textMuted,
  };
  const mismatch = !opening && password !== confirmation;
  return (
    <Sheet.ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.stack}>
      {preview ? (
        <>
          <Text accessibilityRole="header" style={{color: colors.text}}>
            Backup verified
          </Text>
          <Text accessibilityLiveRegion="polite" style={{color: colors.text}}>
            {preview.notes.length} knots · {preview.saved.length} saved stories
            · {preview.reading.copies.length} reading copies
          </Text>
          <Text style={{color: colors.textMuted}}>
            Nothing has changed. Restore requires an empty Notebook and reading
            list with sync off.
          </Text>
          <SuprButton size="lg" onPress={onClose}>
            Done
          </SuprButton>
          <SuprButton
            size="lg"
            variant="secondary"
            onPress={() =>
              Alert.alert(
                'Restore this library?',
                'Only restore a backup you trust. This adds its contents to this phone.',
                [
                  {text: 'Cancel', style: 'cancel'},
                  {text: 'Restore', onPress: run},
                ],
              )
            }>
            Restore backup
          </SuprButton>
        </>
      ) : (
        <>
          <SuprTabs
            value={opening ? 'open' : 'save'}
            onValueChange={mode => {
              if (busy || (mode === 'open') === opening) return;
              clear();
              setOpening(mode === 'open');
            }}>
            <SuprTabsList>
              <SuprTabsTrigger value="save" label="Back up" />
              <SuprTabsTrigger value="open" label="Check & restore" />
            </SuprTabsList>
          </SuprTabs>
          <Text style={{color: colors.text}}>
            {opening
              ? 'Read a .ttbackup file from your phone or cloud. You can check the contents without restoring.'
              : 'Keep the encrypted copy on this phone or choose a cloud folder such as Drive if available. Later changes won’t sync.'}
          </Text>
          {!opening && (
            <Text style={{color: colors.textMuted}}>
              Includes notes, saved stories and URLs, reading copies, thread
              history and collection references up to 16 MiB. Excludes
              subscriptions, original files, previews, accounts and models.
            </Text>
          )}
          <Sheet.TextInput
            {...input}
            accessibilityLabel="Backup passphrase"
            placeholder="Passphrase"
            value={password}
            onChangeText={change}
          />
          {!opening && (
            <>
              <Sheet.TextInput
                {...input}
                accessibilityLabel="Confirm backup passphrase"
                placeholder="Confirm passphrase"
                value={confirmation}
                onChangeText={confirm}
              />
              <Text
                style={{color: colors.textMuted}}
                accessibilityLiveRegion="polite">
                {mismatch && confirmation
                  ? 'Passphrases don’t match.'
                  : 'Use at least 12 characters. Keep the passphrase separately. It can’t be recovered.'}
              </Text>
            </>
          )}
          <SuprButton
            size="lg"
            disabled={busy || password.trim().length < 12 || mismatch}
            onPress={run}>
            {busy
              ? 'Working…'
              : opening
                ? 'Check backup'
                : 'Choose where to save'}
          </SuprButton>
          {!!message && (
            <Text accessibilityLiveRegion="polite" style={{color: colors.text}}>
              {message}
            </Text>
          )}
        </>
      )}
    </Sheet.ScrollView>
  );
}
const styles = StyleSheet.create({
  stack: {gap: 12, padding: 20},
  input: {padding: 12, borderRadius: 14, borderWidth: 1, minHeight: 48},
});
