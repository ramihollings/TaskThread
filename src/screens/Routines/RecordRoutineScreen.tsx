/**
 * RecordRoutineScreen — record the user's own gestures as a routine draft.
 *
 * Flow: Start recording → the user leaves the app and performs the task
 * manually in the target app(s) → returns here → Stop & review → preview
 * the captured steps and warnings → name + save.
 *
 * Privacy: typed text is captured as the "***" placeholder (never raw);
 * warnings call out every placeholder that must be replaced before the
 * routine can run.
 */
import React, {useCallback, useState} from 'react';
import {View, ScrollView, Alert} from 'react-native';
import {
  Text,
  Button,
  TextInput,
  Card,
  ActivityIndicator,
  HelperText,
} from 'react-native-paper';
import {useNavigation} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';

import {useTheme} from '../../hooks';
import {
  automationBridge,
  AutomationUnavailableError,
} from '../../automation/AutomationBridge';
import {routineStore} from '../../automation/routineStore';
import {
  stopRoutineRecording,
  startRoutineRecording,
  RecordingConversion,
} from '../../automation/recorder';
import {TYPED_TEXT_PLACEHOLDER} from '../../automation/types';
import {ROUTES} from './RoutinesScreen';
import {createRecordRoutineStyles} from './styles';

type Phase = 'idle' | 'recording' | 'recorded';

function describeRecordedStep(
  step: {kind: string} & Record<string, any>,
): string {
  switch (step.kind) {
    case 'openApp':
      return `Open app ${step.packageName}`;
    case 'tap':
      return `Tap ${step.selector.by}="${step.selector.value}"`;
    case 'type':
      return `Type into ${step.selector.by}="${step.selector.value}"`;
    case 'scroll':
      return `Scroll ${step.direction}`;
    case 'wait':
      return `Wait ${step.ms}ms`;
    case 'back':
      return 'Press back';
    case 'home':
      return 'Go home';
    default:
      return step.kind;
  }
}

export const RecordRoutineScreen: React.FC = () => {
  const theme = useTheme();
  const styles = createRecordRoutineStyles(theme);
  const navigation = useNavigation<any>();

  const [phase, setPhase] = useState<Phase>('idle');
  const [busy, setBusy] = useState(false);
  const [conversion, setConversion] = useState<RecordingConversion | null>(
    null,
  );
  const [name, setName] = useState('');

  const handleStart = useCallback(async () => {
    setBusy(true);
    try {
      await startRoutineRecording(automationBridge);
      setConversion(null);
      setPhase('recording');
    } catch (e) {
      if (e instanceof AutomationUnavailableError) {
        const accepted = await routineStore.isDisclosureAccepted();
        if (!accepted) {
          navigation.navigate(ROUTES.disclosure);
        } else {
          automationBridge.openAccessibilitySettings();
        }
      } else {
        Alert.alert(
          'Recording failed',
          e instanceof Error ? e.message : String(e),
        );
      }
    } finally {
      setBusy(false);
    }
  }, [navigation]);

  const handleStop = useCallback(async () => {
    setBusy(true);
    try {
      const result = await stopRoutineRecording(automationBridge);
      setConversion(result);
      setPhase('recorded');
    } catch (e) {
      Alert.alert(
        'Recording failed',
        e instanceof Error ? e.message : String(e),
      );
    } finally {
      setBusy(false);
    }
  }, []);

  const handleSave = useCallback(async () => {
    if (!conversion) {
      return;
    }
    if (!name.trim()) {
      Alert.alert('Name required', 'Give your routine a name first.');
      return;
    }
    if (conversion.steps.length === 0) {
      Alert.alert(
        'Nothing captured',
        'No usable steps were recorded. Try again.',
      );
      return;
    }
    setBusy(true);
    try {
      await routineStore.saveRoutine({
        name: name.trim(),
        steps: conversion.steps,
      });
      navigation.goBack();
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [conversion, name, navigation]);

  const handleEditSteps = useCallback(() => {
    // The edit screen is for stored routines; for a fresh recording the
    // user saves first, then edits placeholders from the list.
    Alert.alert(
      'Save first',
      'Save this recording, then open it from the routines list to replace the "***" placeholders with real text.',
    );
  }, []);

  const hasPlaceholders =
    conversion?.steps.some(
      s => s.kind === 'type' && s.text === TYPED_TEXT_PLACEHOLDER,
    ) ?? false;

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text variant="headlineSmall">Record a routine</Text>

        {phase === 'idle' && (
          <>
            <Text variant="bodyMedium" style={styles.body}>
              Task Thread will watch what you do and turn it into replayable steps.
              Switch to the app you want to automate and perform the task once,
              exactly as you want it repeated.
            </Text>
            <Text variant="bodyMedium" style={styles.body}>
              Passwords and typed text are never recorded — text fields are
              captured as "***" for you to fill in afterwards.
            </Text>
            <Button
              mode="contained"
              onPress={handleStart}
              loading={busy}
              disabled={busy}
              icon="record">
              Start recording
            </Button>
          </>
        )}

        {phase === 'recording' && (
          <>
            <View style={styles.recordingRow}>
              <ActivityIndicator size="small" />
              <Text variant="titleMedium">Recording…</Text>
            </View>
            <Text variant="bodyMedium" style={styles.body}>
              Perform the task in the target app now, then return here to stop
              and review.
            </Text>
            <Button
              mode="contained"
              onPress={handleStop}
              loading={busy}
              disabled={busy}
              icon="stop">
              Stop & review
            </Button>
          </>
        )}

        {phase === 'recorded' && conversion && (
          <>
            <Text variant="titleMedium">
              Captured {conversion.steps.length} step(s)
            </Text>
            {conversion.warnings.length > 0 && (
              <Card style={styles.warningsCard}>
                <Card.Content style={styles.warningsContent}>
                  {conversion.warnings.map((w, i) => (
                    <Text key={i} variant="bodySmall">
                      • {w}
                    </Text>
                  ))}
                </Card.Content>
              </Card>
            )}
            {hasPlaceholders && (
              <HelperText type="info" visible>
                Steps with "***" need real text before the routine can run —
                save, then edit the routine from the list.
              </HelperText>
            )}
            {conversion.steps.map((step, i) => (
              <Card key={i}>
                <Card.Title
                  title={`${i + 1}. ${describeRecordedStep(step)}`}
                  titleVariant="bodyMedium"
                  titleNumberOfLines={3}
                />
              </Card>
            ))}
            <TextInput
              label="Routine name"
              value={name}
              onChangeText={setName}
              maxLength={120}
            />
            <View style={styles.buttonRow}>
              <Button
                mode="outlined"
                onPress={() => setPhase('idle')}
                disabled={busy}
                style={styles.buttonFlex}>
                Discard
              </Button>
              <Button mode="text" onPress={handleEditSteps} disabled={busy}>
                About editing
              </Button>
              <Button
                mode="contained"
                onPress={handleSave}
                loading={busy}
                disabled={busy}
                style={styles.buttonFlex}>
                Save routine
              </Button>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};
