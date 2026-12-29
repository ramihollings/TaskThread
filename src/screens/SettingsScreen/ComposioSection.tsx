/**
 * Settings → "Connect apps with Composio".
 *
 * Composio lets Task Thread use the user's accounts in other apps (Gmail,
 * Google Calendar, GitHub, Slack, Notion…) with their permission. This
 * is BYOK: the user pastes their own Composio project API key, which is
 * stored only in the device Keychain. Tool calls run through
 * Composio's service and the connected apps — the explainer below says
 * exactly that, in plain words.
 */

import React, {useState} from 'react';
import {View, Linking, StyleSheet} from 'react-native';

import {observer} from 'mobx-react-lite';
import {Button, Text, TextInput} from 'react-native-paper';

import {useTheme} from '../../hooks';
import {createStyles} from './styles';

// Direct import (not via the store index) — same module-cycle lesson as
// providerAuthStore: stores pulled in during the index's own evaluation
// can resolve to undefined through the index re-export.
import {composioStore} from '../../store/ComposioStore';
import {POPULAR_TOOLKITS} from '../../services/composio/client';

export const ComposioSection: React.FC<{embedded?: boolean; reader?: boolean}> =
  observer(({embedded = false, reader = false}) => {
    const theme = useTheme();
    const styles = createStyles(theme);
    const [keyDraft, setKeyDraft] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const saveKey = async () => {
      setBusy(true);
      setError(null);
      setMessage(null);
      try {
        await composioStore.setApiKey(keyDraft);
        setKeyDraft('');
        setMessage('Composio key saved. Your connected apps are listed below.');
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    };

    const removeKey = async () => {
      setBusy(true);
      setError(null);
      try {
        await composioStore.clearApiKey();
        setMessage('Composio key removed from this device.');
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    };

    const connectApp = async (slug: string, label: string) => {
      setBusy(true);
      setError(null);
      try {
        const url = await composioStore.connectApp(slug, label);
        await Linking.openURL(url);
        setMessage(
          `Finish connecting ${label} in your browser, then tap Refresh here.`,
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <View testID="composio-section">
        <View style={styles.connectionContent}>
          {!embedded ? (
            <Text variant="titleMedium">{'Connect apps with Composio'}</Text>
          ) : null}
          <Text variant="labelSmall" style={styles.textDescription}>
            You bring your own Composio account. Each request runs through
            Composio and the app you connect. Your project may be charged. Use a
            personal project with the narrowest permissions. The key stays in
            this device’s secure storage for calls to Composio.
          </Text>

          {reader && composioStore.chatToolsEnabled && (
            <Text variant="labelSmall" style={styles.textDescription}>
              Chat tools are enabled for this project, including new apps. Turn
              them off in Settings → Advanced → Connected apps to use these
              accounts only for reading.
            </Text>
          )}
          {!composioStore.hasApiKey ? (
            <View style={styles.settingItemContainer}>
              <TextInput
                label="Composio project API key"
                value={keyDraft}
                onChangeText={setKeyDraft}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                testID="composio-api-key-input"
              />
              <Button
                mode="text"
                onPress={() => Linking.openURL('https://app.composio.dev')}>
                Get a key from Composio
              </Button>
              <Button
                mode="contained"
                loading={busy}
                disabled={busy || !keyDraft.trim()}
                onPress={saveKey}
                testID="composio-save-key">
                Save key
              </Button>
            </View>
          ) : (
            <>
              <View style={styles.settingItemContainer}>
                <Text variant="titleMedium" style={styles.textLabel}>
                  Your connected apps
                </Text>
                {composioStore.connections.length === 0 ? (
                  <Text variant="labelSmall" style={styles.textDescription}>
                    No apps connected yet. Refresh or connect one below.
                  </Text>
                ) : (
                  composioStore.connections.map(connection => (
                    <View
                      key={connection.connectedAccountId}
                      style={styles.settingItemContainer}
                      testID={`composio-connection-${connection.toolkitSlug}`}>
                      <Text variant="labelSmall" style={styles.textDescription}>
                        {connection.toolkitSlug} — {connection.status}
                      </Text>
                      <Button
                        mode="outlined"
                        disabled={busy}
                        onPress={() =>
                          composioStore
                            .disconnectApp(connection.connectedAccountId)
                            .catch(() =>
                              setError(
                                'Could not disconnect. Refresh and try again.',
                              ),
                            )
                        }>
                        Disconnect
                      </Button>
                    </View>
                  ))
                )}
                <Button
                  mode="outlined"
                  loading={composioStore.status === 'loading'}
                  disabled={busy}
                  onPress={() => composioStore.refreshConnections()}
                  testID="composio-refresh">
                  Refresh
                </Button>
              </View>

              <View style={styles.settingItemContainer}>
                <Text variant="titleMedium" style={styles.textLabel}>
                  Connect an app
                </Text>
                {POPULAR_TOOLKITS.filter(
                  t =>
                    !reader ||
                    ['github', 'googledrive', 'notion'].includes(t.slug),
                ).map(toolkit => {
                  const connected = composioStore.connectionFor(toolkit.slug);
                  return (
                    <View
                      key={toolkit.slug}
                      style={[
                        styles.settingItemContainer,
                        connected && layoutStyles.connectedCard,
                        connected && {
                          borderColor: theme.colors.activeBorder,
                        },
                      ]}
                      testID={`composio-toolkit-${toolkit.slug}`}>
                      <Text variant="labelSmall" style={styles.textDescription}>
                        {toolkit.label} — {toolkit.blurb}
                      </Text>
                      <Button
                        mode={connected ? 'outlined' : 'contained'}
                        disabled={busy}
                        onPress={() => connectApp(toolkit.slug, toolkit.label)}>
                        {connected ? 'Reconnect' : `Connect ${toolkit.label}`}
                      </Button>
                    </View>
                  );
                })}
              </View>

              {!reader && (
                <View style={styles.settingItemContainer}>
                  <Text variant="titleMedium">Chat tools</Text>
                  <Text variant="labelSmall" style={styles.textDescription}>
                    Optional. Chat tools can make changes in connected apps.
                    Enabling them also loads the tool list on startup.
                    Connections can read sources with this off.
                  </Text>
                  <Button
                    mode="outlined"
                    disabled={busy}
                    onPress={() =>
                      composioStore.setChatToolsEnabled(
                        !composioStore.chatToolsEnabled,
                      )
                    }>
                    {composioStore.chatToolsEnabled
                      ? 'Turn off chat tools'
                      : 'Enable chat tools'}
                  </Button>
                </View>
              )}
              <Button
                mode="text"
                disabled={busy}
                onPress={removeKey}
                testID="composio-remove-key">
                Remove Composio key from this device
              </Button>
            </>
          )}

          {composioStore.errorMessage ? (
            <Text variant="labelSmall" style={styles.errorText}>
              {composioStore.errorMessage}
            </Text>
          ) : null}
          {error ? (
            <Text variant="labelSmall" style={styles.errorText}>
              {error}
            </Text>
          ) : null}
          {message ? (
            <Text variant="labelSmall" style={styles.textDescription}>
              {message}
            </Text>
          ) : null}
        </View>
      </View>
    );
  });

const layoutStyles = StyleSheet.create({
  connectedCard: {borderWidth: 1, borderRadius: 12, padding: 12},
});
