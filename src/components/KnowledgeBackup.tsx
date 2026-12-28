import React, {useState} from 'react';
import {Alert, Platform, StyleSheet, Text, TextInput, View} from 'react-native';
import {SuprButton, useSuprTheme} from './SuprSurface';
import {
  saveArchive,
  openArchive,
  restoreArchive,
} from '../services/vault/backup';
import {indexed} from '../services/vault/rows';
import {standalone} from '../config/distribution';
import {workspaceSyncStore as sync} from '../store/WorkspaceSyncStore';

const allowed = () => standalone || (sync.ready && !sync.busy && !sync.enabled);
export function KnowledgeBackup() {
  const {colors} = useSuprTheme();
  const [visible, show] = useState(false);
  const [busy, setBusy] = useState(false);
  const [password, change] = useState('');
  const [confirmation, confirm] = useState('');
  const [restoring, restore] = useState(false);
  const [message, tell] = useState('');
  if (!indexed || Platform.OS !== 'android' || Number(Platform.Version) < 26)
    return null;
  function clear() {
    change('');
    confirm('');
    tell('');
  }
  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!restoring) {
        await saveArchive(password);
        clear();
        tell('Encrypted backup saved. Keep the passphrase separately.');
        return;
      }
      if (!allowed()) throw Error('Disable sync first');
      const data = await openArchive(password);
      clear();
      const proceed = await new Promise<boolean>(resolve =>
        Alert.alert(
          'Restore this library?',
          data.notes.length +
            ' knots · ' +
            data.saved.length +
            ' saved stories · ' +
            data.reading.copies.length +
            ' reading copies. Restore only a backup you trust.',
          [
            {text: 'Cancel', onPress: () => resolve(false)},
            {text: 'Restore', onPress: () => resolve(true)},
          ],
          {cancelable: false},
        ),
      );
      if (proceed) {
        await restoreArchive(data, allowed);
        tell('Library restored on this phone.');
      }
    } catch (e) {
      const code = (e as {code?: string}).code;
      if (code === 'OPERATION_CANCELED' || code === 'DOCUMENT_PICKER_CANCELED')
        return;
      if (
        e instanceof Error &&
        [
          'Disable sync first',
          'Use an empty library',
          'Library busy',
          'Archive too large',
        ].includes(e.message)
      )
        tell(
          e.message === 'Archive too large'
            ? 'This library exceeds the 16 MiB backup limit.'
            : e.message + '.',
        );
      else
        tell(
          restoring
            ? 'Couldn’t open this backup. Check the file and passphrase.'
            : 'Backup failed. Check storage space and try again.',
        );
    } finally {
      setBusy(false);
    }
  };
  const inputStyle = [
    styles.input,
    {color: colors.text, borderColor: colors.border},
  ];
  return (
    <View style={styles.stack}>
      <SuprButton
        variant="ghost"
        disabled={busy}
        onPress={() => {
          clear();
          show(!visible);
        }}>
        {visible ? 'Close backup' : 'Encrypted backup'}
      </SuprButton>
      {visible && (
        <>
          <Text style={{color: colors.textMuted}}>
            Includes notes, saved stories and source URLs, reading copies,
            thread history and collection references up to 16 MiB. Excludes
            subscriptions, original files, image previews, mail accounts and
            models. Use a private folder.
          </Text>
          <SuprButton
            disabled={busy}
            variant="secondary"
            size="sm"
            onPress={() => {
              clear();
              restore(!restoring);
            }}>
            {restoring
              ? 'Switch to creating a backup'
              : 'Switch to restoring a backup'}
          </SuprButton>
          <Text style={{color: colors.text}}>
            {restoring
              ? 'Restore requires an empty Notebook and reading list with sync off.'
              : 'Choose a unique passphrase of at least 12 characters. A lost passphrase cannot be recovered.'}
          </Text>
          <TextInput
            style={inputStyle}
            accessibilityLabel="Backup passphrase"
            placeholder="Passphrase"
            placeholderTextColor={colors.textMuted}
            secureTextEntry
            autoCorrect={false}
            maxLength={256}
            editable={!busy}
            value={password}
            onChangeText={change}
          />
          {!restoring && (
            <TextInput
              style={inputStyle}
              accessibilityLabel="Confirm backup passphrase"
              placeholder="Confirm passphrase"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              autoCorrect={false}
              maxLength={256}
              editable={!busy}
              value={confirmation}
              onChangeText={confirm}
            />
          )}
          <SuprButton
            disabled={
              busy ||
              password.trim().length < 12 ||
              (!restoring && password !== confirmation)
            }
            onPress={run}>
            {busy
              ? 'Working…'
              : restoring
                ? 'Choose backup'
                : 'Save encrypted backup'}
          </SuprButton>
          {!!message && (
            <Text accessibilityLiveRegion="polite" style={{color: colors.text}}>
              {message}
            </Text>
          )}
        </>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  stack: {gap: 10},
  input: {padding: 12, borderRadius: 14, borderWidth: 1, minHeight: 48},
});
