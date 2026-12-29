import React, {useState, useSyncExternalStore} from 'react';
import {Alert, Keyboard, Linking, StyleSheet, Text} from 'react-native';
import {observer} from 'mobx-react-lite';
import {Sheet} from './Sheet';
import {SuprButton, useSuprTheme} from './SuprSurface';
import {WorkspaceLink} from '../navigation/WorkspaceLink';
import {
  personalCloud as cloud,
  supportsPersonalCloud,
  validCloud,
} from '../store/PersonalCloudStore';
import {
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../services/privacy/contentPolicy';

export const PersonalCloud = observer(() => {
  const [open, setOpen] = useState(false);
  const online = useSyncExternalStore(
    subscribeContentPolicy,
    isContentNetworkAllowed,
  );
  if (!supportsPersonalCloud()) return null;
  const paused = !online || !cloud.enabled;
  const status = !online
    ? 'Paused by Stay on this device'
    : cloud.busy
      ? 'Checking your library…'
      : cloud.notice ||
        (!cloud.host
          ? 'Use your own Nextcloud or WebDAV storage'
          : paused
            ? 'Paused on this phone'
            : cloud.review
              ? 'Changes need review'
              : cloud.lastSync
                ? 'Last synced · ' + new Date(cloud.lastSync).toLocaleString()
                : 'Ready to sync');
  return (
    <>
      <WorkspaceLink
        title="Cloud sync"
        description={status}
        icon="cloud-sync-outline"
        testID="personal-cloud-sync"
        onPress={() => setOpen(true)}
      />
      {open && (
        <Sheet title="Cloud sync" isVisible onClose={() => setOpen(false)}>
          <CloudForm online={online} status={status} />
        </Sheet>
      )}
    </>
  );
});

const CloudForm = observer(
  ({online, status}: {online: boolean; status: string}) => {
    const {colors} = useSuprTheme();
    const text = {color: colors.text};
    const caption = {color: colors.textMuted};
    const review = cloud.review;
    const resolve = (keep: 'cloud' | 'phone') => {
      if (!review) return;
      Alert.alert(
        'Resolve conflicting changes?',
        'Use the ' +
          keep +
          ' version for all ' +
          review.count +
          ' conflicts, including deletions. Independent edits will still merge.',
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Continue',
            onPress: () => cloud.sync({token: review.token, keep}),
          },
        ],
      );
    };
    return (
      <Sheet.ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.stack}>
        <Text style={text} accessibilityLiveRegion="polite">
          {status}
        </Text>
        {!cloud.ready ? (
          <SuprButton disabled={cloud.busy} onPress={() => cloud.load()}>
            Retry
          </SuprButton>
        ) : cloud.host ? (
          <>
            <Text style={caption}>
              {cloud.host} · Encrypted notes, saved stories and subscriptions.
              Changes and deletions sync when you edit or return to the app.
            </Text>
            {online &&
              cloud.enabled &&
              (review ? (
                <>
                  <Text style={text}>
                    Both copies changed. Choose which version to keep for the
                    conflicting items ({review.count}).
                  </Text>
                  {review.examples.map((example, i) => (
                    <Text key={i} style={caption}>
                      {'This phone · ' +
                        example.phone +
                        '\nCloud · ' +
                        example.cloud}
                    </Text>
                  ))}
                  {review.count > review.examples.length && (
                    <Text style={caption}>
                      Showing the first three conflicts.
                    </Text>
                  )}
                  <SuprButton
                    disabled={cloud.busy}
                    onPress={() => resolve('phone')}>
                    Keep this phone’s changes
                  </SuprButton>
                  <SuprButton
                    disabled={cloud.busy}
                    variant="secondary"
                    onPress={() => resolve('cloud')}>
                    Keep cloud changes
                  </SuprButton>
                </>
              ) : (
                <SuprButton disabled={cloud.busy} onPress={() => cloud.sync()}>
                  Sync now
                </SuprButton>
              ))}
            {(online || cloud.enabled) && (
              <SuprButton
                disabled={cloud.busy}
                variant="secondary"
                onPress={() =>
                  cloud.configure(cloud.enabled ? 'pause' : 'resume')
                }>
                {cloud.enabled ? 'Pause sync' : 'Resume sync'}
              </SuprButton>
            )}
            <SuprButton
              disabled={cloud.busy}
              variant="ghost"
              onPress={() =>
                Alert.alert(
                  'Disconnect this phone?',
                  'Removes the saved sign-in and passphrase. Your library and the encrypted cloud file stay where they are.',
                  [
                    {text: 'Cancel', style: 'cancel'},
                    {
                      text: 'Disconnect',
                      style: 'destructive',
                      onPress: () => cloud.configure('disconnect'),
                    },
                  ],
                )
              }>
              Disconnect
            </SuprButton>
          </>
        ) : online ? (
          <Setup />
        ) : (
          <Text style={caption}>
            Turn off Stay on this device to connect your storage.
          </Text>
        )}
      </Sheet.ScrollView>
    );
  },
);

const Setup = observer(() => {
  const {colors} = useSuprTheme();
  const [folder, setFolder] = useState('');
  const [username, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [passphrase, setPhrase] = useState('');
  const [repeat, confirm] = useState('');
  const path = folder.trim().replace(/\/+$/, '');
  const url = path.endsWith('.ttsync') ? path : path + '/TaskThread.ttsync';
  const values = {url, username, password, passphrase};
  const input = (
    label: string,
    value: string,
    change: (value: string) => void,
    secure = false,
  ) => (
    <Sheet.TextInput
      style={[styles.input, {color: colors.text, borderColor: colors.border}]}
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={colors.textMuted}
      value={value}
      onChangeText={change}
      secureTextEntry={secure}
      autoCorrect={false}
      autoCapitalize="none"
      editable={!cloud.busy}
      maxLength={secure ? 512 : 4096}
    />
  );
  return (
    <>
      <Text style={{color: colors.textMuted}}>
        Use the same folder and encryption passphrase on both devices. For
        Nextcloud, copy the WebDAV URL from Files settings.
      </Text>
      <SuprButton
        size="sm"
        variant="ghost"
        onPress={() =>
          Linking.openURL(
            'https://github.com/ramihollings/TaskThread/blob/main/docs/personal-cloud.md',
          ).catch(() =>
            Alert.alert('Open the Task Thread cloud guide on GitHub.'),
          )
        }>
        Nextcloud and Cloudflare setup guide
      </SuprButton>
      {input('HTTPS WebDAV folder', folder, setFolder)}
      {input('Username', username, setUser)}
      {input('App password', password, setPassword, true)}
      <Text style={{color: colors.text}}>
        Choose a separate encryption passphrase. Keep a copy somewhere safe. It
        can’t be recovered.
      </Text>
      {input('Passphrase · 12–256 characters', passphrase, setPhrase, true)}
      {input('Confirm passphrase', repeat, confirm, true)}
      {!!repeat && repeat !== passphrase && (
        <Text style={{color: colors.danger}}>Passphrases don’t match.</Text>
      )}
      {!!password && password === passphrase && (
        <Text style={{color: colors.danger}}>
          Use a different passphrase for encryption.
        </Text>
      )}
      {!!folder &&
        !/^https:\/\/[^?#@/]+(?:\/[^?#]*)?$/i.test(folder.trim()) && (
          <Text style={{color: colors.danger}}>
            Use a direct HTTPS address without a password or query.
          </Text>
        )}
      <SuprButton
        disabled={cloud.busy || !validCloud(values) || passphrase !== repeat}
        onPress={() => {
          Keyboard.dismiss();
          Alert.alert(
            'Sync with ' + new URL(url).hostname + '?',
            'This merges notes, saved stories and feed subscriptions in an encrypted file (up to 4 MiB). Edits and deletions travel both ways. Original files, accounts and chat stay here. Your provider’s fees may apply.',
            [
              {text: 'Cancel', style: 'cancel'},
              {text: 'Start sync', onPress: () => cloud.configure(values)},
            ],
          );
        }}>
        Connect storage
      </SuprButton>
    </>
  );
});
const styles = StyleSheet.create({
  stack: {gap: 12, padding: 20},
  input: {minHeight: 48, padding: 12, borderRadius: 14, borderWidth: 1},
});
