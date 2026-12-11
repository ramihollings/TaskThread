/**
 * SpacesScreen — the user's pinned Spaces (trackers, planners, boards).
 *
 * List view: every Space, pinned first, with its kind, source app, and
 * refresh cadence. Detail view: the Space rendered by `buildSpaceHtml`
 * inside a sandboxed WebView — the same envelope as HtmlPreviewBubble:
 * CSP `default-src 'none'`, `baseUrl: 'about:blank'`, navigation pinned
 * to about:blank, JavaScript OFF (generated Spaces contain no script),
 * no native bridge (`onMessage` / `injectedJavaScript` are absent),
 * no DOM storage, no file access.
 *
 * Refresh runs only while this screen is mounted (foreground timer in
 * SpaceRefresher) — nothing refreshes when the app is closed.
 *
 * Pro gate: free users see the feature locked with a plain explanation
 * and a button that opens the Pro paywall sheet. The gate is the same
 * `patternStore.isPro` the talent engine's `checkPro` reads.
 *
 * NOTE on localization: strings are hardcoded English for now, matching
 * the convention noted in PatternsScreen / RoutinesScreen (other locales
 * fall back to English).
 */
import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {Alert, FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import {observer} from 'mobx-react-lite';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {WebView} from 'react-native-webview';
import Animated from 'react-native-reanimated';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import {ROUTES} from '../../utils/navigationConstants';
import {ProjectPicker} from '../../components/ProjectPicker';
import {AccessibleActivityIndicator} from '../../components/AccessibleActivityIndicator';
import {L10nContext} from '../../utils';
import {workspaceStore} from '../../store/WorkspaceStore';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {
  SuprButton,
  SuprCard,
  SuprChip,
  SuprInput,
  useSuprTheme,
} from '../../components/SuprSurface';
import {Sheet} from '../../components/Sheet';
import {ThreadAvatar} from '../../components/ThreadAvatar';
import {fadeInEntering} from '../../theme/transitions';
// Direct import (not via the store index): the barrel's export-star copy
// can resolve to a different binding mid-cycle (same hazard documented
// in src/store/index.ts for providerAuthStore/composioStore).
import {patternStore} from '../../store/PatternStore';
import {ProPaywallSheet} from '../../components/ProPaywallSheet';
import {spaceStore} from '../../services/spaces/store';
import {buildSpaceHtml} from '../../services/spaces/render';
import {buildSpaceExport} from '../../services/spaces/export';
import {shareLocalTextFile} from '../../services/skills/files';
import {SpaceRefresher} from '../../services/spaces/refresh';
import {createComposioSpaceFetcher} from '../../services/spaces/composioRefresh';
import type {Space} from '../../services/spaces/types';
import {
  KIND_LABELS,
  REFRESH_INTERVALS_MINUTES,
  refreshLabel,
} from '../../services/spaces/types';
import {threadHubStore} from '../../store/ThreadHubStore';
import {isCloudUiVisible} from '../../services/privacy/cloudVisibility';
import type {SpaceVisibility} from '../../services/firebase';
import {createSpacesStyles} from './styles';

export const SpacesScreen: React.FC<{route?: {params?: {spaceId?: string}}}> =
  observer(({route}) => {
    const supr = useSuprTheme();
    const l10n = useContext(L10nContext);
    const navigation = useNavigation<any>();
    const styles = createSpacesStyles(supr);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [paywallVisible, setPaywallVisible] = useState(false);
    const [manageSheetVisible, setManageSheetVisible] = useState(false);
    const [refreshingId, setRefreshingId] = useState<string | null>(null);
    const [draftName, setDraftName] = useState('');
    const [draftItem, setDraftItem] = useState('');
    const [renaming, setRenaming] = useState(false);
    const [historyVisible, setHistoryVisible] = useState(false);
    const [operationBusy, setOperationBusy] = useState(false);
    const [operationError, setOperationError] = useState<string | null>(null);

    const perform = async (operation: () => Promise<unknown>) => {
      setOperationBusy(true);
      setOperationError(null);
      try {
        await operation();
      } catch (error) {
        setOperationError(
          error instanceof Error ? error.message : String(error),
        );
      } finally {
        setOperationBusy(false);
      }
    };

    useEffect(() => {
      if (route?.params?.spaceId) {
        setSelectedId(route.params.spaceId);
      }
    }, [route?.params?.spaceId]);

    useEffect(() => {
      setRenaming(false);
      setDraftName('');
      setDraftItem('');
      setHistoryVisible(false);
      setManageSheetVisible(false);
      setOperationError(null);
    }, [selectedId]);

    const refresherRef = useRef<SpaceRefresher | null>(null);

    const isPro = patternStore.isPro;
    const cloudVisible = isCloudUiVisible();

    // Foreground-only scheduled refresh: starts when the screen mounts,
    // stops when it unmounts. Nothing refreshes while the app is closed.
    useEffect(() => {
      if (!isPro) {
        return;
      }
      const refresher = new SpaceRefresher({
        store: spaceStore,
        fetcher: createComposioSpaceFetcher(),
      });
      refresherRef.current = refresher;
      refresher.start();
      return () => {
        refresher.stop();
        refresherRef.current = null;
      };
    }, [isPro]);

    useFocusEffect(
      useCallback(() => {
        void spaceStore.load();
        void threadHubStore.load();
      }, []),
    );

    const rawSpaces = spaceStore.spaces;
    const spaces = useMemo(
      () =>
        [...rawSpaces].sort((a, b) => {
          if (a.pinned !== b.pinned) {
            return a.pinned ? -1 : 1;
          }
          return b.updatedAt - a.updatedAt;
        }),
      [rawSpaces],
    );

    const selected = selectedId ? spaceStore.getById(selectedId) : undefined;

    const refreshNow = useCallback(async (id: string) => {
      setRefreshingId(id);
      try {
        const refresher = refresherRef.current;
        if (refresher) {
          await refresher.refreshOne(id);
        }
      } finally {
        setRefreshingId(null);
      }
    }, []);

    const confirmDelete = useCallback((space: Space) => {
      Alert.alert(
        `Delete “${space.name}”?`,
        'The Space and its refresh schedule will be gone. This cannot be undone.',
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => {
              void perform(async () => {
                await spaceStore.delete(space.id);
                setManageSheetVisible(false);
                setSelectedId(null);
              });
            },
          },
        ],
      );
    }, []);

    if (!isPro) {
      return (
        <SafeAreaView style={styles.safeArea} edges={['bottom']}>
          <ThreadPage
            title="Spaces"
            eyebrow="Workspace"
            description="Useful screens shaped around your life.">
            <ThreadSection title="A home for ongoing work">
              <Animated.View entering={fadeInEntering} style={styles.empty}>
                <ThreadAvatar size={104} aiState="IDLE" paused />
                <Text
                  style={{
                    color: supr.colors.text,
                    fontSize: supr.typography.sizes.base.fontSize,
                    lineHeight: supr.typography.sizes.base.lineHeight,
                    fontWeight: supr.typography.weights.semibold,
                    textAlign: 'center',
                  }}>
                  Spaces are a Task Thread Pro feature
                </Text>
                <Text style={styles.emptySub}>
                  Describe a tracker, planner, or board in chat — for example
                  “track my workouts” — and Task Thread builds it as a screen
                  you can pin here. It refreshes from your connected apps while
                  the app is open.
                </Text>
                <View style={layoutStyles.paywallButton}>
                  <SuprButton
                    variant="primary"
                    size="md"
                    shape="pill"
                    onPress={() => setPaywallVisible(true)}>
                    Go Pro
                  </SuprButton>
                </View>
              </Animated.View>
            </ThreadSection>
          </ThreadPage>
          <ProPaywallSheet
            isVisible={paywallVisible}
            onClose={() => setPaywallVisible(false)}
          />
        </SafeAreaView>
      );
    }

    if (!spaceStore.loaded) {
      return (
        <SafeAreaView style={styles.safeArea} edges={['bottom']}>
          <ThreadPage
            title="Spaces"
            eyebrow="Workspace"
            description="Loading your trackers, planners, and boards…"
            scroll={false}>
            <View style={styles.loading}>
              <AccessibleActivityIndicator
                color={supr.colors.brand}
                accessibilityLabel={l10n.accessibility.loadingSpaces}
                announceOnMount
              />
            </View>
          </ThreadPage>
        </SafeAreaView>
      );
    }

    if (selected) {
      const html = buildSpaceHtml(selected);
      const published = threadHubStore.getPublishedSpace(selected.id);
      const revisions = spaceStore.getRevisions(selected.id);
      const publishWithMode = (mode: SpaceVisibility) => {
        void perform(async () => {
          await threadHubStore.publishSpace(selected, mode);
        });
      };

      return (
        <SafeAreaView style={styles.safeArea} edges={['bottom']}>
          <ThreadPage
            title={selected.name}
            eyebrow={`Workspace / ${KIND_LABELS[selected.kind]}`}>
            {/* Compact Detail Bar */}
            <View style={styles.detailBar}>
              <SuprButton
                testID="space-all-spaces"
                variant="secondary"
                size="sm"
                shape="pill"
                icon={
                  <Icon
                    name="arrow-left"
                    size={15}
                    color={supr.colors.textMuted}
                  />
                }
                onPress={() => setSelectedId(null)}>
                All Spaces
              </SuprButton>
              <SuprButton
                testID="space-refresh"
                variant="outline"
                size="sm"
                shape="pill"
                disabled={refreshingId === selected.id}
                icon={
                  refreshingId === selected.id ? (
                    <AccessibleActivityIndicator
                      size="small"
                      color={supr.colors.brand}
                      accessibilityLabel={l10n.accessibility.loadingSpaces}
                    />
                  ) : (
                    <Icon name="refresh" size={15} color={supr.colors.brand} />
                  )
                }
                onPress={() => {
                  void refreshNow(selected.id);
                }}>
                Refresh
              </SuprButton>
              <SuprButton
                testID="space-manage-share"
                variant="secondary"
                size="sm"
                shape="pill"
                icon={
                  <Icon
                    name="tune-variant"
                    size={15}
                    color={supr.colors.textMuted}
                  />
                }
                onPress={() => setManageSheetVisible(true)}>
                {cloudVisible ? 'Manage & Share' : 'Manage'}
              </SuprButton>
            </View>

            {(operationError || spaceStore.error) && (
              <ThreadSection>
                <Text
                  accessibilityRole="alert"
                  style={{
                    color: supr.colors.danger,
                    fontSize: supr.typography.sizes.sm.fontSize,
                    lineHeight: supr.typography.sizes.sm.lineHeight,
                  }}>
                  {operationError || spaceStore.error}
                </Text>
              </ThreadSection>
            )}

            {/* Primary Content: Sandboxed Space WebView */}
            <WebView
              testID="space-webview"
              style={styles.webview}
              source={{html, baseUrl: 'about:blank'}}
              originWhitelist={['about:blank']}
              onShouldStartLoadWithRequest={req =>
                req.url === 'about:blank' || req.url === ''
              }
              javaScriptEnabled={false}
              domStorageEnabled={false}
              allowFileAccess={false}
              allowUniversalAccessFromFileURLs={false}
              setSupportMultipleWindows={false}
            />

            {/* Primary Quick Input: Add to your Space */}
            <ThreadSection title="Add to your Space">
              <View style={styles.editor}>
                <SuprInput
                  testID="space-add-item-input"
                  label="Add an item on this device"
                  placeholder="Add an item on this device"
                  value={draftItem}
                  onChangeText={setDraftItem}
                  maxLength={200}
                />
                <View style={styles.editorActions}>
                  <SuprButton
                    testID="space-add-item-button"
                    variant="primary"
                    size="sm"
                    disabled={!draftItem.trim()}
                    onPress={() => {
                      void perform(async () => {
                        await spaceStore.addRow(selected.id, {
                          title: draftItem.trim(),
                        });
                        setDraftItem('');
                      });
                    }}>
                    Add item
                  </SuprButton>
                </View>
                <Text style={styles.meta}>
                  {selected.source.connected
                    ? `Refreshes from ${selected.source.label}.`
                    : selected.source.enrichmentNote}
                </Text>
              </View>
            </ThreadSection>
          </ThreadPage>

          {/* Manage & Share Bottom Sheet */}
          <Sheet
            isVisible={manageSheetVisible}
            onClose={() => setManageSheetVisible(false)}
            title={cloudVisible ? 'Manage & Share' : 'Manage'}
            snapPoints={['75%', '92%']}>
            {manageSheetVisible ? (
              <Sheet.ScrollView contentContainerStyle={styles.sheetContent}>
                {/* Project Linking */}
                <SuprCard raised>
                  <Text
                    style={{
                      color: supr.colors.text,
                      fontSize: supr.typography.sizes.base.fontSize,
                      lineHeight: supr.typography.sizes.base.lineHeight,
                      fontWeight: supr.typography.weights.semibold,
                    }}>
                    Connected to your work
                  </Text>
                  <ProjectPicker
                    value={
                      workspaceStore.projectForResource('space', selected.id)
                        ?.id ?? null
                    }
                    label="Project"
                    onChange={async projectId => {
                      if (projectId) {
                        await workspaceStore.linkResource(projectId, {
                          kind: 'space',
                          id: selected.id,
                          title: selected.name,
                        });
                      } else {
                        await workspaceStore.unlinkResource(
                          'space',
                          selected.id,
                        );
                      }
                    }}
                  />
                  <Text style={styles.meta}>
                    Link this Space to a project to keep its tasks, documents
                    and conversations together.
                  </Text>
                </SuprCard>

                {/* Manage Space: Rename, Pin, Delete, Refresh Intervals */}
                <SuprCard raised>
                  <Text
                    style={{
                      color: supr.colors.text,
                      fontSize: supr.typography.sizes.base.fontSize,
                      lineHeight: supr.typography.sizes.base.lineHeight,
                      fontWeight: supr.typography.weights.semibold,
                    }}>
                    Manage this Space
                  </Text>
                  <View style={styles.detailActions}>
                    <SuprButton
                      variant="outline"
                      size="sm"
                      onPress={() => {
                        setDraftName(selected.name);
                        setRenaming(true);
                      }}>
                      Rename
                    </SuprButton>
                    <SuprButton
                      variant="outline"
                      size="sm"
                      onPress={() => {
                        void perform(() =>
                          spaceStore.setPinned(selected.id, !selected.pinned),
                        );
                      }}>
                      {selected.pinned ? 'Unpin' : 'Pin'}
                    </SuprButton>
                    <SuprButton
                      variant="danger"
                      size="sm"
                      onPress={() => confirmDelete(selected)}>
                      Delete
                    </SuprButton>
                  </View>

                  {renaming && (
                    <View style={styles.editor}>
                      <Sheet.TextInput
                        testID="space-rename-input"
                        accessibilityLabel="Space name"
                        placeholder="Space name"
                        placeholderTextColor={supr.colors.textMuted}
                        value={draftName}
                        onChangeText={setDraftName}
                        maxLength={48}
                        style={{
                          height: supr.spacing[10],
                          paddingHorizontal: supr.spacing[3],
                          borderRadius: supr.radii.rounded,
                          borderWidth: supr.borderWidth.thin,
                          borderColor: supr.colors.border,
                          backgroundColor: supr.colors.surface,
                          color: supr.colors.text,
                          fontSize: supr.typography.sizes.sm.fontSize,
                        }}
                      />
                      <View style={styles.editorActions}>
                        <SuprButton
                          variant="primary"
                          size="sm"
                          onPress={() => {
                            void perform(async () => {
                              await spaceStore.rename(selected.id, draftName);
                              setRenaming(false);
                            });
                          }}>
                          Save name
                        </SuprButton>
                        <SuprButton
                          variant="ghost"
                          size="sm"
                          onPress={() => setRenaming(false)}>
                          Cancel
                        </SuprButton>
                      </View>
                    </View>
                  )}

                  <Text style={styles.intervalLabel}>
                    Refresh: {refreshLabel(selected.refreshMinutes)} · while the
                    app is open
                  </Text>
                  <View style={styles.intervalRow}>
                    {REFRESH_INTERVALS_MINUTES.map(minutes => (
                      <SuprChip
                        key={minutes}
                        selected={selected.refreshMinutes === minutes}
                        onPress={() => {
                          void perform(() =>
                            spaceStore.setRefreshMinutes(selected.id, minutes),
                          );
                        }}>
                        {minutes === 0
                          ? 'Manual'
                          : minutes < 60
                            ? `${minutes}m`
                            : minutes === 1440
                              ? 'Daily'
                              : `${minutes / 60}h`}
                      </SuprChip>
                    ))}
                  </View>
                </SuprCard>

                {/* Live on Firebase */}
                {cloudVisible ? (
                  <SuprCard raised>
                    <Text
                      style={{
                        color: supr.colors.text,
                        fontSize: supr.typography.sizes.base.fontSize,
                        lineHeight: supr.typography.sizes.base.lineHeight,
                        fontWeight: supr.typography.weights.semibold,
                      }}>
                      Live on Firebase · Share & Collaborate
                    </Text>
                    <Text
                      style={{
                        color: supr.colors.textMuted,
                        fontSize: supr.typography.sizes.sm.fontSize,
                        lineHeight: supr.typography.sizes.sm.lineHeight,
                      }}>
                      {published
                        ? `Live on Firebase Hosting (${published.visibility}): ${published.url}`
                        : 'Publish this Space to Firebase Hosting for a live web link or real-time multiplayer board.'}
                    </Text>
                    <View style={styles.detailActions}>
                      <SuprButton
                        variant={
                          published?.visibility === 'unlisted'
                            ? 'primary'
                            : 'outline'
                        }
                        size="sm"
                        disabled={operationBusy}
                        onPress={() => publishWithMode('unlisted')}>
                        Publish live link
                      </SuprButton>
                      <SuprButton
                        variant={
                          published?.visibility === 'collaborative'
                            ? 'primary'
                            : 'outline'
                        }
                        size="sm"
                        disabled={operationBusy}
                        onPress={() => publishWithMode('collaborative')}>
                        Enable multiplayer board
                      </SuprButton>
                      <SuprButton
                        variant="outline"
                        size="sm"
                        disabled={operationBusy}
                        onPress={() => {
                          void perform(async () => {
                            await threadHubStore.publishToHub({
                              kind: 'space_template',
                              title: selected.name,
                              description: selected.description,
                              tags: [selected.kind, 'space'],
                              requiredTalents: ['create_space'],
                              payload: {
                                name: selected.name,
                                kind: selected.kind,
                                description: selected.description,
                                data: selected.data,
                              },
                            });
                          });
                        }}>
                        Share to Thread Hub
                      </SuprButton>
                      {published?.visibility === 'collaborative' && (
                        <SuprButton
                          variant="outline"
                          size="sm"
                          disabled={operationBusy}
                          onPress={() => {
                            void perform(async () => {
                              const remoteRows =
                                await threadHubStore.pullCollaborativeSpace(
                                  selected.id,
                                );
                              if (remoteRows) {
                                await spaceStore.applyRefresh(
                                  selected.id,
                                  remoteRows,
                                  'Synced collaborative edits from Firebase web board.',
                                );
                              }
                            });
                          }}>
                          Sync web edits
                        </SuprButton>
                      )}
                      {published && (
                        <SuprButton
                          variant="danger"
                          size="sm"
                          disabled={operationBusy}
                          onPress={() => {
                            void perform(() =>
                              threadHubStore.unpublishSpace(selected.id),
                            );
                          }}>
                          Unpublish
                        </SuprButton>
                      )}
                    </View>
                  </SuprCard>
                ) : null}

                {/* Version History & Export */}
                <SuprCard raised>
                  <Text
                    style={{
                      color: supr.colors.text,
                      fontSize: supr.typography.sizes.base.fontSize,
                      lineHeight: supr.typography.sizes.base.lineHeight,
                      fontWeight: supr.typography.weights.semibold,
                    }}>
                    Keep a version, take it with you
                  </Text>
                  <Text
                    style={{
                      color: supr.colors.textMuted,
                      fontSize: supr.typography.sizes.sm.fontSize,
                      lineHeight: supr.typography.sizes.sm.lineHeight,
                    }}>
                    Meaningful edits are saved as local versions. Restore
                    earlier content or export a snapshot to keep or share.
                  </Text>
                  <View style={styles.detailActions}>
                    <SuprButton
                      variant="outline"
                      size="sm"
                      onPress={() => setHistoryVisible(value => !value)}>
                      {historyVisible
                        ? 'Hide history'
                        : `Version history (${revisions.length})`}
                    </SuprButton>
                    <SuprButton
                      variant="outline"
                      size="sm"
                      disabled={operationBusy}
                      onPress={() => {
                        void perform(() =>
                          shareLocalTextFile(
                            buildSpaceExport(selected, 'html'),
                          ),
                        );
                      }}>
                      Export HTML
                    </SuprButton>
                    <SuprButton
                      variant="outline"
                      size="sm"
                      disabled={operationBusy}
                      onPress={() => {
                        void perform(() =>
                          shareLocalTextFile(
                            buildSpaceExport(selected, 'text'),
                          ),
                        );
                      }}>
                      Export text
                    </SuprButton>
                  </View>
                  {historyVisible && (
                    <View style={styles.editor}>
                      <Text style={styles.meta}>
                        Up to 10 versions are kept, within this Space’s storage
                        budget. Refresh timestamps and pin changes do not create
                        versions. Restoring keeps your current connection and
                        refresh settings.
                      </Text>
                      {!revisions.length && (
                        <Text
                          style={{
                            color: supr.colors.textMuted,
                            fontSize: supr.typography.sizes.sm.fontSize,
                            lineHeight: supr.typography.sizes.sm.lineHeight,
                          }}>
                          History starts with your next content edit. Your
                          existing Space is safe.
                        </Text>
                      )}
                      {revisions.map((revision, index) => (
                        <View key={revision.id} style={styles.revisionCard}>
                          <Text
                            style={{
                              color: supr.colors.text,
                              fontSize: supr.typography.sizes.sm.fontSize,
                              lineHeight: supr.typography.sizes.sm.lineHeight,
                              fontWeight: supr.typography.weights.semibold,
                            }}>
                            {index === 0 ? 'Current · ' : ''}
                            {revision.reason}
                          </Text>
                          <Text style={styles.meta}>
                            {new Date(revision.savedAt).toLocaleString()} ·{' '}
                            {revision.snapshot.data.length} items
                          </Text>
                          <Text
                            numberOfLines={2}
                            style={{
                              color: supr.colors.textMuted,
                              fontSize: supr.typography.sizes.xs.fontSize,
                              lineHeight: supr.typography.sizes.xs.lineHeight,
                            }}>
                            {revision.snapshot.name}
                            {revision.snapshot.data[0]
                              ? ` · ${revision.snapshot.data[0].title}`
                              : ''}
                          </Text>
                          {index > 0 && (
                            <SuprButton
                              variant="outline"
                              size="sm"
                              disabled={operationBusy}
                              onPress={() =>
                                Alert.alert(
                                  'Restore this version?',
                                  'The current content will stay in your version history. Connected data can replace restored content on the next refresh; choose Manual refresh to keep your restored copy.',
                                  [
                                    {text: 'Cancel', style: 'cancel'},
                                    {
                                      text: 'Restore version',
                                      onPress: () => {
                                        void perform(() =>
                                          spaceStore.restoreRevision(
                                            selected.id,
                                            revision.id,
                                          ),
                                        );
                                      },
                                    },
                                  ],
                                )
                              }>
                              Restore version
                            </SuprButton>
                          )}
                        </View>
                      ))}
                    </View>
                  )}
                </SuprCard>
              </Sheet.ScrollView>
            ) : null}
          </Sheet>
        </SafeAreaView>
      );
    }

    return (
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <ThreadPage
          title="Spaces"
          eyebrow="Workspace"
          description="Trackers, planners, and boards you build in conversation. Refreshes run only while the app is open."
          scroll={false}
          action={
            <SuprButton
              variant="primary"
              size="sm"
              shape="pill"
              icon={
                <Icon
                  name="plus"
                  size={15}
                  color={supr.colors.brandForeground}
                />
              }
              onPress={() => navigation.navigate(ROUTES.CHAT)}>
              Create in chat
            </SuprButton>
          }>
          <FlatList
            data={spaces}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.listContent}
            ListHeaderComponent={
              <View>
                {(operationError || spaceStore.error) && (
                  <Text
                    accessibilityRole="alert"
                    style={{
                      color: supr.colors.danger,
                      fontSize: supr.typography.sizes.sm.fontSize,
                      lineHeight: supr.typography.sizes.sm.lineHeight,
                    }}>
                    {operationError || spaceStore.error}
                  </Text>
                )}
                <Text style={styles.meta}>
                  {spaces.length} Spaces ·{' '}
                  {spaces.filter(space => space.pinned).length} pinned
                </Text>
              </View>
            }
            ListEmptyComponent={
              <Animated.View entering={fadeInEntering} style={styles.empty}>
                <ThreadAvatar size={104} aiState="IDLE" paused />
                <Text
                  style={{
                    color: supr.colors.text,
                    fontSize: supr.typography.sizes.lg.fontSize,
                    lineHeight: supr.typography.sizes.lg.lineHeight,
                    fontWeight: supr.typography.weights.semibold,
                  }}>
                  No Spaces yet
                </Text>
                <Text style={styles.emptySub}>
                  In chat, try “track my workouts”, “plan next week’s meals”, or
                  “a board for the house move”.
                </Text>
              </Animated.View>
            }
            renderItem={({item}) => (
              <ThreadSection>
                <View style={styles.cardHeading}>
                  <View style={styles.cardCopy}>
                    <Text style={styles.kindLabel}>
                      {KIND_LABELS[item.kind]} · {item.source.label}
                    </Text>
                    <Text
                      onPress={() => setSelectedId(item.id)}
                      accessibilityRole="header"
                      style={{
                        color: supr.colors.text,
                        fontSize: supr.typography.sizes.lg.fontSize,
                        lineHeight: supr.typography.sizes.lg.lineHeight,
                        fontWeight: supr.typography.weights.semibold,
                      }}>
                      {item.name}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      item.pinned ? `Unpin ${item.name}` : `Pin ${item.name}`
                    }
                    onPress={() => {
                      void perform(() =>
                        spaceStore.setPinned(item.id, !item.pinned),
                      );
                    }}
                    style={styles.pinButton}>
                    <Icon
                      name={item.pinned ? 'pin' : 'pin-outline'}
                      size={18}
                      color={
                        item.pinned ? supr.colors.brand : supr.colors.textMuted
                      }
                    />
                  </Pressable>
                </View>
                <Text
                  numberOfLines={3}
                  style={{
                    color: supr.colors.text,
                    fontSize: supr.typography.sizes.sm.fontSize,
                    lineHeight: supr.typography.sizes.sm.lineHeight,
                  }}>
                  {item.description}
                </Text>
                <Text style={styles.meta}>
                  {item.source.connected
                    ? `${refreshLabel(item.refreshMinutes)} · ${item.lastRefreshedAt ? `last refreshed ${new Date(item.lastRefreshedAt).toLocaleDateString()}` : 'not refreshed yet'}`
                    : `${item.source.label} not connected · local items available`}
                </Text>
                <SuprButton
                  variant="outline"
                  size="sm"
                  onPress={() => setSelectedId(item.id)}>
                  Open Space
                </SuprButton>
              </ThreadSection>
            )}
          />
        </ThreadPage>
      </SafeAreaView>
    );
  });

const layoutStyles = StyleSheet.create({paywallButton: {marginTop: 12}});
