/**
 * Settings → "MCP servers" (one-time add-on).
 *
 * The MCP client is a paid one-time add-on (`taskthread_mcp_addon`,
 * $9.99 default), available to ALL users — it is NOT Pro-gated.
 * Until the user buys it this section shows a locked card with a buy
 * button; after purchase they can add remote MCP servers.
 *
 * Adding a server NEVER connects to it — the user taps Connect on
 * each server explicitly. Curated official servers (GitHub, Notion,
 * Cloudflare) are one-tap adds; a hand-typed URL gets a plain-language
 * warning that community servers are untested and should only be used
 * with accounts/data the user can afford to expose.
 *
 * OAuth servers sign in through the system browser (MCP Auth); the
 * tokens stay in the device Keychain.
 */

import React, {useState} from 'react';
import {View} from 'react-native';

import {observer} from 'mobx-react-lite';
import {Button, SegmentedButtons, Text, TextInput} from 'react-native-paper';

import {useTheme} from '../../hooks';
import {createStyles} from './styles';

import {mcpStore, COMMUNITY_SERVER_WARNING} from '../../store/McpStore';
import {billingStore} from '../../store/BillingStore';
import {threadHubStore} from '../../store/ThreadHubStore';
import {skillStore} from '../../store/SkillStore';
import {spaceStore} from '../../services/spaces/store';
import {CURATED_MCP_SERVERS} from '../../services/mcp/curatedServers';
import {MCP_ADDON_PRICE_LABEL} from '../../services/billing/products';
import type {McpAuthKind} from '../../services/mcp/types';
import type {McpPluginPack} from '../../services/firebase';

export const McpSection: React.FC<{embedded?: boolean}> = observer(
  ({embedded = false}) => {
    const theme = useTheme();
    const styles = createStyles(theme);
    const [urlDraft, setUrlDraft] = useState('');
    const [nameDraft, setNameDraft] = useState('');
    const [credentialDraft, setCredentialDraft] = useState('');
    const [authKind, setAuthKind] = useState<McpAuthKind>('oauth');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const buyAddon = async () => {
      setBusy(true);
      setError(null);
      try {
        await billingStore.purchaseMcpAddon();
        setMessage(
          'Purchase started — finish it in the Play window, then come back here.',
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    };

    const addCurated = async (name: string, url: string, kind: McpAuthKind) => {
      setBusy(true);
      setError(null);
      setMessage(null);
      try {
        const server = await mcpStore.addServer({name, url, authKind: kind});
        setMessage(
          `${server.name} added. Tap Connect below to link it — nothing is contacted until you do.`,
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    };

    const addCustom = async () => {
      setBusy(true);
      setError(null);
      setMessage(null);
      try {
        const server = await mcpStore.addServer({
          name: nameDraft,
          url: urlDraft,
          authKind,
          credential: credentialDraft || undefined,
        });
        setUrlDraft('');
        setNameDraft('');
        setCredentialDraft('');
        setMessage(
          `${server.name} added. ${COMMUNITY_SERVER_WARNING} Tap Connect below when you are ready.`,
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    };

    const connect = async (serverId: string, name: string) => {
      setBusy(true);
      setError(null);
      setMessage(null);
      try {
        await mcpStore.connectServer(serverId);
        setMessage(`${name} connected — its tools are now available in chat.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    };

    const signIn = async (serverId: string, name: string) => {
      setBusy(true);
      setError(null);
      setMessage(null);
      try {
        await mcpStore.signInServer(serverId);
        setMessage(`${name} signed in and connected.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    };

    const remove = async (serverId: string, name: string) => {
      setBusy(true);
      setError(null);
      try {
        await mcpStore.removeServer(serverId);
        setMessage(`${name} removed.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    };

    const priceLabel =
      billingStore.mcpAddonProduct?.displayPrice ?? MCP_ADDON_PRICE_LABEL;

    return (
      <View testID="mcp-section">
        <View style={styles.connectionContent}>
          {!embedded ? (
            <Text variant="titleMedium">{'MCP servers'}</Text>
          ) : null}
          <Text variant="labelSmall" style={styles.textDescription}>
            MCP (Model Context Protocol) servers let Task Thread use tools from
            other services — GitHub, Notion, Cloudflare and more — right in
            chat. This is a one-time add-on ({priceLabel}), available to
            everyone: you do not need Task Thread Pro to use it.
          </Text>

          {!mcpStore.hasMcpAddon ? (
            <View style={styles.settingItemContainer}>
              <Text variant="labelSmall" style={styles.textDescription}>
                {billingStore.mcpAddonProduct
                  ? `Buy the MCP add-on once (${priceLabel}) to add MCP servers.`
                  : 'The MCP add-on is not published in Play Console yet, so it cannot be bought from this build. The app owner needs to create the product first.'}
              </Text>
              <Button
                mode="contained"
                loading={busy}
                disabled={busy || !billingStore.mcpAddonProduct}
                onPress={buyAddon}
                testID="mcp-buy-addon">
                {`Buy MCP add-on — ${priceLabel}`}
              </Button>
            </View>
          ) : (
            <>
              <View style={styles.settingItemContainer}>
                <Text variant="titleMedium" style={styles.textLabel}>
                  Your MCP servers
                </Text>
                {mcpStore.servers.length === 0 ? (
                  <Text variant="labelSmall" style={styles.textDescription}>
                    No servers added yet. Pick an official server below, or add
                    your own URL.
                  </Text>
                ) : (
                  mcpStore.servers.map(server => (
                    <View
                      key={server.id}
                      style={styles.settingItemContainer}
                      testID={`mcp-server-${server.id}`}>
                      <Text variant="labelSmall" style={styles.textDescription}>
                        {server.name} — {server.url}
                        {'\n'}Status:{' '}
                        {server.connected ? 'connected' : server.status}
                        {server.lastError ? `\n${server.lastError}` : ''}
                      </Text>
                      {server.status === 'needs-auth' ? (
                        <Button
                          mode="contained"
                          disabled={busy}
                          onPress={() => signIn(server.id, server.name)}
                          testID={`mcp-signin-${server.id}`}>
                          Sign in
                        </Button>
                      ) : !server.connected ? (
                        <Button
                          mode="contained"
                          disabled={busy}
                          onPress={() => connect(server.id, server.name)}
                          testID={`mcp-connect-${server.id}`}>
                          Connect
                        </Button>
                      ) : (
                        <Button
                          mode="outlined"
                          disabled={busy}
                          onPress={() => mcpStore.disconnectServer(server.id)}
                          testID={`mcp-disconnect-${server.id}`}>
                          Disconnect
                        </Button>
                      )}
                      <Button
                        mode="text"
                        disabled={busy}
                        onPress={() => remove(server.id, server.name)}
                        testID={`mcp-remove-${server.id}`}>
                        Remove
                      </Button>
                    </View>
                  ))
                )}
              </View>

              <View style={styles.settingItemContainer}>
                <Text variant="titleMedium" style={styles.textLabel}>
                  Firebase MCP Plugin Packs (DLC)
                </Text>
                <Text variant="labelSmall" style={styles.textDescription}>
                  Unlocked with your MCP add-on. Each downloadable pack installs
                  the verified MCP server config, a companion /skill command,
                  and a ready-made Space template — synced across devices via
                  Firebase.
                </Text>
                {threadHubStore.mcpCatalog.map((pack: McpPluginPack) => {
                  const installed = threadHubStore.isMcpPackInstalled(pack.id);
                  return (
                    <View
                      key={pack.id}
                      style={styles.settingItemContainer}
                      testID={`mcp-dlc-${pack.id}`}>
                      <Text variant="labelSmall" style={styles.textDescription}>
                        {pack.title} (v{pack.version}) — {pack.tagline}
                        {'\n'}
                        {pack.server.authHint}
                      </Text>
                      <Button
                        mode={installed ? 'outlined' : 'contained'}
                        disabled={busy}
                        onPress={() => {
                          void (async () => {
                            setBusy(true);
                            setError(null);
                            setMessage(null);
                            try {
                              await threadHubStore.syncMcpEntitlement(true);
                              const alreadyAdded = mcpStore.servers.some(
                                s =>
                                  s.url.replace(/\/$/, '') ===
                                  pack.server.url.replace(/\/$/, ''),
                              );
                              if (!alreadyAdded) {
                                await mcpStore.addServer({
                                  name: pack.server.name,
                                  url: pack.server.url,
                                  authKind: pack.server.authKind,
                                });
                              }
                              await skillStore.load();
                              const existingSkill = skillStore.skills.find(
                                s => s.command === pack.companionSkill.command,
                              );
                              await skillStore.save(
                                pack.companionSkill,
                                existingSkill?.id,
                              );
                              if (pack.companionSpace) {
                                await spaceStore.load();
                                const existingSpace = spaceStore.spaces.find(
                                  sp => sp.name === pack.companionSpace!.name,
                                );
                                if (!existingSpace) {
                                  await spaceStore.create({
                                    name: pack.companionSpace.name,
                                    kind: pack.companionSpace.kind,
                                    description:
                                      pack.companionSpace.description,
                                    source: {
                                      toolkitSlug:
                                        pack.server.name.toLowerCase(),
                                      label: `${pack.server.name} MCP`,
                                      connected: false,
                                      enrichmentNote: `Connect ${pack.server.name} above to refresh live.`,
                                    },
                                    data: pack.companionSpace.data,
                                  });
                                }
                              }
                              await threadHubStore.markMcpPackInstalled(
                                pack.id,
                              );
                              setMessage(
                                `Installed ${pack.title}: added ${pack.server.name} MCP, /${pack.companionSkill.command} skill${pack.companionSpace ? `, and “${pack.companionSpace.name}” Space` : ''}.`,
                              );
                            } catch (err) {
                              setError(
                                err instanceof Error
                                  ? err.message
                                  : String(err),
                              );
                            } finally {
                              setBusy(false);
                            }
                          })();
                        }}>
                        {installed
                          ? `Installed · Update ${pack.title}`
                          : `Download ${pack.title}`}
                      </Button>
                    </View>
                  );
                })}
              </View>

              <View style={styles.settingItemContainer}>
                <Text variant="titleMedium" style={styles.textLabel}>
                  Official servers
                </Text>
                {CURATED_MCP_SERVERS.map(curated => {
                  const added = mcpStore.servers.some(
                    s =>
                      s.url.replace(/\/$/, '') ===
                      curated.url.replace(/\/$/, ''),
                  );
                  return (
                    <View
                      key={curated.url}
                      style={styles.settingItemContainer}
                      testID={`mcp-curated-${curated.name}`}>
                      <Text variant="labelSmall" style={styles.textDescription}>
                        {curated.name} — {curated.description}
                        {'\n'}
                        {curated.authHint}
                      </Text>
                      <Button
                        mode="contained"
                        disabled={busy || added}
                        onPress={() =>
                          addCurated(curated.name, curated.url, curated.auth)
                        }>
                        {added ? 'Added' : `Add ${curated.name}`}
                      </Button>
                    </View>
                  );
                })}
              </View>

              <View style={styles.settingItemContainer}>
                <Text variant="titleMedium" style={styles.textLabel}>
                  Add another server
                </Text>
                <Text variant="labelSmall" style={styles.textDescription}>
                  {COMMUNITY_SERVER_WARNING}
                </Text>
                <TextInput
                  label="Server name"
                  value={nameDraft}
                  onChangeText={setNameDraft}
                  autoCapitalize="none"
                  autoCorrect={false}
                  testID="mcp-custom-name-input"
                />
                <TextInput
                  label="Server URL (https)"
                  value={urlDraft}
                  onChangeText={setUrlDraft}
                  autoCapitalize="none"
                  autoCorrect={false}
                  testID="mcp-custom-url-input"
                />
                <SegmentedButtons
                  value={authKind}
                  onValueChange={value => setAuthKind(value as McpAuthKind)}
                  buttons={[
                    {value: 'none', label: 'No sign-in'},
                    {value: 'bearer', label: 'Bearer token'},
                    {value: 'api-key', label: 'API key'},
                    {value: 'oauth', label: 'OAuth'},
                  ]}
                />
                <TextInput
                  label="Token / API key (optional, for Bearer or API-key servers)"
                  value={credentialDraft}
                  onChangeText={setCredentialDraft}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  testID="mcp-custom-credential-input"
                />
                <Button
                  mode="contained"
                  loading={busy}
                  disabled={busy || !urlDraft.trim() || !nameDraft.trim()}
                  onPress={addCustom}
                  testID="mcp-add-custom">
                  Add server
                </Button>
              </View>
            </>
          )}

          {message ? (
            <Text variant="labelSmall" style={styles.textDescription}>
              {message}
            </Text>
          ) : null}
          {error || billingStore.lastError ? (
            <Text variant="labelSmall" style={styles.errorText}>
              {error ?? billingStore.lastError}
            </Text>
          ) : null}
        </View>
      </View>
    );
  },
);
