import React, {useEffect, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {Button, Chip, Text, TextInput} from 'react-native-paper';
import {useNavigation} from '@react-navigation/native';
import {observer} from 'mobx-react';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {modelStore, palStore} from '../../store';
import {threadHubStore} from '../../store/ThreadHubStore';
import {skillStore} from '../../store/SkillStore';
import {spaceStore} from '../../services/spaces/store';
import type {HubItem, HubItemKind} from '../../services/firebase';
import {ROUTES} from '../../utils/navigationConstants';

export const LibraryHomeScreen: React.FC = observer(() => {
  const navigation = useNavigation<any>();
  const [hubKind, setHubKind] = useState<HubItemKind | 'all'>('all');
  const [hubQuery, setHubQuery] = useState('');
  const [hubNotice, setHubNotice] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'none' | 'email' | 'phone'>('none');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [smsCode, setSmsCode] = useState('');

  useEffect(() => {
    void threadHubStore.load();
  }, []);

  const installHubItem = async (item: HubItem) => {
    setHubNotice(null);
    try {
      if (item.kind === 'thread' && item.payload) {
        await palStore.createPal({
          type: 'local',
          name: String(item.payload.name || item.title),
          description: item.description,
          systemPrompt: String(
            item.payload.systemPrompt ||
              `You are ${item.title}. ${item.description}`,
          ),
          isSystemPromptChanged: false,
          useAIPrompt: false,
          parameters: {},
          parameterSchema: [],
          capabilities: {},
          color: Array.isArray(item.payload.color)
            ? (item.payload.color as [string, string])
            : ['#FFE5B4', '#1E2430'],
          source: 'local',
          pact:
            Array.isArray(item.requiredTalents) &&
            item.requiredTalents.length > 0
              ? {
                  talents: item.requiredTalents.map(name => ({name})),
                }
              : undefined,
        });
      } else if (item.kind === 'skill' && item.payload) {
        await skillStore.load();
        const cmd = String(item.payload.command || 'hub-skill');
        const existing = skillStore.skills.find(s => s.command === cmd);
        await skillStore.save(
          {
            name: String(item.payload.name || item.title),
            command: cmd,
            description: String(item.payload.description || item.description),
            instructions: String(
              item.payload.instructions || item.description,
            ),
          },
          existing?.id,
        );
      } else if (item.kind === 'space_template' && item.payload) {
        await spaceStore.load();
        await spaceStore.create({
          name: String(item.payload.name || item.title),
          kind:
            item.payload.kind === 'tracker' ||
            item.payload.kind === 'planner' ||
            item.payload.kind === 'board'
              ? item.payload.kind
              : 'board',
          description: String(item.payload.description || item.description),
          source: {
            toolkitSlug: 'thread_hub',
            label: 'Thread Hub',
            connected: false,
            enrichmentNote: 'Installed from Thread Hub community template.',
          },
          data: Array.isArray(item.payload.data) ? item.payload.data : [],
        });
      }
      await threadHubStore.markInstalled(item.id);
      setHubNotice(`Installed “${item.title}” into your local workspace.`);
    } catch (error) {
      setHubNotice(
        error instanceof Error
          ? error.message
          : 'Could not install Thread Hub item.',
      );
    }
  };

  const hubItems = threadHubStore.filterItems(hubKind, hubQuery);

  return (
    <ThreadPage
      testID="library-home"
      eyebrow="Choose your tools"
      title="A library for your mind"
      description="Shape how your Thread helps. Keep a model on your phone, connect a provider, or give an assistant a purpose.">
      <View style={styles.grid}>
        <WorkspaceLink
          title="Documents"
          label="Answers with a source"
          icon="file-document-outline"
          description="Keep PDFs and notes on your device. Search their text and bring excerpts into a conversation."
          testID={`library-link-${ROUTES.DOCUMENTS}`}
          onPress={() => navigation.navigate(ROUTES.DOCUMENTS)}
        />
        <WorkspaceLink
          title="Skills"
          label="Your reusable know-how"
          icon="slash-forward"
          description="Save a useful brief once, then call it with a /command when you need it."
          testID={`library-link-${ROUTES.SKILLS}`}
          onPress={() => navigation.navigate(ROUTES.SKILLS)}
        />
        <WorkspaceLink
          title="Assistants"
          label="A little personality"
          icon="creation"
          description="Your personal Threads, with their own instructions and useful skills."
          meta={`${palStore.pals.length} saved`}
          testID={`library-link-${ROUTES.PALS}`}
          onPress={() => navigation.navigate(ROUTES.PALS)}
        />
        <WorkspaceLink
          title="Models"
          label="The engine behind the idea"
          icon="cube-outline"
          description="Discover models, manage downloads and choose what powers your conversations."
          meta={`${modelStore.availableModels.length} available`}
          testID={`library-link-${ROUTES.MODELS}`}
          onPress={() => navigation.navigate(ROUTES.MODELS)}
        />
      </View>
      <ThreadSection
        title="Thread Hub · Community & Cloud"
        description="Discover and install community Threads, /skills, and collaborative Space templates powered by Firebase.">
        <View style={styles.hubBox}>
          <Text variant="bodySmall">
            Firebase Account ({threadHubStore.user.provider}):{' '}
            {threadHubStore.user.displayName} ({threadHubStore.user.handle})
            {threadHubStore.user.email ? ` · ${threadHubStore.user.email}` : ''}
            {threadHubStore.user.phoneNumber
              ? ` · ${threadHubStore.user.phoneNumber}`
              : ''}
          </Text>
          <View style={styles.chipRow}>
            <Button
              mode={
                threadHubStore.user.provider === 'google'
                  ? 'contained'
                  : 'outlined'
              }
              compact
              onPress={() => {
                void threadHubStore
                  .signInWithGoogle()
                  .then(() => setHubNotice('Signed in with Google.'))
                  .catch(e =>
                    setHubNotice(e instanceof Error ? e.message : String(e)),
                  );
              }}>
              Google Sign-In
            </Button>
            <Button
              mode={authMode === 'email' ? 'contained' : 'outlined'}
              compact
              onPress={() =>
                setAuthMode(m => (m === 'email' ? 'none' : 'email'))
              }>
              Email / Password
            </Button>
            <Button
              mode={authMode === 'phone' ? 'contained' : 'outlined'}
              compact
              onPress={() =>
                setAuthMode(m => (m === 'phone' ? 'none' : 'phone'))
              }>
              Phone Auth
            </Button>
            {threadHubStore.user.provider !== 'anonymous' && (
              <Button
                mode="text"
                compact
                onPress={() => {
                  void threadHubStore
                    .signOutAccount()
                    .then(() => setHubNotice('Signed out.'));
                }}>
                Sign out
              </Button>
            )}
          </View>
          {authMode === 'email' && (
            <View style={styles.hubCard}>
              <TextInput
                mode="outlined"
                dense
                label="Email"
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
              <TextInput
                mode="outlined"
                dense
                label="Password (6+ chars)"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />
              <View style={styles.chipRow}>
                <Button
                  mode="contained"
                  compact
                  onPress={() => {
                    void threadHubStore
                      .signInWithEmail(email, password)
                      .then(() => {
                        setAuthMode('none');
                        setHubNotice('Signed in with Email & Password.');
                      })
                      .catch(e =>
                        setHubNotice(
                          e instanceof Error ? e.message : String(e),
                        ),
                      );
                  }}>
                  Sign in
                </Button>
                <Button
                  mode="outlined"
                  compact
                  onPress={() => {
                    void threadHubStore
                      .signUpWithEmail(email, password)
                      .then(() => {
                        setAuthMode('none');
                        setHubNotice('Created account with Email & Password.');
                      })
                      .catch(e =>
                        setHubNotice(
                          e instanceof Error ? e.message : String(e),
                        ),
                      );
                  }}>
                  Create account
                </Button>
              </View>
            </View>
          )}
          {authMode === 'phone' && (
            <View style={styles.hubCard}>
              <TextInput
                mode="outlined"
                dense
                label="Phone (+14155550199)"
                keyboardType="phone-pad"
                value={phoneNumber}
                onChangeText={setPhoneNumber}
              />
              <Button
                mode="outlined"
                compact
                onPress={() => {
                  void threadHubStore
                    .startPhoneAuth(phoneNumber)
                    .then(() =>
                      setHubNotice(
                        `SMS verification code sent to ${phoneNumber}.`,
                      ),
                    )
                    .catch(e =>
                      setHubNotice(e instanceof Error ? e.message : String(e)),
                    );
                }}>
                Send SMS code
              </Button>
              {threadHubStore.pendingPhoneVerificationId && (
                <>
                  <TextInput
                    mode="outlined"
                    dense
                    label="6-digit SMS code"
                    keyboardType="number-pad"
                    maxLength={6}
                    value={smsCode}
                    onChangeText={setSmsCode}
                  />
                  <Button
                    mode="contained"
                    compact
                    onPress={() => {
                      void threadHubStore
                        .confirmPhoneAuth(smsCode)
                        .then(() => {
                          setAuthMode('none');
                          setSmsCode('');
                          setHubNotice('Verified phone number and signed in.');
                        })
                        .catch(e =>
                          setHubNotice(
                            e instanceof Error ? e.message : String(e),
                          ),
                        );
                    }}>
                    Verify & Sign in
                  </Button>
                </>
              )}
            </View>
          )}
          <TextInput
            mode="outlined"
            dense
            label="Search Thread Hub"
            value={hubQuery}
            onChangeText={setHubQuery}
          />
          <View style={styles.chipRow}>
            {(
              [
                ['all', 'All'],
                ['thread', 'Threads'],
                ['skill', 'Skills'],
                ['space_template', 'Spaces'],
              ] as const
            ).map(([key, label]) => (
              <Chip
                key={key}
                selected={hubKind === key}
                onPress={() => setHubKind(key)}>
                {label}
              </Chip>
            ))}
          </View>
          {hubNotice ? <Text variant="bodySmall">{hubNotice}</Text> : null}
          {hubItems.map(item => {
            const installed = threadHubStore.isInstalled(item.id);
            return (
              <View key={item.id} style={styles.hubCard}>
                <Text variant="labelSmall">
                  {item.kind.toUpperCase()} · {item.creatorName} · ★{' '}
                  {item.averageRating.toFixed(1)} ({item.installsCount} installs)
                </Text>
                <Text variant="titleMedium">{item.title}</Text>
                <Text variant="bodySmall">{item.description}</Text>
                <View style={styles.chipRow}>
                  <Button
                    mode={installed ? 'outlined' : 'contained'}
                    compact
                    onPress={() => {
                      void installHubItem(item);
                    }}>
                    {installed ? 'Installed · Reinstall' : 'Install to workspace'}
                  </Button>
                </View>
              </View>
            );
          })}
        </View>
      </ThreadSection>
      <ThreadSection
        title="Always-On Assistant · Memory, Approvals & Wakes"
        description="OpenClaw 4 core docs loaded every turn, Allow/Confirm/Block permission gate, and scheduled proactive wakes.">
        <View style={styles.hubBox}>
          <Text variant="labelSmall">
            CORE DOCS (SOUL · IDENTITY · USER · MEMORY)
          </Text>
          <Text variant="bodySmall" numberOfLines={3}>
            {threadHubStore.coreDocs.memory}
          </Text>
          <View style={styles.chipRow}>
            <Button
              mode="outlined"
              compact
              onPress={() => {
                void threadHubStore.runNightlyDream().then(res => {
                  setHubNotice(
                    res.extractedFacts.length > 0
                      ? `Consolidated ${res.extractedFacts.length} daily note facts into MEMORY.md.`
                      : 'MEMORY.md is up to date (no new daily notes to consolidate).',
                  );
                });
              }}>
              Run 3 AM Dream Consolidation
            </Button>
          </View>
          <Text variant="labelSmall">
            PERMISSION POLICY ({threadHubStore.policy.rules.length} active rules ·{' '}
            {threadHubStore.auditLog.length} audited writes)
          </Text>
          {threadHubStore.policy.rules.map((rule, idx) => (
            <Text key={idx} variant="bodySmall">
              • {rule}
            </Text>
          ))}
          {threadHubStore.activePendingActions.map(action => (
            <View key={action.id} style={styles.hubCard}>
              <Text variant="labelSmall">
                CONFIRMATION REQUIRED · {action.tool} · Hash:{' '}
                {action.argsHash.slice(0, 15)}
              </Text>
              <Text variant="bodySmall">{action.summary}</Text>
              <View style={styles.chipRow}>
                <Button
                  mode="contained"
                  compact
                  onPress={() => {
                    void threadHubStore
                      .resolvePendingAction(
                        action.id,
                        'approved',
                        action.argsHash,
                      )
                      .then(() =>
                        setHubNotice(`Approved & audited ${action.tool}.`),
                      )
                      .catch(e =>
                        setHubNotice(
                          e instanceof Error ? e.message : String(e),
                        ),
                      );
                  }}>
                  Approve
                </Button>
                <Button
                  mode="outlined"
                  compact
                  onPress={() => {
                    void threadHubStore
                      .resolvePendingAction(
                        action.id,
                        'declined',
                        action.argsHash,
                      )
                      .then(() => setHubNotice(`Declined ${action.tool}.`));
                  }}>
                  Decline
                </Button>
              </View>
            </View>
          ))}
          <Text variant="labelSmall">PROACTIVE WAKES (MORNING BRIEF & DREAM)</Text>
          {threadHubStore.wakes.map(wake => (
            <View key={wake.id} style={styles.hubCard}>
              <Text variant="titleSmall">
                {wake.title} · {wake.schedule}
              </Text>
              <Text variant="bodySmall">{wake.prompt}</Text>
              <View style={styles.chipRow}>
                <Button
                  mode={wake.enabled ? 'contained' : 'outlined'}
                  compact
                  onPress={() => {
                    void threadHubStore.toggleWake(wake.id);
                  }}>
                  {wake.enabled ? 'Enabled' : 'Paused'}
                </Button>
              </View>
            </View>
          ))}
        </View>
      </ThreadSection>
      <ThreadSection
        title="Make it yours"
        description="Connect more of your world, or find the right fit for your phone.">
        <View style={styles.grid}>
          <WorkspaceLink
            title="Connections"
            icon="connection"
            description="Manage connected providers, apps and tools in Settings."
            testID={`library-link-${ROUTES.SETTINGS}`}
            onPress={() => navigation.navigate(ROUTES.SETTINGS)}
          />
          <WorkspaceLink
            title="Model benchmarks"
            icon="speedometer"
            description="Run a comparison on your device and explore your saved results."
            testID={`library-link-${ROUTES.BENCHMARK}`}
            onPress={() => navigation.navigate(ROUTES.BENCHMARK)}
          />
        </View>
      </ThreadSection>
    </ThreadPage>
  );
});
const styles = StyleSheet.create({
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 12},
  hubBox: {gap: 12},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center'},
  hubCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(20, 86, 240, 0.32)',
    gap: 8,
  },
});

