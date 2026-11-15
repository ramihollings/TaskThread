/**
 * RoutineEditScreen — create or edit a routine's steps manually.
 *
 * Scope is deliberately narrow: add / remove / reorder steps, all validated
 * structurally before save. There is no free-form "goal" input anywhere —
 * every step is an explicit, human-authored action (Lane A Play compliance).
 *
 * Params (set by the coordinator's navigator): {routineId?: string}.
 * Omitted routineId = create mode.
 */
import React, {useCallback, useEffect, useState} from 'react';
import {View, Alert} from 'react-native';
import {
  Text,
  Button,
  TextInput,
  SegmentedButtons,
  IconButton,
  HelperText,
} from 'react-native-paper';
import {useNavigation, useRoute} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';

import {useTheme} from '../../hooks';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {routineStore} from '../../automation/routineStore';
import {
  NodeSelector,
  RoutineStep,
  TYPED_TEXT_PLACEHOLDER,
  validateRoutineStep,
} from '../../automation/types';
import {createRoutineEditStyles} from './styles';

type StepKind = RoutineStep['kind'];

const KIND_LABELS: Record<StepKind, string> = {
  openApp: 'Open app',
  tap: 'Tap',
  type: 'Type',
  scroll: 'Scroll',
  wait: 'Wait',
  back: 'Back',
  home: 'Home',
};

const KIND_ORDER: StepKind[] = [
  'openApp',
  'tap',
  'type',
  'scroll',
  'wait',
  'back',
  'home',
];

function describeStep(step: RoutineStep): string {
  switch (step.kind) {
    case 'openApp':
      return `Open app ${step.packageName}`;
    case 'tap':
      return `Tap ${step.selector.by}="${step.selector.value}"${
        step.fallbackXY
          ? ` (fallback ${step.fallbackXY.x},${step.fallbackXY.y})`
          : ''
      }`;
    case 'type':
      return `Type into ${step.selector.by}="${step.selector.value}"${
        step.text === TYPED_TEXT_PLACEHOLDER
          ? ' — replace "***" before running'
          : ''
      }`;
    case 'scroll':
      return `Scroll ${step.direction}${
        step.selector ? ` on ${step.selector.by}="${step.selector.value}"` : ''
      }`;
    case 'wait':
      return `Wait ${step.ms}ms`;
    case 'back':
      return 'Press back';
    case 'home':
      return 'Go home';
  }
}

interface DraftState {
  kind: StepKind;
  packageName: string;
  selectorBy: NodeSelector['by'];
  selectorValue: string;
  useFallbackXY: boolean;
  fallbackX: string;
  fallbackY: string;
  text: string;
  direction: 'forward' | 'backward';
  scrollUseSelector: boolean;
  waitMs: string;
}

const EMPTY_DRAFT: DraftState = {
  kind: 'tap',
  packageName: '',
  selectorBy: 'text',
  selectorValue: '',
  useFallbackXY: false,
  fallbackX: '',
  fallbackY: '',
  text: '',
  direction: 'forward',
  scrollUseSelector: false,
  waitMs: '1000',
};

function buildStep(draft: DraftState): RoutineStep | null {
  switch (draft.kind) {
    case 'openApp':
      return {kind: 'openApp', packageName: draft.packageName.trim()};
    case 'tap': {
      const step: RoutineStep = {
        kind: 'tap',
        selector: {by: draft.selectorBy, value: draft.selectorValue.trim()},
      };
      if (draft.useFallbackXY) {
        const x = Number(draft.fallbackX);
        const y = Number(draft.fallbackY);
        if (Number.isFinite(x) && Number.isFinite(y)) {
          (
            step as {
              kind: 'tap';
              selector: NodeSelector;
              fallbackXY?: {x: number; y: number};
            }
          ).fallbackXY = {x, y};
        }
      }
      return step;
    }
    case 'type':
      return {
        kind: 'type',
        selector: {by: draft.selectorBy, value: draft.selectorValue.trim()},
        text: draft.text,
      };
    case 'scroll': {
      const step: RoutineStep = {kind: 'scroll', direction: draft.direction};
      if (draft.scrollUseSelector && draft.selectorValue.trim()) {
        (
          step as {
            kind: 'scroll';
            direction: 'forward' | 'backward';
            selector?: NodeSelector;
          }
        ).selector = {
          by: draft.selectorBy,
          value: draft.selectorValue.trim(),
        };
      }
      return step;
    }
    case 'wait':
      return {kind: 'wait', ms: Number(draft.waitMs)};
    case 'back':
      return {kind: 'back'};
    case 'home':
      return {kind: 'home'};
    default:
      return null;
  }
}

interface StepRowActionsProps {
  index: number;
  isFirst: boolean;
  isLast: boolean;
  onMove: (index: number, delta: -1 | 1) => void;
  onRemove: (index: number) => void;
}

/** Module-level so it is not redefined on every render. */
const StepRowActions: React.FC<StepRowActionsProps> = ({
  index,
  isFirst,
  isLast,
  onMove,
  onRemove,
}) => {
  const theme = useTheme();
  const styles = createRoutineEditStyles(theme);
  return (
    <View style={styles.stepActions}>
      <IconButton
        icon="arrow-up"
        accessibilityLabel={`Move step ${index + 1} up`}
        disabled={isFirst}
        onPress={() => onMove(index, -1)}
      />
      <IconButton
        icon="arrow-down"
        accessibilityLabel={`Move step ${index + 1} down`}
        disabled={isLast}
        onPress={() => onMove(index, 1)}
      />
      <IconButton
        icon="delete"
        accessibilityLabel={`Remove step ${index + 1}`}
        onPress={() => onRemove(index)}
      />
    </View>
  );
};

export const RoutineEditScreen: React.FC = () => {
  const theme = useTheme();
  const styles = createRoutineEditStyles(theme);
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const routineId: string | undefined = route.params?.routineId;

  const [name, setName] = useState('');
  const [steps, setSteps] = useState<RoutineStep[]>([]);
  const [draft, setDraft] = useState<DraftState>(EMPTY_DRAFT);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(!routineId);

  useEffect(() => {
    if (!routineId) {
      return;
    }
    let cancelled = false;
    routineStore
      .getRoutine(routineId)
      .then(routine => {
        if (cancelled || !routine) {
          return;
        }
        setName(routine.name);
        setSteps(routine.steps);
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) {
          setLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [routineId]);

  const set = useCallback(
    <K extends keyof DraftState>(key: K, value: DraftState[K]) => {
      setDraft(prev => ({...prev, [key]: value}));
      setDraftError(null);
    },
    [],
  );

  const handleAddStep = useCallback(() => {
    const step = buildStep(draft);
    if (!step) {
      setDraftError('Could not build this step.');
      return;
    }
    const err = validateRoutineStep(step);
    if (err) {
      setDraftError(err);
      return;
    }
    setSteps(prev => [...prev, step]);
    setDraft(prev => ({...EMPTY_DRAFT, kind: prev.kind}));
  }, [draft]);

  const handleRemoveStep = useCallback((index: number) => {
    setSteps(prev => prev.filter((_, i) => i !== index));
  }, []);

  const handleMoveStep = useCallback((index: number, delta: -1 | 1) => {
    setSteps(prev => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) {
        return prev;
      }
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }, []);

  const handleSave = useCallback(async () => {
    if (!name.trim()) {
      Alert.alert('Name required', 'Give your routine a name first.');
      return;
    }
    if (steps.length === 0) {
      Alert.alert('No steps', 'Add at least one step before saving.');
      return;
    }
    setSaving(true);
    try {
      await routineStore.saveRoutine({
        ...(routineId ? {id: routineId} : {}),
        name: name.trim(),
        steps,
      });
      navigation.goBack();
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }, [name, steps, routineId, navigation]);

  const renderDraftFields = () => {
    switch (draft.kind) {
      case 'openApp':
        return (
          <TextInput
            label="Package name (e.g. com.example.app)"
            value={draft.packageName}
            onChangeText={v => set('packageName', v)}
            autoCapitalize="none"
            style={styles.field}
          />
        );
      case 'tap':
      case 'type':
        return (
          <View>
            <SegmentedButtons
              value={draft.selectorBy}
              onValueChange={v => set('selectorBy', v as NodeSelector['by'])}
              buttons={[
                {value: 'text', label: 'Text'},
                {value: 'viewId', label: 'View ID'},
                {value: 'id', label: 'Node ID'},
              ]}
              style={styles.field}
            />
            <TextInput
              label={
                draft.selectorBy === 'text'
                  ? 'Exact button/field text'
                  : draft.selectorBy === 'viewId'
                    ? 'View resource ID'
                    : 'Node ID'
              }
              value={draft.selectorValue}
              onChangeText={v => set('selectorValue', v)}
              autoCapitalize="none"
              style={styles.field}
            />
            {draft.kind === 'type' ? (
              <TextInput
                label="Text to type"
                value={draft.text}
                onChangeText={v => set('text', v)}
                autoCapitalize="none"
                style={styles.field}
              />
            ) : (
              <View style={styles.fallbackRow}>
                <Text variant="bodySmall" style={styles.fallbackLabel}>
                  Fallback coordinates (used only if the selector matches
                  nothing)
                </Text>
                <TextInput
                  label="X"
                  value={draft.fallbackX}
                  onChangeText={v => {
                    set('fallbackX', v);
                    set('useFallbackXY', true);
                  }}
                  keyboardType="numeric"
                  style={styles.fallbackInput}
                  dense
                />
                <TextInput
                  label="Y"
                  value={draft.fallbackY}
                  onChangeText={v => {
                    set('fallbackY', v);
                    set('useFallbackXY', true);
                  }}
                  keyboardType="numeric"
                  style={styles.fallbackInput}
                  dense
                />
              </View>
            )}
          </View>
        );
      case 'scroll':
        return (
          <View>
            <SegmentedButtons
              value={draft.direction}
              onValueChange={v => set('direction', v as 'forward' | 'backward')}
              buttons={[
                {value: 'forward', label: 'Forward'},
                {value: 'backward', label: 'Backward'},
              ]}
              style={styles.field}
            />
            <TextInput
              label="Optional: scrollable element text (leave empty for whole screen)"
              value={draft.selectorValue}
              onChangeText={v => {
                set('selectorValue', v);
                set('scrollUseSelector', v.trim().length > 0);
              }}
              autoCapitalize="none"
              style={styles.field}
            />
          </View>
        );
      case 'wait':
        return (
          <TextInput
            label="Milliseconds"
            value={draft.waitMs}
            onChangeText={v => set('waitMs', v)}
            keyboardType="numeric"
            style={styles.field}
          />
        );
      default:
        return null;
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ThreadPage
        title={routineId ? 'Edit routine' : 'New routine'}
        eyebrow="Workspace / Routines"
        description="Every action is yours. Name the task, order its steps, then save your sequence.">
        <ThreadSection title="The task">
          <TextInput
            label="Routine name"
            value={name}
            onChangeText={setName}
            maxLength={120}
          />
        </ThreadSection>
        <ThreadSection
          title={`Sequence · ${steps.length} steps`}
          description="Use the arrows to reorder actions. Remove any step you don't want replayed.">
          {steps.length === 0 ? (
            <Text>No steps yet. Add your first action below.</Text>
          ) : null}
          {steps.map((step, index) => (
            <View key={index} style={styles.stepCard}>
              <View style={styles.stepRow}>
                <Text
                  variant="bodyMedium"
                  style={styles.stepTitle}
                  numberOfLines={3}>
                  {`${index + 1}. ${describeStep(step)}`}
                </Text>
                <StepRowActions
                  index={index}
                  isFirst={index === 0}
                  isLast={index === steps.length - 1}
                  onMove={handleMoveStep}
                  onRemove={handleRemoveStep}
                />
              </View>
            </View>
          ))}
        </ThreadSection>
        <ThreadSection
          title="Add a step"
          description="Choose an action and define its target.">
          <View style={styles.kindPicker}>
            {KIND_ORDER.map(kind => (
              <Button
                key={kind}
                mode={draft.kind === kind ? 'contained' : 'outlined'}
                onPress={() => set('kind', kind)}
                compact>
                {KIND_LABELS[kind]}
              </Button>
            ))}
          </View>
          {renderDraftFields()}
          {draftError ? (
            <HelperText type="error" visible>
              {draftError}
            </HelperText>
          ) : null}
          <Button mode="outlined" onPress={handleAddStep} icon="plus">
            Add step
          </Button>
        </ThreadSection>
        <Button
          mode="contained"
          onPress={handleSave}
          loading={saving}
          disabled={saving || !loaded}
          style={styles.saveButton}>
          Save routine
        </Button>
      </ThreadPage>
    </SafeAreaView>
  );
};
