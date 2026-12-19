import React, {useEffect, useState, useSyncExternalStore} from 'react';
import {Keyboard, StyleSheet, Text, View} from 'react-native';
import {observer} from 'mobx-react-lite';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import {Sheet} from '../../components/Sheet';
import {
  SuprButton,
  SuprCard,
  SuprInput,
  useSuprTheme,
} from '../../components/SuprSurface';
import {ThreadReveal} from '../../components/ThreadReveal';
import {mail, suggestedHost} from '../../services/mail';
import {
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../../services/privacy/contentPolicy';

type Props = {onClose: () => void};

export const MailSheet = observer(({onClose}: Props) => {
  const {colors} = useSuprTheme();
  const allowed = useSyncExternalStore(
    subscribeContentPolicy,
    isContentNetworkAllowed,
  );
  const [address, setAddress] = useState('');
  const [server, setServer] = useState('');
  const [secret, setSecret] = useState('');
  const [confirm, ask] = useState(false);
  const [help, showHelp] = useState(false);
  const [notice, tell] = useState('');
  useEffect(() => {
    void mail.load();
  }, []);
  const suggested = suggestedHost(address);
  const custom = !suggested && /@[^@ ]+\.[a-z]{2,}$/i.test(address.trim());
  const host = suggested || (custom ? server.trim().toLowerCase() : '');
  const muted = [styles.body, {color: colors.textMuted}];
  const ready =
    allowed && !!address.trim() && !!secret.trim() && !!host && !mail.busy;
  const newsletters = mail.items.filter(item => item.newsletter).length;
  const count = (value: number, unit: string) =>
    value + ' ' + unit + (value === 1 ? '' : 's');
  async function connect() {
    if (!ready) return;
    Keyboard.dismiss();
    tell('');
    const password =
      host === 'imap.gmail.com' ? secret.replace(/ /g, '') : secret;
    setSecret('');
    if (await mail.connect(address, host, password)) {
      showHelp(false);
      setAddress('');
      setServer('');
    }
  }
  async function disconnect() {
    tell('');
    ask(false);
    if (await mail.disconnect())
      tell('Disconnected. Mail previews and login removed.');
  }
  return (
    <Sheet
      isVisible
      title={mail.connected ? 'Email' : 'Connect email'}
      snapPoints={['82%', '96%']}
      onClose={onClose}>
      <Sheet.ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.sheet}>
        <ThreadReveal
          key={mail.connected ? 'connected' : 'login'}
          style={styles.stack}>
          <SuprCard raised>
            <View style={styles.row}>
              <View
                style={[styles.icon, {backgroundColor: colors.cobaltGlowSoft}]}>
                <Icon name="email-lock" size={23} color={colors.brand} />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.title, {color: colors.text}]}>
                  {mail.connected ? mail.account : 'Mail & newsletters'}
                </Text>
                <Text style={[styles.caption, {color: colors.brand}]}>
                  Read only · {mail.connected ? mail.host : 'IMAP over TLS'}
                </Text>
              </View>
            </View>
            <Text style={muted}>
              {!mail.connected
                ? 'Search your latest 25 messages alongside articles and save passages to a thread.'
                : mail.checkedAt
                  ? count(mail.items.length, 'message') +
                    ' · ' +
                    count(newsletters, 'newsletter') +
                    '\nChecked at ' +
                    new Date(mail.checkedAt).toLocaleTimeString()
                  : 'Refresh to read your latest 25 messages.'}
            </Text>
          </SuprCard>
          {!allowed && (
            <Text style={muted}>
              Mail checks are paused by Stay on this device in Settings.
            </Text>
          )}
          {!!mail.error && (
            <Text accessibilityRole="alert" style={{color: colors.danger}}>
              {mail.error}
            </Text>
          )}
          {!!notice && (
            <Text accessibilityLiveRegion="polite" style={{color: colors.text}}>
              {notice}
            </Text>
          )}
          {mail.connected ? (
            <View style={styles.stack}>
              {confirm ? (
                <ThreadReveal style={styles.stack}>
                  <Text style={muted}>
                    Remove your login and previews from this device? Messages in
                    your mailbox and notes you saved stay intact.
                  </Text>
                  <View style={styles.row}>
                    <SuprButton variant="outline" onPress={() => ask(false)}>
                      Cancel
                    </SuprButton>
                    <SuprButton variant="danger" onPress={disconnect}>
                      Disconnect
                    </SuprButton>
                  </View>
                </ThreadReveal>
              ) : (
                <>
                  <SuprButton size="lg" onPress={onClose}>
                    View inbox
                  </SuprButton>
                  <SuprButton
                    variant="secondary"
                    disabled={!allowed || mail.busy}
                    onPress={() => {
                      tell('');
                      void mail.refresh();
                    }}>
                    {mail.busy ? 'Checking mail…' : 'Refresh mail'}
                  </SuprButton>
                  <SuprButton
                    variant="outline"
                    onPress={async () => {
                      tell(
                        (await mail.compose())
                          ? ''
                          : 'Install a mail app to compose a message.',
                      );
                    }}>
                    Compose in mail app
                  </SuprButton>
                  <Text style={muted}>
                    Refreshing replaces these previews without changing read
                    status on the server. Images and attachments stay blocked.
                  </Text>
                  <SuprButton variant="ghost" onPress={() => ask(true)}>
                    Disconnect email
                  </SuprButton>
                </>
              )}
            </View>
          ) : (
            <>
              <SuprInput
                label="Email address"
                autoCapitalize="none"
                keyboardType="email-address"
                editable={!mail.busy}
                value={address}
                onChangeText={value => {
                  setAddress(value);
                  setSecret('');
                  setServer('');
                }}
                placeholder="you@example.com"
                maxLength={254}
              />
              {suggested ? (
                <Text style={muted}>{suggested} · TLS 993</Text>
              ) : !custom ? (
                <Text style={muted}>
                  Gmail, iCloud, Yahoo, Fastmail or another IMAP server.
                </Text>
              ) : (
                <>
                  <SuprInput
                    label="IMAP server"
                    autoCapitalize="none"
                    keyboardType="url"
                    editable={!mail.busy}
                    value={server}
                    onChangeText={value => {
                      setServer(value);
                      setSecret('');
                    }}
                    placeholder="imap.example.com"
                    maxLength={253}
                  />
                  <Text style={muted}>
                    Enter your provider’s exact hostname. This server receives
                    your app password over TLS on port 993.
                  </Text>
                </>
              )}
              <SuprInput
                label="App password"
                autoCapitalize="none"
                editable={!mail.busy}
                secureTextEntry
                value={secret}
                onChangeText={setSecret}
                maxLength={256}
                onSubmitEditing={connect}
              />
              <SuprButton
                variant="ghost"
                size="sm"
                onPress={() => showHelp(!help)}>
                {help
                  ? 'Hide password help'
                  : 'Where do I get an app password?'}
              </SuprButton>
              {help && (
                <ThreadReveal>
                  <Text style={muted}>
                    {suggested === 'imap.gmail.com'
                      ? 'In your Google Account, turn on 2-Step Verification and open App passwords.'
                      : 'Open the security settings of your email account and look for app passwords.'}{' '}
                    Generate one for Task Thread. Keep your regular password
                    private. OAuth-only mailboxes aren’t supported.
                  </Text>
                </ThreadReveal>
              )}
              <SuprButton size="lg" disabled={!ready} onPress={connect}>
                {mail.busy ? 'Checking mail…' : 'Connect & check mail'}
              </SuprButton>
              <Text style={muted}>
                Your login is stored securely on this device. Mail checks are
                manual. Text previews stay in memory. Images and attachments are
                blocked.
              </Text>
            </>
          )}
        </ThreadReveal>
      </Sheet.ScrollView>
    </Sheet>
  );
});

const styles = StyleSheet.create({
  sheet: {paddingHorizontal: 18, paddingTop: 8, paddingBottom: 56},
  stack: {gap: 14},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap'},
  flex: {flex: 1, gap: 3},
  icon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {fontSize: 18, fontWeight: '700', letterSpacing: -0.35},
  caption: {fontSize: 13, fontWeight: '600'},
  body: {fontSize: 14, lineHeight: 20},
});
