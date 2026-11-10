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
import React, {useCallback, useRef, useState} from 'react';
import {View, FlatList, Alert} from 'react-native';
import {
  Text,
  Button,
  Card,
  FAB,
  ActivityIndicator,
  IconButton,
} from 'react-native-paper';
import {observer} from 'mobx-react-lite';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';

import {useTheme} from '../../hooks';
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
        <Card style={styles.card}>
          <Card.Title
            title={item.name}
            subtitle={`${item.steps.length} step(s) · updated ${formatUpdatedAt(item.updatedAt)}`}
            right={props => (
              <View style={styles.cardHeaderActions}>
                <IconButton
                  {...props}
                  icon="pencil"
                  accessibilityLabel={`Edit ${item.name}`}
                  onPress={() => handleEdit(item)}
                  disabled={runningId !== null}
                />
                <IconButton
                  {...props}
                  icon="delete"
                  accessibilityLabel={`Delete ${item.name}`}
                  onPress={() => handleDelete(item)}
                  disabled={runningId !== null}
                />
              </View>
            )}
          />
          <Card.Actions>
            {running ? (
              <>
                <View style={styles.runningRow}>
                  <ActivityIndicator size="small" />
                  <Text variant="bodyMedium">
                    {progress
                      ? `Step ${progress.stepIndex + 1} of ${progress.totalSteps}…`
                      : 'Starting…'}
                  </Text>
                </View>
                <Button onPress={handleCancelRun}>Cancel</Button>
              </>
            ) : (
              <Button
                mode="contained"
                onPress={() => handleRun(item)}
                disabled={runningId !== null}>
                Run
              </Button>
            )}
          </Card.Actions>
        </Card>
      );
    },
    [
      runningId,
      progress,
      handleRun,
      handleCancelRun,
      handleEdit,
      handleDelete,
      styles,
    ],
  );

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['top', 'bottom', 'left', 'right']}>
      <Animated.View entering={fadeInEntering} style={styles.container}>
        {!isPro && (
          <View style={styles.proBanner}>
            <Text variant="bodyMedium" style={styles.proBannerText}>
              Routines are a Task Thread Pro feature. Subscribe to create and run
              your own automations.
            </Text>
            <Button
              mode="contained"
              onPress={() => setPaywallVisible(true)}
              style={styles.proButton}>
              Go Pro
            </Button>
          </View>
        )}
        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator />
          </View>
        ) : routines.length === 0 ? (
          <View style={styles.empty}>
            <Text variant="titleMedium">No routines yet</Text>
            <Text variant="bodyMedium" style={styles.emptySub}>
              Record yourself doing a task once, or build the steps manually —
              Task Thread will replay them exactly, every time.
            </Text>
          </View>
        ) : (
          <FlatList
            data={routines}
            keyExtractor={item => item.id}
            renderItem={renderItem}
            contentContainerStyle={styles.listContent}
          />
        )}
        <FAB
          icon="plus"
          accessibilityLabel="Create routine"
          style={styles.fabCreate}
          onPress={handleCreate}
        />
        <FAB
          icon="record"
          accessibilityLabel="Record routine"
          style={styles.fabRecord}
          onPress={handleRecord}
        />
      </Animated.View>
      <ProPaywallSheet
        isVisible={paywallVisible}
        onClose={() => setPaywallVisible(false)}
      />
    </SafeAreaView>
  );
});
