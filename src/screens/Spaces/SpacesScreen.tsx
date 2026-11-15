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
import {Alert, FlatList, View} from 'react-native';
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
import {SpaceRefresher} from '../../services/spaces/refresh';
import {createComposioSpaceFetcher} from '../../services/spaces/composioRefresh';
import type {Space} from '../../services/spaces/types';
import {
  KIND_LABELS,
  REFRESH_INTERVALS_MINUTES,
  refreshLabel,
} from '../../services/spaces/types';
import {createSpacesStyles} from './styles';

export const SpacesScreen: React.FC = observer(() => {
  const theme = useTheme();
  const navigation = useNavigation<any>();
  const styles = createSpacesStyles(theme);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftItem, setDraftItem] = useState('');
  const [renaming, setRenaming] = useState(false);
  const refresherRef = useRef<SpaceRefresher | null>(null);

  const isPro = patternStore.isPro;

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
            void spaceStore.delete(space.id).then(() => setSelectedId(null));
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
                “track my workouts” — and Task Thread builds it as a screen you
                can pin here. It refreshes from your connected apps while the
                app is open.
              </Text>
              <Button
                mode="contained"
                style={{marginTop: 16}}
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
            <ActivityIndicator color={theme.colors.champagne} />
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
          <ThreadSection title="Manage this Space">
            <View style={styles.detailActions}>
              <Button mode="text" onPress={() => setSelectedId(null)}>
                ← All Spaces
              </Button>
              <Button
                mode="outlined"
                loading={refreshingId === selected.id}
                onPress={() => void refreshNow(selected.id)}>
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
                onPress={() =>
                  void spaceStore.setPinned(selected.id, !selected.pinned)
                }>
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
                      void spaceStore
                        .rename(selected.id, draftName)
                        .then(() => setRenaming(false));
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
                  onPress={() =>
                    void spaceStore.setRefreshMinutes(selected.id, minutes)
                  }>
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
                    void spaceStore
                      .addRow(selected.id, {title: draftItem.trim()})
                      .then(() => setDraftItem(''));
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
            <Text style={styles.meta}>
              {spaces.length} Spaces ·{' '}
              {spaces.filter(space => space.pinned).length} pinned
            </Text>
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
                  onPress={() =>
                    void spaceStore.setPinned(item.id, !item.pinned)
                  }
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
