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
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Alert, FlatList, StyleSheet, View} from 'react-native';
import {
  ActivityIndicator,
  Button,
  IconButton,
  Text,
  TextInput,
} from 'react-native-paper';
import {observer} from 'mobx-react-lite';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {ROUTES} from '../../utils/navigationConstants';
import {ProjectPicker} from '../../components/ProjectPicker';
import {workspaceStore} from '../../store/WorkspaceStore';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {SafeAreaView} from 'react-native-safe-area-context';
import {WebView} from 'react-native-webview';

import {useTheme} from '../../hooks';
import Animated from 'react-native-reanimated';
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
    const theme = useTheme();
    const navigation = useNavigation<any>();
    const styles = createSpacesStyles(theme);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [paywallVisible, setPaywallVisible] = useState(false);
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
                <Text variant="titleMedium">
                  Spaces are a Task Thread Pro feature
                </Text>
                <Text variant="bodyMedium" style={styles.emptySub}>
                  Describe a tracker, planner, or board in chat — for example
                  “track my workouts” — and Task Thread builds it as a screen
                  you can pin here. It refreshes from your connected apps while
                  the app is open.
                </Text>
                <Button
                  mode="contained"
                  style={layoutStyles.paywallButton}
                  onPress={() => setPaywallVisible(true)}>
                  Go Pro
                </Button>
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
              <ActivityIndicator color={theme.colors.primary} />
            </View>
          </ThreadPage>
        </SafeAreaView>
      );
    }

    if (selected) {
      const html = buildSpaceHtml(selected);
      return (
        <SafeAreaView style={styles.safeArea} edges={['bottom']}>
          <ThreadPage
            title={selected.name}
            eyebrow={`Workspace / ${KIND_LABELS[selected.kind]}`}
            description={selected.description}>
            {(operationError || spaceStore.error) && (
              <ThreadSection>
                <Text
                  accessibilityRole="alert"
                  style={{color: theme.colors.error}}>
                  {operationError || spaceStore.error}
                </Text>
              </ThreadSection>
            )}
            <ThreadSection title="Connected to your work">
              <ProjectPicker
                value={
                  workspaceStore.projectForResource('space', selected.id)?.id ??
                  null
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
                    await workspaceStore.unlinkResource('space', selected.id);
                  }
                }}
              />
              <Text variant="bodySmall">
                Link this Space to a project to keep its tasks, documents and
                conversations together.
              </Text>
            </ThreadSection>
            <ThreadSection title="Manage this Space">
              <View style={styles.detailActions}>
                <Button mode="text" onPress={() => setSelectedId(null)}>
                  ← All Spaces
                </Button>
                <Button
                  mode="outlined"
                  loading={refreshingId === selected.id}
                  onPress={() => {
                    void refreshNow(selected.id);
                  }}>
                  Refresh now
                </Button>
                <Button
                  mode="outlined"
                  onPress={() => {
                    setDraftName(selected.name);
                    setRenaming(true);
                  }}>
                  Rename
                </Button>
                <Button
                  mode="outlined"
                  onPress={() => {
                    void perform(() =>
                      spaceStore.setPinned(selected.id, !selected.pinned),
                    );
                  }}>
                  {selected.pinned ? 'Unpin' : 'Pin'}
                </Button>
                <Button
                  mode="outlined"
                  textColor={theme.colors.error}
                  onPress={() => confirmDelete(selected)}>
                  Delete
                </Button>
              </View>
              {renaming && (
                <View style={styles.editor}>
                  <TextInput
                    label="Space name"
                    value={draftName}
                    onChangeText={setDraftName}
                    maxLength={48}
                  />
                  <View style={styles.editorActions}>
                    <Button
                      mode="contained"
                      onPress={() => {
                        void perform(async () => {
                          await spaceStore.rename(selected.id, draftName);
                          setRenaming(false);
                        });
                      }}>
                      Save name
                    </Button>
                    <Button mode="text" onPress={() => setRenaming(false)}>
                      Cancel
                    </Button>
                  </View>
                </View>
              )}
              <Text variant="labelMedium" style={styles.intervalLabel}>
                Refresh: {refreshLabel(selected.refreshMinutes)} · while the app
                is open
              </Text>
              <View style={styles.intervalRow}>
                {REFRESH_INTERVALS_MINUTES.map(minutes => (
                  <Button
                    key={minutes}
                    mode={
                      selected.refreshMinutes === minutes
                        ? 'contained'
                        : 'outlined'
                    }
                    compact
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
                  </Button>
                ))}
              </View>
            </ThreadSection>
            {cloudVisible ? (
              <ThreadSection title="Live on Firebase · Share & Collaborate">
                {(() => {
                  const published = threadHubStore.getPublishedSpace(
                    selected.id,
                  );
                  const publishWithMode = (mode: SpaceVisibility) => {
                    void perform(async () => {
                      await threadHubStore.publishSpace(selected, mode);
                    });
                  };
                  return (
                    <View style={styles.editor}>
                      <Text variant="bodyMedium">
                        {published
                          ? `Live on Firebase Hosting (${published.visibility}): ${published.url}`
                          : 'Publish this Space to Firebase Hosting for a live web link or real-time multiplayer board.'}
                      </Text>
                      <View style={styles.detailActions}>
                        <Button
                          mode={
                            published?.visibility === 'unlisted'
                              ? 'contained'
                              : 'outlined'
                          }
                          disabled={operationBusy}
                          onPress={() => publishWithMode('unlisted')}>
                          Publish live link
                        </Button>
                        <Button
                          mode={
                            published?.visibility === 'collaborative'
                              ? 'contained'
                              : 'outlined'
                          }
                          disabled={operationBusy}
                          onPress={() => publishWithMode('collaborative')}>
                          Enable multiplayer board
                        </Button>
                        <Button
                          mode="outlined"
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
                        </Button>
                        {published?.visibility === 'collaborative' && (
                          <Button
                            mode="outlined"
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
                          </Button>
                        )}
                        {published && (
                          <Button
                            mode="text"
                            textColor={theme.colors.error}
                            disabled={operationBusy}
                            onPress={() => {
                              void perform(() =>
                                threadHubStore.unpublishSpace(selected.id),
                              );
                            }}>
                            Unpublish
                          </Button>
                        )}
                      </View>
                    </View>
                  );
                })()}
              </ThreadSection>
            ) : null}
            <ThreadSection title="Keep a version, take it with you">
              <Text variant="bodyMedium">
                Meaningful edits are saved as local versions. Restore earlier
                content or export a snapshot to keep or share.
              </Text>
              <View style={styles.detailActions}>
                <Button
                  mode="outlined"
                  onPress={() => setHistoryVisible(value => !value)}>
                  {historyVisible
                    ? 'Hide history'
                    : `Version history (${spaceStore.getRevisions(selected.id).length})`}
                </Button>
                <Button
                  mode="outlined"
                  disabled={operationBusy}
                  onPress={() => {
                    void perform(() =>
                      shareLocalTextFile(buildSpaceExport(selected, 'html')),
                    );
                  }}>
                  Export HTML
                </Button>
                <Button
                  mode="outlined"
                  disabled={operationBusy}
                  onPress={() => {
                    void perform(() =>
                      shareLocalTextFile(buildSpaceExport(selected, 'text')),
                    );
                  }}>
                  Export text
                </Button>
              </View>
              {historyVisible && (
                <View style={styles.editor}>
                  <Text variant="bodySmall">
                    Up to 10 versions are kept, within this Space’s storage
                    budget. Refresh timestamps and pin changes do not create
                    versions. Restoring keeps your current connection and
                    refresh settings.
                  </Text>
                  {!spaceStore.getRevisions(selected.id).length && (
                    <Text>
                      History starts with your next content edit. Your existing
                      Space is safe.
                    </Text>
                  )}
                  {spaceStore
                    .getRevisions(selected.id)
                    .map((revision, index) => (
                      <View key={revision.id} style={styles.editor}>
                        <Text variant="titleSmall">
                          {index === 0 ? 'Current · ' : ''}
                          {revision.reason}
                        </Text>
                        <Text>
                          {new Date(revision.savedAt).toLocaleString()} ·{' '}
                          {revision.snapshot.data.length} items
                        </Text>
                        <Text numberOfLines={2}>
                          {revision.snapshot.name}
                          {revision.snapshot.data[0]
                            ? ` · ${revision.snapshot.data[0].title}`
                            : ''}
                        </Text>
                        {index > 0 && (
                          <Button
                            mode="outlined"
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
                          </Button>
                        )}
                      </View>
                    ))}
                </View>
              )}
            </ThreadSection>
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
            <ThreadSection title="Add to your Space">
              <View style={styles.editor}>
                <TextInput
                  label="Add an item on this device"
                  value={draftItem}
                  onChangeText={setDraftItem}
                  maxLength={200}
                />
                <View style={styles.editorActions}>
                  <Button
                    mode="outlined"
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
                  </Button>
                </View>
                <Text variant="bodySmall" style={styles.meta}>
                  {selected.source.connected
                    ? `Refreshes from ${selected.source.label}.`
                    : selected.source.enrichmentNote}
                </Text>
              </View>
            </ThreadSection>
          </ThreadPage>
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
            <Button
              mode="contained-tonal"
              icon="plus"
              onPress={() => navigation.navigate(ROUTES.CHAT)}>
              Create in chat
            </Button>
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
                    style={{color: theme.colors.error}}>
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
                <Text variant="titleLarge">No Spaces yet</Text>
                <Text variant="bodyMedium" style={styles.emptySub}>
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
                      variant="titleLarge"
                      onPress={() => setSelectedId(item.id)}
                      accessibilityRole="button">
                      {item.name}
                    </Text>
                  </View>
                  <IconButton
                    icon={item.pinned ? 'pin' : 'pin-outline'}
                    accessibilityLabel={
                      item.pinned ? `Unpin ${item.name}` : `Pin ${item.name}`
                    }
                    onPress={() => {
                      void perform(() =>
                        spaceStore.setPinned(item.id, !item.pinned),
                      );
                    }}
                  />
                </View>
                <Text variant="bodyMedium" numberOfLines={3}>
                  {item.description}
                </Text>
                <Text variant="bodySmall" style={styles.meta}>
                  {item.source.connected
                    ? `${refreshLabel(item.refreshMinutes)} · ${item.lastRefreshedAt ? `last refreshed ${new Date(item.lastRefreshedAt).toLocaleDateString()}` : 'not refreshed yet'}`
                    : `${item.source.label} not connected · local items available`}
                </Text>
                <Button mode="outlined" onPress={() => setSelectedId(item.id)}>
                  Open Space
                </Button>
              </ThreadSection>
            )}
          />
        </ThreadPage>
      </SafeAreaView>
    );
  });

const layoutStyles = StyleSheet.create({paywallButton: {marginTop: 16}});
