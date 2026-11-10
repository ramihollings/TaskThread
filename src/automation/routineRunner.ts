/**
 * Lane A — routineRunner: DETERMINISTIC routine executor.
 *
 * Play-compliance is the whole point of this file, so the rules are stated
 * plainly:
 * - The runner replays the routine's steps SEQUENTIALLY, exactly as the
 *   human author defined them. It never invents, reorders, or skips steps.
 * - There is NO model call, NO planning, and NO replanning: a failed step
 *   aborts the run with a clear error. The only "retry" is polling for an
 *   expected on-screen change within a fixed timeout.
 * - Every step is verified by re-observing the screen (observe → act →
 *   re-observe). Selector mismatches and failed verifications abort.
 * - Password node text is never written to logs or error messages.
 *
 * Verification policy per step kind:
 * - openApp: strict — the foreground package must match within the timeout.
 * - tap: strict — the tapped node must be gone or changed afterwards.
 * - type: strict — the typed text must appear in the target node.
 * - scroll / back / home: lenient — re-observing must succeed, but "nothing
 *   changed" is legitimate (end of list, already at root) and does not abort.
 * - wait: no verification beyond the action reporting ok.
 */
import {
  ActionInput,
  ActionResult,
  NodeSelector,
  Routine,
  RoutineStep,
  ScreenNode,
  ScreenState,
  TYPED_TEXT_PLACEHOLDER,
  validateRoutineStep,
} from './types';

/** Minimal bridge surface the runner needs (structural — AutomationBridge
 *  satisfies it, and tests inject fakes). */
export interface RoutineRunnerBridge {
  isServiceEnabled(): Promise<boolean>;
  getScreenState(): Promise<ScreenState>;
  performAction(action: ActionInput): Promise<ActionResult>;
  openApp(packageName: string): Promise<boolean>;
}

export type RoutineAbortReason =
  | 'service-disabled'
  | 'step-timeout'
  | 'selector-not-found'
  | 'action-failed'
  | 'verification-failed'
  | 'invalid-step'
  | 'aborted';

/** Thrown when a run cannot proceed. `stepIndex` is -1 for pre-run failures. */
export class RoutineRunError extends Error {
  readonly routineId: string;
  readonly stepIndex: number;
  readonly reason: RoutineAbortReason;

  constructor(
    routineId: string,
    stepIndex: number,
    reason: RoutineAbortReason,
    message: string,
  ) {
    super(message);
    this.name = 'RoutineRunError';
    this.routineId = routineId;
    this.stepIndex = stepIndex;
    this.reason = reason;
  }
}

export type StepPhase = 'started' | 'verified';

export interface StepEvent {
  routineId: string;
  stepIndex: number;
  totalSteps: number;
  step: RoutineStep;
  phase: StepPhase;
}

export interface RunRoutineOptions {
  /** Progress callback (UI progress bar / logs). */
  onStep?: (event: StepEvent) => void;
  /** When aborted, the run stops at the next checkpoint and throws. */
  signal?: AbortSignal;
  /** Max wall-clock time for one step (resolve + act + verify). */
  perStepTimeoutMs?: number;
  /** Max time to wait for a verification condition. */
  verifyTimeoutMs?: number;
  /** Poll interval for verification conditions. */
  verifyPollIntervalMs?: number;
}

export interface RoutineRunResult {
  routineId: string;
  routineName: string;
  completedSteps: number;
  totalSteps: number;
}

const DEFAULT_PER_STEP_TIMEOUT_MS = 30_000;
const DEFAULT_VERIFY_TIMEOUT_MS = 5_000;
const DEFAULT_VERIFY_POLL_MS = 250;

function throwIfAborted(
  routineId: string,
  stepIndex: number,
  signal?: AbortSignal,
): void {
  if (signal?.aborted) {
    throw new RoutineRunError(
      routineId,
      stepIndex,
      'aborted',
      'Routine run was cancelled.',
    );
  }
}

function describeSelector(selector: NodeSelector): string {
  return `${selector.by}="${selector.value}"`;
}

/** Deterministic selector resolution: exact match only, first clickable
 *  match wins, otherwise the first match. Returns null when nothing matches. */
export function resolveSelector(
  state: ScreenState,
  selector: NodeSelector,
): ScreenNode | null {
  const matches = state.nodes.filter(node => {
    switch (selector.by) {
      case 'id':
        return node.id === Number(selector.value);
      case 'text':
        return node.text === selector.value;
      case 'viewId':
        return node.viewId === selector.value;
      default:
        return false;
    }
  });
  if (matches.length === 0) {
    return null;
  }
  return matches.find(n => n.clickable !== false) ?? matches[0];
}

/** Compact signature used to detect that the screen changed. Text of
 *  password nodes is deliberately excluded. */
function nodeSignature(node: ScreenNode): string {
  const text = node.password ? '<password>' : (node.text ?? '');
  return `${node.id}|${node.className ?? ''}|${text}|${node.contentDesc ?? ''}|${node.viewId ?? ''}`;
}

function screenSignature(state: ScreenState): string {
  return `${state.packageName ?? ''}|${state.activityName ?? ''}|${state.nodes.map(nodeSignature).join(';')}`;
}

function findNodeById(state: ScreenState, id: number): ScreenNode | null {
  return state.nodes.find(n => n.id === id) ?? null;
}

interface VerifyContext {
  bridge: RoutineRunnerBridge;
  timeoutMs: number;
  pollIntervalMs: number;
  signal?: AbortSignal;
  stepIndex: number;
  routineId: string;
}

/** Polls `check` until it returns true or the timeout elapses. */
async function pollVerify(
  ctx: VerifyContext,
  check: () => Promise<boolean>,
): Promise<boolean> {
  const deadline = Date.now() + ctx.timeoutMs;
  for (;;) {
    throwIfAborted(ctx.routineId, ctx.stepIndex, ctx.signal);
    if (await check()) {
      return true;
    }
    if (Date.now() >= deadline) {
      return false;
    }
    await new Promise(resolve => setTimeout(resolve, ctx.pollIntervalMs));
  }
}

function stepError(
  routineId: string,
  stepIndex: number,
  reason: RoutineAbortReason,
  message: string,
): RoutineRunError {
  return new RoutineRunError(routineId, stepIndex, reason, message);
}

function assertActionOk(
  routineId: string,
  stepIndex: number,
  result: ActionResult,
  what: string,
): void {
  if (!result.ok) {
    throw stepError(
      routineId,
      stepIndex,
      'action-failed',
      `${what} failed: ${result.error}`,
    );
  }
}

/**
 * Executes one step: observe → resolve → act → re-observe → verify.
 * Throws RoutineRunError on any mismatch. Never logs node text of password
 * fields; typed text is never echoed into error messages.
 */
async function executeStep(
  routine: Routine,
  stepIndex: number,
  step: RoutineStep,
  bridge: RoutineRunnerBridge,
  ctx: VerifyContext,
): Promise<void> {
  const {routineId} = ctx;
  const fail = (reason: RoutineAbortReason, message: string): never => {
    throw stepError(routineId, stepIndex, reason, message);
  };

  switch (step.kind) {
    case 'openApp': {
      const opened = await bridge.openApp(step.packageName);
      if (!opened) {
        fail(
          'action-failed',
          `Could not open app "${step.packageName}" (package not found).`,
        );
      }
      const ok = await pollVerify(ctx, async () => {
        const state = await bridge.getScreenState();
        return state.packageName === step.packageName;
      });
      if (!ok) {
        fail(
          'verification-failed',
          `App "${step.packageName}" did not come to the foreground in time.`,
        );
      }
      return;
    }

    case 'tap': {
      const before = await bridge.getScreenState();
      const node = resolveSelector(before, step.selector);
      let result: ActionResult;
      if (node) {
        const beforeSig = nodeSignature(node);
        result = await bridge.performAction({
          type: 'tap_node',
          nodeId: node.id,
        });
        assertActionOk(routineId, stepIndex, result, 'tap');
        const ok = await pollVerify(ctx, async () => {
          const after = await bridge.getScreenState();
          const still = findNodeById(after, node.id);
          return !still || nodeSignature(still) !== beforeSig;
        });
        if (!ok) {
          fail(
            'verification-failed',
            `Tap on ${describeSelector(step.selector)} had no visible effect.`,
          );
        }
      } else if (step.fallbackXY) {
        result = await bridge.performAction({
          type: 'tap_xy',
          x: step.fallbackXY.x,
          y: step.fallbackXY.y,
        });
        assertActionOk(
          routineId,
          stepIndex,
          result,
          'tap (fallback coordinates)',
        );
        // No selector to verify against — require the screen to change.
        const beforeSig = screenSignature(before);
        const ok = await pollVerify(ctx, async () => {
          const after = await bridge.getScreenState();
          return screenSignature(after) !== beforeSig;
        });
        if (!ok) {
          fail(
            'verification-failed',
            'Tap at fallback coordinates had no visible effect.',
          );
        }
      } else {
        fail(
          'selector-not-found',
          `No on-screen element matches ${describeSelector(step.selector)}.`,
        );
      }
      return;
    }

    case 'type': {
      // The recorder emits "***" as a placeholder; it must be replaced by
      // the user before running — refusing is a deterministic safety gate,
      // not a judgment call.
      if (step.text === TYPED_TEXT_PLACEHOLDER) {
        fail(
          'invalid-step',
          `Step ${stepIndex + 1} still contains the "***" placeholder text. Edit the routine and enter the text to type first.`,
        );
      }
      const state = await bridge.getScreenState();
      const node = resolveSelector(state, step.selector);
      if (!node) {
        fail(
          'selector-not-found',
          `No on-screen element matches ${describeSelector(step.selector)}.`,
        );
      }
      const result = await bridge.performAction({
        type: 'set_text',
        nodeId: (node as ScreenNode).id,
        text: step.text,
      });
      assertActionOk(routineId, stepIndex, result, 'type');
      const ok = await pollVerify(ctx, async () => {
        const after = await bridge.getScreenState();
        const target = findNodeById(after, (node as ScreenNode).id);
        // Password fields mask their text; for them, "changed" is the
        // observable signal. Never compare or log the secret itself.
        if (!target) {
          return false;
        }
        if (target.password) {
          return nodeSignature(target) !== nodeSignature(node as ScreenNode);
        }
        return target.text === step.text;
      });
      if (!ok) {
        fail(
          'verification-failed',
          `The expected text did not appear in the target field (${describeSelector(step.selector)}).`,
        );
      }
      return;
    }

    case 'scroll': {
      const state = await bridge.getScreenState();
      let nodeId: number | undefined;
      if (step.selector) {
        const node = resolveSelector(state, step.selector);
        if (!node) {
          fail(
            'selector-not-found',
            `No on-screen element matches ${describeSelector(step.selector)}.`,
          );
        }
        nodeId = (node as ScreenNode).id;
      }
      const result = await bridge.performAction({
        type: 'scroll',
        ...(nodeId !== undefined ? {nodeId} : {}),
        direction: step.direction,
      });
      assertActionOk(routineId, stepIndex, result, 'scroll');
      // Lenient: scrolling past the end of a list legitimately changes
      // nothing, so a no-change outcome is not a failure — but re-observing
      // must still succeed (proves the pipeline is alive).
      await pollVerify(ctx, async () => {
        const after = await bridge.getScreenState();
        return screenSignature(after) !== screenSignature(state);
      });
      return;
    }

    case 'wait': {
      const result = await bridge.performAction({type: 'wait', ms: step.ms});
      assertActionOk(routineId, stepIndex, result, 'wait');
      return;
    }

    case 'back':
    case 'home': {
      const before = await bridge.getScreenState();
      const result = await bridge.performAction({type: step.kind});
      assertActionOk(routineId, stepIndex, result, step.kind);
      // Lenient like scroll: pressing back at the root may change nothing.
      await pollVerify(ctx, async () => {
        const after = await bridge.getScreenState();
        return screenSignature(after) !== screenSignature(before);
      });
      return;
    }
  }
}

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  onTimeout: () => Error,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(onTimeout()), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  });
}

/**
 * Runs a routine deterministically: each step in order, verified by
 * re-observation, aborting on the first mismatch. Resolves with a summary
 * when every step completes.
 */
export async function runRoutine(
  routine: Routine,
  bridge: RoutineRunnerBridge,
  options: RunRoutineOptions = {},
): Promise<RoutineRunResult> {
  const {
    onStep,
    signal,
    perStepTimeoutMs = DEFAULT_PER_STEP_TIMEOUT_MS,
    verifyTimeoutMs = DEFAULT_VERIFY_TIMEOUT_MS,
    verifyPollIntervalMs = DEFAULT_VERIFY_POLL_MS,
  } = options;

  throwIfAborted(routine.id, -1, signal);

  let enabled = false;
  try {
    enabled = await bridge.isServiceEnabled();
  } catch {
    enabled = false;
  }
  if (!enabled) {
    throw new RoutineRunError(
      routine.id,
      -1,
      'service-disabled',
      'The automation accessibility service is not enabled.',
    );
  }

  if (routine.steps.length === 0) {
    throw new RoutineRunError(
      routine.id,
      -1,
      'invalid-step',
      `Routine "${routine.name}" has no steps.`,
    );
  }

  const totalSteps = routine.steps.length;
  for (let stepIndex = 0; stepIndex < totalSteps; stepIndex++) {
    throwIfAborted(routine.id, stepIndex, signal);
    const step = routine.steps[stepIndex];
    const staticError = validateRoutineStep(step);
    if (staticError) {
      throw new RoutineRunError(
        routine.id,
        stepIndex,
        'invalid-step',
        `Step ${stepIndex + 1} is invalid: ${staticError}`,
      );
    }
    onStep?.({
      routineId: routine.id,
      stepIndex,
      totalSteps,
      step,
      phase: 'started',
    });
    const ctx: VerifyContext = {
      bridge,
      timeoutMs: verifyTimeoutMs,
      pollIntervalMs: verifyPollIntervalMs,
      signal,
      stepIndex,
      routineId: routine.id,
    };
    await withTimeout(
      executeStep(routine, stepIndex, step, bridge, ctx),
      perStepTimeoutMs,
      () =>
        new RoutineRunError(
          routine.id,
          stepIndex,
          'step-timeout',
          `Step ${stepIndex + 1} did not complete within ${perStepTimeoutMs}ms.`,
        ),
    );
    throwIfAborted(routine.id, stepIndex, signal);
    onStep?.({
      routineId: routine.id,
      stepIndex,
      totalSteps,
      step,
      phase: 'verified',
    });
  }

  return {
    routineId: routine.id,
    routineName: routine.name,
    completedSteps: totalSteps,
    totalSteps,
  };
}
