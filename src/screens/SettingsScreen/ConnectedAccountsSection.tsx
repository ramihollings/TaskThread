/**
 * Settings → "AI providers".
 *
 * Shared by Assistant settings and AI providers. Show ChatGPT availability
 * beside the live OpenAI API option. Other providers follow below.
 *
 * Copy is deliberately plain ("Connect a provider", no "endpoint"
 * jargon); a design/localization pass comes later, so strings here are
 * literals rather than l10n keys for now.
 */

import React, {useEffect, useState} from 'react';
import {View, Linking, StyleSheet} from 'react-native';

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
  pendingNote: string;
}> = [
  {
    id: 'chatgpt',
    title: 'ChatGPT',
    description: 'Use your ChatGPT plan (Plus or Pro) for AI requests.',
    pendingNote:
      'Coming soon · ChatGPT sign-in requires OpenAI approval. You can use your own OpenAI API key today.',
  },
  {
    id: 'grok',
    title: 'Grok',
    description: 'Use your SuperGrok or X Premium+ plan for AI requests.',
    pendingNote: 'Coming soon · Grok plan sign-in. Use your xAI API key today.',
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
            {!enabled && (
              <Text variant="labelSmall" style={styles.textDescription}>
                {card.pendingNote}
              </Text>
            )}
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
              {!enabled
                ? 'Coming soon'
                : card.id === 'chatgpt'
                  ? 'Continue with ChatGPT'
                  : 'Connect Grok'}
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
            <Text variant="labelSmall" style={styles.textDescription}>
              Connected
              {` — ${discoveredCount ?? connectedCount ?? 0} models available`}
            </Text>
            {preset.id === 'openai' && (
              <Text variant="labelSmall" style={styles.textDescription}>
                On Android, open a new recap to review a recording or delivery
                with your key. Requires GPT-6.3 Astra access. Set a spend limit
                in OpenAI before testing.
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

export function OpenAISetup() {
  return (
    <>
      <PlanAccountCard card={PLAN_CARDS[0]} />
      <ApiKeyCard preset={API_KEY_PROVIDERS[0]} />
    </>
  );
}

export const ConnectedAccountsSection: React.FC<{embedded?: boolean}> =
  observer(({embedded = false}) => {
    const theme = useTheme();
    const styles = createStyles(theme);
    return (
      <View testID="connected-accounts-card">
        <View style={styles.connectionContent}>
          {!embedded ? (
            <Text variant="titleMedium">{'AI providers'}</Text>
          ) : null}
          <Text variant="labelSmall" style={styles.textDescription}>
            Connect a provider to use its models in Task Thread. Keys and
            sign-ins stay on this device.
          </Text>
          <OpenAISetup />
          {PLAN_CARDS.slice(1).map(card => (
            <PlanAccountCard key={card.id} card={card} />
          ))}
          {API_KEY_PROVIDERS.slice(1).map(preset => (
            <ApiKeyCard key={preset.id} preset={preset} />
          ))}
        </View>
      </View>
    );
  });

const layoutStyles = StyleSheet.create({
  connectedCard: {borderWidth: 1, borderRadius: 12, padding: 12},
});
