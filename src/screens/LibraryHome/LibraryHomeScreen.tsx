import React, {useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {observer} from 'mobx-react';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {
  SuprButton,
  SuprCard,
  SuprChip,
  SuprInput,
  SuprSwitch,
  SuprTabs,
  SuprTabsList,
  SuprTabsTrigger,
  useSuprTheme,
} from '../../components/SuprSurface';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {modelStore, palStore} from '../../store';
import {threadHubStore} from '../../store/ThreadHubStore';
import {skillStore} from '../../store/SkillStore';
import {spaceStore} from '../../services/spaces/store';
import {isContentNetworkAllowed} from '../../services/privacy/contentPolicy';
import {isCloudUiVisible} from '../../services/privacy/cloudVisibility';
import type {HubItem, HubItemKind} from '../../services/firebase';
import {ROUTES} from '../../utils/navigationConstants';

export const LibraryHomeScreen: React.FC = observer(() => {
  const supr = useSuprTheme();
  const navigation = useNavigation<any>();
  const [activeDeckTab, setActiveDeckTab] = useState<
    'hub' | 'assistant' | 'account'
  >('hub');
  const [hubKind, setHubKind] = useState<HubItemKind | 'all'>('all');
  const [hubQuery, setHubQuery] = useState('');
  const [hubNotice, setHubNotice] = useState<string | null>(null);
  const [showPolicyDetails, setShowPolicyDetails] = useState(false);
  const [authMode, setAuthMode] = useState<'none' | 'email' | 'phone'>('none');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [smsCode, setSmsCode] = useState('');

  const cloudVisible = isCloudUiVisible();

  useEffect(() => {
    void threadHubStore.load();
    if (isContentNetworkAllowed()) {
      void threadHubStore.refreshFirebaseBridge();
    }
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
            : ['#FFE5B4', '#0A0C10'],
          source: 'local',
          pact:
            Array.isArray(item.requiredTalents) &&
            item.requiredTalents.length > 0
              ? {
                  talents: item.requiredTalents.map(name => ({
                    name,
                    necessity: 'optional' as const,
                  })),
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
            instructions: String(item.payload.instructions || item.description),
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
      setHubNotice(`Installed “${item.title}” into your workspace.`);
    } catch (error) {
      setHubNotice(
        error instanceof Error
          ? error.message
          : 'Could not install Thread Hub item.',
      );
    }
  };

  const hubItems = cloudVisible
    ? threadHubStore.filterItems(hubKind, hubQuery)
    : [];
  const pendingCount = threadHubStore.activePendingActions.length;

  return (
    <ThreadPage
      testID="library-home"
      eyebrow="Library"
      title={cloudVisible ? 'Tools & Hub' : 'Tools'}
      description={
        cloudVisible
          ? 'Local models, /skills, assistants, and cloud extensions in one calm deck.'
          : 'On-device models, /skills, assistants, and private workspace tools.'
      }>
      {/* Consolidated 2-Column Bento Tool Grid */}
      <View style={styles.grid}>
        <WorkspaceLink
          title="Models"
          icon="cube-outline"
          description="On-device GGUF engines and connected providers."
          meta={`${modelStore.availableModels.length} ready`}
          testID={`library-link-${ROUTES.MODELS}`}
          onPress={() => navigation.navigate(ROUTES.MODELS)}
        />
        <WorkspaceLink
          title="Assistants"
          icon="creation"
          description="Personal Threads with custom instructions & talents."
          meta={`${palStore.pals.length} saved`}
          testID={`library-link-${ROUTES.PALS}`}
          onPress={() => navigation.navigate(ROUTES.PALS)}
        />
        <WorkspaceLink
          title="Skills"
          icon="slash-forward"
          description="Reusable /commands for instant structured briefs."
          testID={`library-link-${ROUTES.SKILLS}`}
          onPress={() => navigation.navigate(ROUTES.SKILLS)}
        />
        <WorkspaceLink
          title="Documents"
          icon="file-document-outline"
          description="Private local PDFs and notes for grounded answers."
          testID={`library-link-${ROUTES.DOCUMENTS}`}
          onPress={() => navigation.navigate(ROUTES.DOCUMENTS)}
        />
        <WorkspaceLink
          title="Benchmarks"
          icon="speedometer"
          description="Compare token speed across models on your phone."
          testID={`library-link-${ROUTES.BENCHMARK}`}
          onPress={() => navigation.navigate(ROUTES.BENCHMARK)}
        />
        <WorkspaceLink
          title="Connections"
          icon="connection"
          description="Providers, MCP add-ons, and privacy controls."
          testID={`library-link-${ROUTES.SETTINGS}`}
          onPress={() => navigation.navigate(ROUTES.SETTINGS)}
        />
      </View>

      {cloudVisible ? (
        /* Consolidated Tabbed Cloud, Hub & Always-On Assistant Deck */
        <ThreadSection
          index={1}
          title="Cloud & Assistant Deck"
          description="Browse Thread Hub, manage proactive wakes, or link your account.">
          <SuprTabs
            value={activeDeckTab}
            onValueChange={val =>
              setActiveDeckTab(val as 'hub' | 'assistant' | 'account')
            }>
            <SuprTabsList>
              <SuprTabsTrigger value="hub" label="Hub" />
              <SuprTabsTrigger
                value="assistant"
                label="Assistant"
                badge={pendingCount}
              />
              <SuprTabsTrigger value="account" label="Account" />
            </SuprTabsList>
          </SuprTabs>

          {hubNotice ? (
            <Text
              style={{
                color: supr.colors.brand,
                fontSize: supr.typography.sizes.xs.fontSize,
                lineHeight: supr.typography.sizes.xs.lineHeight,
              }}>
              {hubNotice}
            </Text>
          ) : null}

          {activeDeckTab === 'hub' ? (
            <View style={{gap: supr.spacing[3]}}>
              <SuprInput
                placeholder="Search Threads, /skills, or Space templates…"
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
                  <SuprChip
                    key={key}
                    selected={hubKind === key}
                    onPress={() => setHubKind(key)}>
                    {label}
                  </SuprChip>
                ))}
              </View>
              {hubItems.map(item => {
                const installed = threadHubStore.isInstalled(item.id);
                return (
                  <SuprCard
                    key={item.id}
                    raised
                    style={{padding: supr.spacing[3], gap: supr.spacing[2]}}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: supr.spacing[2],
                      }}>
                      <Text
                        style={{
                          color: supr.colors.brand,
                          fontSize: supr.typography.sizes.xs.fontSize,
                          lineHeight: supr.typography.sizes.xs.lineHeight,
                          fontWeight: supr.typography.weights.semibold,
                        }}>
                        {item.kind.replace('_', ' ').toUpperCase()} · ★{' '}
                        {item.averageRating.toFixed(1)}
                      </Text>
                      <Text
                        style={{
                          color: supr.colors.textMuted,
                          fontSize: supr.typography.sizes.xs.fontSize,
                          lineHeight: supr.typography.sizes.xs.lineHeight,
                        }}>
                        {item.creatorName}
                      </Text>
                    </View>
                    <Text
                      style={{
                        color: supr.colors.text,
                        fontSize: supr.typography.sizes.base.fontSize,
                        lineHeight: supr.typography.sizes.base.lineHeight,
                        fontWeight: supr.typography.weights.semibold,
                      }}>
                      {item.title}
                    </Text>
                    <Text
                      numberOfLines={2}
                      style={{
                        color: supr.colors.textMuted,
                        fontSize: supr.typography.sizes.xs.fontSize,
                        lineHeight: supr.typography.sizes.xs.lineHeight,
                      }}>
                      {item.description}
                    </Text>
                    <View style={styles.chipRow}>
                      <SuprButton
                        size="sm"
                        variant={installed ? 'outline' : 'primary'}
                        onPress={() => {
                          void installHubItem(item);
                        }}>
                        {installed ? 'Installed · Update' : 'Install'}
                      </SuprButton>
                    </View>
                  </SuprCard>
                );
              })}
            </View>
          ) : null}

          {activeDeckTab === 'assistant' ? (
            <View style={{gap: supr.spacing[3]}}>
              {threadHubStore.activePendingActions.map(action => (
                <SuprCard
                  key={action.id}
                  raised
                  style={{
                    borderColor: supr.colors.warning,
                    gap: supr.spacing[2],
                  }}>
                  <Text
                    style={{
                      color: supr.colors.warning,
                      fontSize: supr.typography.sizes.xs.fontSize,
                      lineHeight: supr.typography.sizes.xs.lineHeight,
                      fontWeight: supr.typography.weights.semibold,
                    }}>
                    CONFIRMATION REQUIRED · {action.tool}
                  </Text>
                  <Text
                    style={{
                      color: supr.colors.text,
                      fontSize: supr.typography.sizes.sm.fontSize,
                      lineHeight: supr.typography.sizes.sm.lineHeight,
                    }}>
                    {action.summary}
                  </Text>
                  <View style={styles.chipRow}>
                    <SuprButton
                      size="sm"
                      variant="primary"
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
                    </SuprButton>
                    <SuprButton
                      size="sm"
                      variant="outline"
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
                    </SuprButton>
                  </View>
                </SuprCard>
              ))}

              {threadHubStore.wakes.map(wake => (
                <SuprCard
                  key={wake.id}
                  raised
                  style={{padding: supr.spacing[3], gap: supr.spacing[2]}}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: supr.spacing[2],
                    }}>
                    <View style={{flex: 1, gap: 2}}>
                      <Text
                        style={{
                          color: supr.colors.text,
                          fontSize: supr.typography.sizes.sm.fontSize,
                          lineHeight: supr.typography.sizes.sm.lineHeight,
                          fontWeight: supr.typography.weights.semibold,
                        }}>
                        {wake.title}
                      </Text>
                      <Text
                        style={{
                          color: supr.colors.textMuted,
                          fontSize: supr.typography.sizes.xs.fontSize,
                          lineHeight: supr.typography.sizes.xs.lineHeight,
                        }}>
                        {wake.schedule}
                      </Text>
                    </View>
                    <SuprSwitch
                      checked={wake.enabled}
                      onCheckedChange={() => {
                        void threadHubStore.toggleWake(wake.id);
                      }}
                    />
                  </View>
                </SuprCard>
              ))}

              <View style={styles.chipRow}>
                <SuprButton
                  size="sm"
                  variant="primary"
                  icon={
                    <Icon
                      name="sparkles"
                      size={15}
                      color={supr.colors.brandForeground}
                    />
                  }
                  onPress={() => {
                    void threadHubStore
                      .runHybridGeminiBrief()
                      .then(res => {
                        setHubNotice(
                          `Synthesized pulse via ${res.model} (${res.source}).`,
                        );
                      })
                      .catch(e => {
                        setHubNotice(
                          e instanceof Error ? e.message : String(e),
                        );
                      });
                  }}>
                  Gemini 4 Hybrid Pulse
                </SuprButton>
                <SuprButton
                  size="sm"
                  variant="secondary"
                  icon={
                    <Icon
                      name="weather-night"
                      size={15}
                      color={supr.colors.brand}
                    />
                  }
                  onPress={() => {
                    void threadHubStore.runNightlyDream().then(res => {
                      setHubNotice(
                        res.extractedFacts.length > 0
                          ? `Consolidated ${res.extractedFacts.length} daily facts into MEMORY.md.`
                          : 'MEMORY.md is already up to date.',
                      );
                    });
                  }}>
                  Consolidate Dream Memory
                </SuprButton>
                <SuprButton
                  size="sm"
                  variant="ghost"
                  onPress={() => setShowPolicyDetails(prev => !prev)}>
                  {showPolicyDetails ? 'Hide Policy & Docs' : 'Policy & Docs'}
                </SuprButton>
              </View>

              {threadHubStore.lastHybridBrief ? (
                <SuprCard
                  raised
                  style={{padding: supr.spacing[3], gap: supr.spacing[2]}}>
                  <Text
                    style={{
                      color: supr.colors.brand,
                      fontSize: supr.typography.sizes.xs.fontSize,
                      lineHeight: supr.typography.sizes.xs.lineHeight,
                      fontWeight: supr.typography.weights.semibold,
                    }}>
                    {threadHubStore.lastHybridBrief.model.toUpperCase()} ·{' '}
                    {threadHubStore.lastHybridBrief.source ===
                    'firebase-ai-logic-native'
                      ? 'FIREBASE AI LOGIC'
                      : 'CLOUD FUNCTIONS'}
                  </Text>
                  <Text
                    style={{
                      color: supr.colors.text,
                      fontSize: supr.typography.sizes.xs.fontSize,
                      lineHeight: supr.typography.sizes.xs.lineHeight,
                    }}>
                    {threadHubStore.lastHybridBrief.text}
                  </Text>
                </SuprCard>
              ) : null}

              {showPolicyDetails ? (
                <SuprCard style={{gap: supr.spacing[2]}}>
                  <Text
                    style={{
                      color: supr.colors.text,
                      fontSize: supr.typography.sizes.xs.fontSize,
                      lineHeight: supr.typography.sizes.xs.lineHeight,
                      fontWeight: supr.typography.weights.semibold,
                    }}>
                    MEMORY.md Snapshot ({threadHubStore.auditLog.length} audited
                    actions)
                  </Text>
                  <Text
                    numberOfLines={4}
                    style={{
                      color: supr.colors.textMuted,
                      fontSize: supr.typography.sizes.xs.fontSize,
                      lineHeight: supr.typography.sizes.xs.lineHeight,
                    }}>
                    {threadHubStore.coreDocs.memory}
                  </Text>
                  {threadHubStore.policy.rules.map((rule, idx) => (
                    <Text
                      key={idx}
                      style={{
                        color: supr.colors.textMuted,
                        fontSize: supr.typography.sizes.xs.fontSize,
                        lineHeight: supr.typography.sizes.xs.lineHeight,
                      }}>
                      • {rule}
                    </Text>
                  ))}
                </SuprCard>
              ) : null}
            </View>
          ) : null}

          {activeDeckTab === 'account' ? (
            <View style={{gap: supr.spacing[3]}}>
              <SuprCard raised style={{gap: supr.spacing[2]}}>
                <Text
                  style={{
                    color: supr.colors.text,
                    fontSize: supr.typography.sizes.base.fontSize,
                    lineHeight: supr.typography.sizes.base.lineHeight,
                    fontWeight: supr.typography.weights.semibold,
                  }}>
                  {threadHubStore.user.displayName} (
                  {threadHubStore.user.handle})
                </Text>
                <Text
                  style={{
                    color: supr.colors.textMuted,
                    fontSize: supr.typography.sizes.xs.fontSize,
                    lineHeight: supr.typography.sizes.xs.lineHeight,
                  }}>
                  Provider: {threadHubStore.user.provider}
                  {threadHubStore.user.email
                    ? ` · ${threadHubStore.user.email}`
                    : ''}
                  {threadHubStore.user.phoneNumber
                    ? ` · ${threadHubStore.user.phoneNumber}`
                    : ''}
                </Text>
                <Text
                  style={{
                    color: supr.colors.brand,
                    fontSize: supr.typography.sizes.xs.fontSize,
                    lineHeight: supr.typography.sizes.xs.lineHeight,
                  }}>
                  Firebase (
                  {threadHubStore.bridgeStatus.projectId || 'BYO / Local-Only'}
                  ):{' '}
                  {threadHubStore.bridgeStatus.initialized
                    ? `Native Android SDK · App Check (${threadHubStore.bridgeStatus.appCheckMode})`
                    : 'Cloud REST & Local-First Ready'}{' '}
                  · Model: {threadHubStore.remoteConfig.gemini_primary_model}
                </Text>
                <View style={styles.chipRow}>
                  <SuprButton
                    size="sm"
                    variant={
                      threadHubStore.user.provider === 'google'
                        ? 'primary'
                        : 'secondary'
                    }
                    onPress={() => {
                      void threadHubStore
                        .signInWithGoogle()
                        .then(() => setHubNotice('Signed in with Google.'))
                        .catch(e =>
                          setHubNotice(
                            e instanceof Error ? e.message : String(e),
                          ),
                        );
                    }}>
                    Google Sign-In
                  </SuprButton>
                  <SuprButton
                    size="sm"
                    variant={authMode === 'email' ? 'primary' : 'outline'}
                    onPress={() =>
                      setAuthMode(m => (m === 'email' ? 'none' : 'email'))
                    }>
                    Email
                  </SuprButton>
                  <SuprButton
                    size="sm"
                    variant={authMode === 'phone' ? 'primary' : 'outline'}
                    onPress={() =>
                      setAuthMode(m => (m === 'phone' ? 'none' : 'phone'))
                    }>
                    Phone OTP
                  </SuprButton>
                  <SuprButton
                    size="sm"
                    variant="ghost"
                    onPress={() => {
                      void threadHubStore.refreshFirebaseBridge().then(st => {
                        setHubNotice(
                          `Synced Firebase (${st.projectId || 'Local-Only'}) · Primary AI: ${threadHubStore.remoteConfig.gemini_primary_model}`,
                        );
                      });
                    }}>
                    Sync Config
                  </SuprButton>
                  {threadHubStore.user.provider !== 'anonymous' ? (
                    <SuprButton
                      size="sm"
                      variant="ghost"
                      onPress={() => {
                        void threadHubStore
                          .signOutAccount()
                          .then(() => setHubNotice('Signed out.'));
                      }}>
                      Sign out
                    </SuprButton>
                  ) : null}
                </View>
              </SuprCard>

              {authMode === 'email' ? (
                <SuprCard style={{gap: supr.spacing[2]}}>
                  <SuprInput
                    label="Email"
                    autoCapitalize="none"
                    keyboardType="email-address"
                    placeholder="you@example.com"
                    value={email}
                    onChangeText={setEmail}
                  />
                  <SuprInput
                    label="Password (6+ characters)"
                    secureTextEntry
                    placeholder="••••••••"
                    value={password}
                    onChangeText={setPassword}
                  />
                  <View style={styles.chipRow}>
                    <SuprButton
                      size="sm"
                      variant="primary"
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
                    </SuprButton>
                    <SuprButton
                      size="sm"
                      variant="outline"
                      onPress={() => {
                        void threadHubStore
                          .signUpWithEmail(email, password)
                          .then(() => {
                            setAuthMode('none');
                            setHubNotice(
                              'Created account with Email & Password.',
                            );
                          })
                          .catch(e =>
                            setHubNotice(
                              e instanceof Error ? e.message : String(e),
                            ),
                          );
                      }}>
                      Create account
                    </SuprButton>
                  </View>
                </SuprCard>
              ) : null}

              {authMode === 'phone' ? (
                <SuprCard style={{gap: supr.spacing[2]}}>
                  <SuprInput
                    label="Phone number"
                    keyboardType="phone-pad"
                    placeholder="+14155550199"
                    value={phoneNumber}
                    onChangeText={setPhoneNumber}
                  />
                  <SuprButton
                    size="sm"
                    variant="secondary"
                    onPress={() => {
                      void threadHubStore
                        .startPhoneAuth(phoneNumber)
                        .then(() =>
                          setHubNotice(
                            `Verification SMS sent to ${phoneNumber}.`,
                          ),
                        )
                        .catch(e =>
                          setHubNotice(
                            e instanceof Error ? e.message : String(e),
                          ),
                        );
                    }}>
                    Send SMS code
                  </SuprButton>
                  {threadHubStore.pendingPhoneVerificationId ? (
                    <>
                      <SuprInput
                        label="6-digit SMS code"
                        keyboardType="number-pad"
                        maxLength={6}
                        placeholder="123456"
                        value={smsCode}
                        onChangeText={setSmsCode}
                      />
                      <SuprButton
                        size="sm"
                        variant="primary"
                        onPress={() => {
                          void threadHubStore
                            .confirmPhoneAuth(smsCode)
                            .then(() => {
                              setAuthMode('none');
                              setSmsCode('');
                              setHubNotice('Verified phone & signed in.');
                            })
                            .catch(e =>
                              setHubNotice(
                                e instanceof Error ? e.message : String(e),
                              ),
                            );
                        }}>
                        Verify & Sign in
                      </SuprButton>
                    </>
                  ) : null}
                </SuprCard>
              ) : null}
            </View>
          ) : null}
        </ThreadSection>
      ) : (
        <>
          <ThreadSection
            index={1}
            title="On-device memory"
            description="Keep daily facts organized in MEMORY.md on this device.">
            {hubNotice ? (
              <Text
                style={{
                  color: supr.colors.brand,
                  fontSize: supr.typography.sizes.xs.fontSize,
                  lineHeight: supr.typography.sizes.xs.lineHeight,
                }}>
                {hubNotice}
              </Text>
            ) : null}
            <SuprButton
              testID="library-consolidate-memory"
              size="md"
              variant="primary"
              icon={
                <Icon
                  name="weather-night"
                  size={16}
                  color={supr.colors.brandForeground}
                />
              }
              onPress={() => {
                void threadHubStore.runNightlyDream().then(res => {
                  setHubNotice(
                    res.extractedFacts.length > 0
                      ? `Consolidated ${res.extractedFacts.length} daily facts into MEMORY.md.`
                      : 'MEMORY.md is already up to date.',
                  );
                });
              }}>
              Consolidate Dream Memory
            </SuprButton>
          </ThreadSection>

          <View
            testID="library-local-only-notice"
            style={[
              styles.noticeBar,
              {
                backgroundColor: supr.colors.surface,
                borderColor: supr.colors.border,
                borderRadius: supr.radii.rounded,
              },
            ]}>
            <View style={styles.noticeCopy}>
              <Icon
                name="lock-outline"
                size={16}
                color={supr.colors.textMuted}
              />
              <Text
                numberOfLines={1}
                style={{
                  flex: 1,
                  color: supr.colors.textMuted,
                  fontSize: supr.typography.sizes.xs.fontSize,
                  lineHeight: supr.typography.sizes.xs.lineHeight,
                }}>
                Stay on this device is on · Cloud Hub and sharing are paused
              </Text>
            </View>
            <Pressable
              testID="library-notice-settings"
              accessibilityRole="button"
              accessibilityLabel="Open Settings"
              onPress={() => navigation.navigate(ROUTES.SETTINGS)}
              hitSlop={8}>
              <Text
                style={{
                  color: supr.colors.brand,
                  fontSize: supr.typography.sizes.xs.fontSize,
                  lineHeight: supr.typography.sizes.xs.lineHeight,
                  fontWeight: supr.typography.weights.semibold,
                }}>
                Settings
              </Text>
            </Pressable>
          </View>
        </>
      )}
    </ThreadPage>
  );
});

const styles = StyleSheet.create({
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  noticeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  noticeCopy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
});
