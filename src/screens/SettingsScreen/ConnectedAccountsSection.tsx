// Provider credentials have one home under Assistant settings.
import {Sheet} from '../../components/Sheet';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import React, {useEffect, useState} from 'react';
import {View, Linking, StyleSheet, Keyboard} from 'react-native';

import {observer} from 'mobx-react-lite';
import {Button, Text, TextInput} from 'react-native-paper';

import {isContentNetworkAllowed} from '../../services/privacy/contentPolicy';
import {useTheme} from '../../hooks';
import {createStyles} from './styles';

import {modelStore} from '../../store';
import {serverStore} from '../../store/ServerStore';
// Direct import (not via the store index): ModelStore pulls this module
// in during the index's own evaluation, and the index re-export binding
// can resolve to undefined in that cycle. ModelStore does the same.
import {providerAuthStore} from '../../store/ProviderAuthStore';
import type {PlanProviderId} from '../../api/providerConnect/config';
import {
  chatgptOssLoopbackEnabled,
  chatgptPlanEnabled,
} from '../../api/providerConnect/config';
import {API_KEY_PROVIDERS} from '../../api/providerConnect/presets';
import type {ApiKeyProviderPreset} from '../../api/providerConnect/presets';
import {
  connectApiKeyProvider,
  disconnectApiKeyProvider,
  findProviderServer,
} from '../../api/providerConnect/connect';

const PLAN_CARDS: Array<{
  id: PlanProviderId;
  title: string;
  description: string;
}> = [
  {
    id: 'chatgpt',
    title: 'ChatGPT',
    description: 'Use your ChatGPT plan (Plus or Pro) for AI requests.',
  },
  {
    id: 'grok',
    title: 'Grok',
    description: 'Use your SuperGrok or X Premium+ plan for AI requests.',
  },
];

const PlanAccountCard: React.FC<{card: (typeof PLAN_CARDS)[number]}> = observer(
  ({card}) => {
    const theme = useTheme();
    const styles = createStyles(theme);
    const state = providerAuthStore.stateFor(card.id);
    const enabled = providerAuthStore.isEnabled(card.id);
    // Sideload-only OSS loopback test: ChatGPT only, commercial flag
    // still off. Plain-language labeling so the test is never
    // mistaken for the finished partner sign-in.
    const isOssTest =
      card.id === 'chatgpt' && !chatgptPlanEnabled && chatgptOssLoopbackEnabled;

    // When a plan connects, pull its live model catalog into the picker.
    useEffect(() => {
      if (state.status === 'connected') {
        modelStore.fetchPlanModels(card.id);
      }
    }, [state.status, card.id]);

    if (!enabled && state.status !== 'connected') return null;
    return (
      <View
        style={[
          styles.settingItemContainer,
          state.status === 'connected' && layoutStyles.connectedCard,
          state.status === 'connected' && {
            borderColor: theme.colors.activeBorder,
          },
        ]}
        testID={`plan-card-${card.id}`}>
        <Text variant="titleMedium" style={styles.textLabel}>
          {card.title}
        </Text>
        <Text variant="labelSmall" style={styles.textDescription}>
          {enabled && card.description}
        </Text>
        {state.status === 'connected' ? (
          <>
            <Text variant="labelSmall" style={styles.textDescription}>
              Connected{state.accountLabel ? ` as ${state.accountLabel}` : ''}
              {isOssTest ? ' (sideload test)' : ''}
            </Text>
            <Button
              mode="outlined"
              testID={`plan-disconnect-${card.id}`}
              onPress={() => providerAuthStore.disconnect(card.id)}>
              Disconnect
            </Button>
          </>
        ) : (
          <>
            {isOssTest && (
              <Text variant="labelSmall" style={styles.textDescription}>
                Sideload-only test: sign in with your own Plus or Pro account to
                try ChatGPT plan use. This is a test of a sign-in method, not
                the finished feature — you can disconnect any time.
              </Text>
            )}
            {state.status === 'connecting' && state.pendingUserCode && (
              <Text variant="labelSmall" style={styles.textDescription}>
                Enter this code to finish signing in: {state.pendingUserCode}
              </Text>
            )}
            {state.status === 'error' && state.error && (
              <Text variant="labelSmall" style={styles.errorText}>
                {state.error}
              </Text>
            )}
            <Button
              mode="contained"
              disabled={!enabled || state.status === 'connecting'}
              loading={state.status === 'connecting'}
              testID={`plan-connect-${card.id}`}
              onPress={() => providerAuthStore.connect(card.id)}>
              {card.id === 'chatgpt' ? 'Continue with ChatGPT' : 'Connect Grok'}
            </Button>
            {state.status === 'connecting' && state.pendingVerificationUrl && (
              <Button
                mode="text"
                onPress={() => Linking.openURL(state.pendingVerificationUrl!)}>
                Open the sign-in page
              </Button>
            )}
          </>
        )}
      </View>
    );
  },
);

export const ApiKeyCard: React.FC<{preset: ApiKeyProviderPreset}> = observer(
  ({preset}) => {
    const theme = useTheme();
    const styles = createStyles(theme);
    const [apiKey, setApiKey] = useState('');
    const [customUrl, setCustomUrl] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | undefined>(undefined);
    const [connectedCount, setConnectedCount] = useState<number | undefined>(
      undefined,
    );

    const server = findProviderServer(preset);
    const discoveredCount = server
      ? serverStore.serverModels.get(server.id)?.length
      : undefined;
    const isConnected = server !== undefined;
    const count = discoveredCount ?? connectedCount;

    const quickChat = preset.id === 'openai' || preset.id === 'xai';
    const findChat = (id: string) => {
      const models = serverStore.serverModels.get(id);
      if (preset.id === 'openai') {
        // Only offer text chat models advertised by this account. Media,
        // realtime, codex and Responses-only models need other transports.
        const chat = models?.filter(m =>
          /^gpt-(?:4o|[4-9](?:\.\d+)?)(?:-(?:mini|nano|chat-latest))?$/i.test(
            m.id,
          ),
        );
        return chat?.find(m => /-mini$/i.test(m.id)) ?? chat?.[0];
      }
      const chat = models?.filter(
        m =>
          /^grok-/i.test(m.id) &&
          !/image|video|imagine|audio|voice|embed|tts|vision-only/i.test(m.id),
      );
      return chat?.find(m => /fast/i.test(m.id)) ?? chat?.[0];
    };
    const chat = server && quickChat ? findChat(server.id) : undefined;
    const useChat = async () => {
      if (!server) return;
      setBusy(true);
      setError(undefined);
      try {
        if (!isContentNetworkAllowed())
          throw new Error(
            'Turn off Stay on this device before using cloud chat.',
          );
        if (!chat) await serverStore.fetchModelsForServer(server.id);
        const target = findChat(server.id);
        if (!target)
          throw new Error(
            'No suggested chat model found. Choose an available model under Manage models or check your key.',
          );
        if (!isContentNetworkAllowed()) throw new Error('Cloud chat paused.');
        serverStore.addUserSelectedModel(server.id, target.id);
        const model = modelStore.remoteModels.find(
          m => m.serverId === server.id && m.remoteModelId === target.id,
        );
        if (!model)
          throw new Error('Reconnect ' + preset.name + ' and try again.');
        await modelStore.chooseForChat(model);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(false);
      }
    };
    const onConnect = async () => {
      setBusy(true);
      setError(undefined);
      try {
        const result = await connectApiKeyProvider(
          preset,
          apiKey,
          preset.id === 'custom' ? customUrl : undefined,
        );
        if (result.ok) {
          setApiKey('');
          setConnectedCount(result.modelCount);
        } else {
          setError(result.error);
        }
      } catch {
        setError('Could not connect. Check the key and your connection.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <View
        style={styles.settingItemContainer}
        testID={`provider-card-${preset.id}`}>
        <Text variant="titleMedium" style={styles.textLabel}>
          {preset.name}
        </Text>
        <Text variant="labelSmall" style={styles.textDescription}>
          {preset.description}
        </Text>
        {preset.subscriptionNote && (
          <Text variant="labelSmall" style={styles.textDescription}>
            {preset.subscriptionNote}
          </Text>
        )}
        {isConnected ? (
          <>
            <Text
              accessibilityLiveRegion="polite"
              style={styles.textDescription}>
              {count === undefined
                ? 'Connected'
                : 'Connected · ' +
                  count +
                  (count === 1 ? ' model available' : ' models available')}
            </Text>
            {!quickChat && (
              <Text style={styles.textDescription}>
                Choose a model in Manage models to use this connection for chat.
              </Text>
            )}
            {quickChat &&
              (modelStore.activeModel?.serverId === server?.id &&
              modelStore.engine ? (
                <Text accessibilityLiveRegion="polite">
                  In use · {modelStore.activeModel?.name}
                </Text>
              ) : (
                <Button
                  mode="contained"
                  loading={busy}
                  disabled={busy}
                  onPress={useChat}>
                  {chat ? 'Use ' + chat.id + ' for chat' : 'Find chat model'}
                </Button>
              ))}
            {error && <Text style={styles.errorText}>{error}</Text>}
            <Button
              mode="outlined"
              disabled={busy}
              testID={`provider-disconnect-${preset.id}`}
              onPress={() => {
                disconnectApiKeyProvider(preset);
                setError(undefined);
                setConnectedCount(undefined);
              }}>
              Disconnect
            </Button>
          </>
        ) : (
          <>
            {preset.id === 'custom' && (
              <TextInput
                mode="outlined"
                label="Server address"
                placeholder="https://your-server.example.com"
                autoCapitalize="none"
                autoCorrect={false}
                value={customUrl}
                onChangeText={setCustomUrl}
                style={styles.textInput}
                testID={`provider-url-${preset.id}`}
              />
            )}
            <TextInput
              mode="outlined"
              label="API key"
              placeholder="Paste your key"
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              autoComplete="off"
              importantForAutofill="no"
              value={apiKey}
              onChangeText={setApiKey}
              style={styles.textInput}
              testID={`provider-key-${preset.id}`}
            />
            {error && (
              <Text variant="labelSmall" style={styles.errorText}>
                {error}
              </Text>
            )}
            <View style={styles.switchContainer}>
              {preset.keyPageUrl ? (
                <Button
                  mode="text"
                  testID={`provider-getkey-${preset.id}`}
                  onPress={() => Linking.openURL(preset.keyPageUrl)}>
                  Get a key
                </Button>
              ) : (
                <View />
              )}
              <Button
                mode="contained"
                loading={busy}
                disabled={busy || !apiKey.trim()}
                testID={`provider-connect-${preset.id}`}
                onPress={onConnect}>
                Connect
              </Button>
            </View>
          </>
        )}
      </View>
    );
  },
);

export const ConnectedAccountsSection = observer(() => {
  const styles = createStyles(useTheme());
  // Retain drafts only for visited providers. Exactly one editor is accessible.
  const [visited, setVisited] = useState([API_KEY_PROVIDERS[0]]);
  const [choosing, setChoosing] = useState(false);
  const selected = visited[0];
  return (
    <View style={styles.connectionContent} testID="connected-accounts-card">
      {visited.map(preset => {
        const visible = preset === selected;
        const plan =
          preset.id === 'openai'
            ? PLAN_CARDS[0]
            : preset.id === 'xai'
              ? PLAN_CARDS[1]
              : undefined;
        return (
          <View
            key={preset.id}
            testID={'provider-editor-' + preset.id}
            style={!visible && layoutStyles.hidden}
            accessibilityElementsHidden={!visible}
            importantForAccessibility={
              visible ? 'auto' : 'no-hide-descendants'
            }>
            {plan && <PlanAccountCard card={plan} />}
            <ApiKeyCard preset={preset} />
          </View>
        );
      })}
      <Button
        mode="outlined"
        onPress={() => {
          Keyboard.dismiss();
          setChoosing(true);
        }}>
        Other providers
      </Button>
      <Text variant="bodySmall" style={styles.textDescription}>
        Your key goes to the selected provider for verification and requests.
        Online chat sends content to that provider and may incur charges.
      </Text>
      {choosing && (
        <Sheet
          title="Choose a provider"
          isVisible
          onClose={() => setChoosing(false)}>
          <Sheet.ScrollView contentContainerStyle={layoutStyles.choices}>
            {API_KEY_PROVIDERS.filter(preset => preset !== selected).map(
              preset => (
                <WorkspaceLink
                  key={preset.id}
                  title={preset.name}
                  icon={
                    preset.id === 'custom' ? 'server-outline' : 'cloud-outline'
                  }
                  description={findProviderServer(preset) ? 'Connected' : ''}
                  testID={'choose-provider-' + preset.id}
                  onPress={() => {
                    setVisited([
                      preset,
                      ...visited.filter(previous => previous !== preset),
                    ]);
                    setChoosing(false);
                  }}
                />
              ),
            )}
          </Sheet.ScrollView>
        </Sheet>
      )}
    </View>
  );
});

const layoutStyles = StyleSheet.create({
  hidden: {display: 'none'},
  choices: {paddingHorizontal: 16, paddingBottom: 20},
  connectedCard: {borderWidth: 1, borderRadius: 12, padding: 12},
});
