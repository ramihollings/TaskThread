/**
 * RoutinesScreen — Lane A: list the user's deterministic routines, run them,
 * delete them.
 *
 * NOTE on localization: strings are hardcoded English for now, matching the
 * convention noted in PatternsScreen (other locales fall back to English).
 *
 * NOTE on navigation: route names below are registered centrally by the
 * coordinator (navigation files are not touched by this lane). They must
 * match the names used when registering these screens.
 * - 'AutomationDisclosure' -> AutomationDisclosureScreen
 * - 'RoutineEdit'          -> RoutineEditScreen (params: {routineId?: string})
 * - 'RecordRoutine'        -> RecordRoutineScreen
 *
 * Feature gating: the whole feature requires Task Thread Pro (patternStore.isPro,
 * same source ProPaywallSheet reads). Running additionally requires the
 * accessibility service; the disclosure screen is the mandatory gate before
 * the user is ever sent to system Accessibility settings.
 */
import React, {useCallback, useContext, useRef, useState} from 'react';
import {View, FlatList, Alert} from 'react-native';
import {Text, Button, IconButton} from 'react-native-paper';
import {observer} from 'mobx-react-lite';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {ThreadAvatar} from '../../components/ThreadAvatar';

import {useTheme} from '../../hooks';
import {L10nContext} from '../../utils';
import {AccessibleActivityIndicator} from '../../components/AccessibleActivityIndicator';
import Animated from 'react-native-reanimated';
import {fadeInEntering} from '../../theme/transitions';
import {patternStore} from '../../store';
import {ProPaywallSheet} from '../../components/ProPaywallSheet';
import {automationBridge} from '../../automation/AutomationBridge';
import {routineStore} from '../../automation/routineStore';
import {runRoutine, RoutineRunError} from '../../automation/routineRunner';
import type {Routine} from '../../automation/types';
import {createRoutinesListStyles} from './styles';

export const ROUTES = {
  disclosure: 'AutomationDisclosure',
  edit: 'RoutineEdit',
  record: 'RecordRoutine',
} as const;

function formatUpdatedAt(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export const RoutinesScreen: React.FC = observer(() => {
  const theme = useTheme();
  const l10n = useContext(L10nContext);
  const styles = createRoutinesListStyles(theme);
  const navigation = useNavigation<any>();

  const [routines, setRoutines] = useState<Routine[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [progress, setProgress] = useState<{
    stepIndex: number;
    totalSteps: number;
  } | null>(null);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const isPro = patternStore.isPro;

  const refresh = useCallback(async () => {
    try {
      setRoutines(await routineStore.listRoutines());
    } catch (e) {
      if (__DEV__) {
        console.warn('[Routines] failed to load routines', e);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh().catch(() => {});
    }, [refresh]),
  );

  const requirePro = useCallback((): boolean => {
    if (!patternStore.isPro) {
      setPaywallVisible(true);
      return false;
    }
    return true;
  }, []);

  const handleRun = useCallback(
    async (routine: Routine) => {
      if (!requirePro()) {
        return;
      }
      let enabled = false;
      try {
        enabled = await automationBridge.isServiceEnabled();
      } catch {
        enabled = false;
      }
      if (!enabled) {
        // Disclosure is the mandatory gate before system settings.
        const accepted = await routineStore.isDisclosureAccepted();
        if (!accepted) {
          navigation.navigate(ROUTES.disclosure);
        } else {
          automationBridge.openAccessibilitySettings();
        }
        return;
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setRunningId(routine.id);
      setProgress(null);
      try {
        await runRoutine(routine, automationBridge, {
          signal: controller.signal,
          onStep: event =>
            setProgress({
              stepIndex: event.stepIndex,
              totalSteps: event.totalSteps,
            }),
        });
        Alert.alert(
          'Routine finished',
          `"${routine.name}" completed all ${routine.steps.length} step(s).`,
        );
      } catch (e) {
        if (e instanceof RoutineRunError && e.reason === 'aborted') {
          return; // user cancelled — no alert needed
        }
        Alert.alert(
          'Routine stopped',
          e instanceof Error ? e.message : String(e),
        );
      } finally {
        abortRef.current = null;
        setRunningId(null);
        setProgress(null);
      }
    },
    [navigation, requirePro],
  );

  const handleCancelRun = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleDelete = useCallback(
    (routine: Routine) => {
      if (!requirePro()) {
        return;
      }
      Alert.alert(
        'Delete routine?',
        `"${routine.name}" will be permanently deleted.`,
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => {
              routineStore
                .deleteRoutine(routine.id)
                .then(() => refresh())
                .catch(e => {
                  Alert.alert(
                    'Delete failed',
                    e instanceof Error ? e.message : String(e),
                  );
                });
            },
          },
        ],
      );
    },
    [refresh, requirePro],
  );

  const handleEdit = useCallback(
    (routine: Routine) => {
      if (!requirePro()) {
        return;
      }
      navigation.navigate(ROUTES.edit, {routineId: routine.id});
    },
    [navigation, requirePro],
  );

  const handleCreate = useCallback(() => {
    if (!requirePro()) {
      return;
    }
    navigation.navigate(ROUTES.edit, {});
  }, [navigation, requirePro]);

  const handleRecord = useCallback(() => {
    if (!requirePro()) {
      return;
    }
    navigation.navigate(ROUTES.record);
  }, [navigation, requirePro]);

  const renderItem = useCallback(
    ({item}: {item: Routine}) => {
      const running = runningId === item.id;
      return (
        <ThreadSection style={styles.card}>
          <View style={styles.cardHeading}>
            <View style={styles.cardCopy}>
              <Text variant="labelSmall">
                {item.steps.length} steps · updated{' '}
                {formatUpdatedAt(item.updatedAt)}
              </Text>
              <Text accessibilityRole="header" variant="titleLarge">
                {item.name}
              </Text>
            </View>
            <View style={styles.cardHeaderActions}>
              <IconButton
                icon="pencil-outline"
                accessibilityLabel={`Edit ${item.name}`}
                onPress={() => handleEdit(item)}
                disabled={runningId !== null}
              />
              <IconButton
                icon="delete-outline"
                accessibilityLabel={`Delete ${item.name}`}
                onPress={() => handleDelete(item)}
                disabled={runningId !== null}
              />
            </View>
          </View>
          <Text variant="bodyMedium">
            Your saved sequence of actions, replayed in the order you chose.
          </Text>
          {running ? (
            <View style={styles.runningRow}>
              <AccessibleActivityIndicator
                size="small"
                accessibilityLabel={l10n.accessibility.loadingRoutines}
              />
              <Text variant="bodyMedium">
                {progress
                  ? `Step ${progress.stepIndex + 1} of ${progress.totalSteps}…`
                  : 'Starting…'}
              </Text>
              <Button onPress={handleCancelRun}>Cancel</Button>
            </View>
          ) : (
            <Button
              mode="contained-tonal"
              onPress={() => handleRun(item)}
              disabled={runningId !== null}
              icon="play">
              Run
            </Button>
          )}
        </ThreadSection>
      );
    },
    [
      runningId,
      progress,
      handleRun,
      handleCancelRun,
      l10n.accessibility.loadingRoutines,
      handleEdit,
      handleDelete,
      styles,
    ],
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ThreadPage
        title="Routines"
        eyebrow="Workspace"
        description="Turn a repeat task into a sequence you control. Record your own actions or compose every step."
        scroll={false}>
        <FlatList
          data={routines}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View style={styles.listHeader}>
              {!isPro ? (
                <ThreadSection
                  title="Routines are a Task Thread Pro feature"
                  description="Subscribe to create and run your own automations.">
                  <Button
                    mode="contained"
                    onPress={() => setPaywallVisible(true)}>
                    Go Pro
                  </Button>
                </ThreadSection>
              ) : null}
              <ThreadSection
                title="Build your next routine"
                description="Android accessibility access is required to record or run. You'll review what it can observe before enabling it.">
                <View style={styles.createActions}>
                  <Button
                    mode="contained"
                    icon="plus"
                    accessibilityLabel="Create routine"
                    onPress={handleCreate}>
                    Build steps
                  </Button>
                  <Button
                    mode="outlined"
                    icon="record"
                    accessibilityLabel="Record routine"
                    onPress={handleRecord}>
                    Record actions
                  </Button>
                </View>
              </ThreadSection>
              <Text accessibilityRole="header" variant="titleMedium">
                Saved routines · {routines.length}
              </Text>
            </View>
          }
          ListEmptyComponent={
            loading ? (
              <View style={styles.loading}>
                <AccessibleActivityIndicator
                  accessibilityLabel={l10n.accessibility.loadingRoutines}
                  announceOnMount
                />
              </View>
            ) : (
              <Animated.View entering={fadeInEntering} style={styles.empty}>
                <ThreadAvatar size={88} paused />
                <Text variant="titleLarge">No routines yet</Text>
                <Text variant="bodyMedium" style={styles.emptySub}>
                  Record yourself doing a task once, or build the steps
                  manually. Review the sequence before running it; some apps may
                  restrict accessibility access.
                </Text>
              </Animated.View>
            )
          }
        />
      </ThreadPage>
      <ProPaywallSheet
        isVisible={paywallVisible}
        onClose={() => setPaywallVisible(false)}
      />
    </SafeAreaView>
  );
});
