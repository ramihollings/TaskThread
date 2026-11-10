/**
 * Lane A — Task Thread Routines: deterministic automation types.
 *
 * Play-compliance note: routines are STATIC, human-defined scripts. The
 * `RoutineStep` union below is the entire action vocabulary — there is no
 * model-driven planning, no step synthesis, and no replanning anywhere in
 * Lane A. The runner (`routineRunner.ts`) only replays these steps in order.
 */

/** How a routine step targets a UI node. */
export interface NodeSelector {
  /** 'id' = the node's per-snapshot index; 'text' = exact visible text;
   *  'viewId' = the node's resource id (e.g. "com.app:id/search"). */
  by: 'id' | 'text' | 'viewId';
  value: string;
}

/**
 * One deterministic step of a routine. This union is closed: the runner
 * refuses anything outside it, so routines can never express an action
 * the human author didn't explicitly choose.
 */
export type RoutineStep =
  | {kind: 'openApp'; packageName: string}
  | {kind: 'tap'; selector: NodeSelector; fallbackXY?: {x: number; y: number}}
  | {kind: 'type'; selector: NodeSelector; text: string}
  | {
      kind: 'scroll';
      direction: 'forward' | 'backward';
      selector?: NodeSelector;
    }
  | {kind: 'wait'; ms: number}
  | {kind: 'back'}
  | {kind: 'home'};

/** A named, human-authored sequence of steps. */
export interface Routine {
  id: string;
  name: string;
  steps: RoutineStep[];
  /** Epoch ms. */
  createdAt: number;
  /** Epoch ms. */
  updatedAt: number;
}

// ---------------------------------------------------------------------------
// Native bridge payload shapes (see bridge-contract.md; codegen spec in
// src/specs/NativeAutomation.ts).
// ---------------------------------------------------------------------------

export interface ScreenNodeBounds {
  l: number;
  t: number;
  r: number;
  b: number;
}

export interface ScreenNode {
  /** Stable per-snapshot index assigned in traversal order (root = 0). */
  id: number;
  className?: string;
  text?: string | null;
  contentDesc?: string | null;
  viewId?: string | null;
  bounds?: ScreenNodeBounds;
  clickable?: boolean;
  scrollable?: boolean;
  enabled?: boolean;
  /** True for password fields — text is never logged or persisted. */
  password?: boolean;
  focused?: boolean;
}

export interface ScreenState {
  packageName?: string;
  activityName?: string;
  timestamp?: number;
  nodes: ScreenNode[];
}

/** Typed form of the Action JSON accepted by performAction. */
export type ActionInput =
  | {type: 'tap_node'; nodeId: number}
  | {type: 'tap_xy'; x: number; y: number}
  | {type: 'set_text'; nodeId: number; text: string}
  | {type: 'scroll'; nodeId?: number; direction: 'forward' | 'backward'}
  | {type: 'back'}
  | {type: 'home'}
  | {type: 'wait'; ms: number}
  | {type: 'open_app'; packageName: string};

/** Typed form of the ActionResult JSON returned by performAction. */
export type ActionResult = {ok: true} | {ok: false; error: string};

/** One compact UI event captured while recording (see bridge-contract.md). */
export interface RecordedEvent {
  /** ms since startRecording. */
  t: number;
  type: string;
  nodeId?: number;
  label?: string;
  /** Password text is NEVER recorded raw — the native side emits "***". */
  text?: string;
  direction?: 'forward' | 'backward';
  packageName?: string;
  ms?: number;
}

// ---------------------------------------------------------------------------
// Validation — shared by the store, the runner (pre-run gate), and the UI.
// ---------------------------------------------------------------------------

const MAX_WAIT_MS = 60_000;
const MAX_NAME_LENGTH = 120;
/** Placeholder the recorder emits for typed text; must be replaced by the
 *  user before a routine is run (enforced by the runner, not here). */
export const TYPED_TEXT_PLACEHOLDER = '***';

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function validateNodeSelector(
  selector: unknown,
): selector is NodeSelector {
  if (typeof selector !== 'object' || selector === null) {
    return false;
  }
  const s = selector as Record<string, unknown>;
  return (
    (s.by === 'id' || s.by === 'text' || s.by === 'viewId') &&
    isNonEmptyString(s.value)
  );
}

/**
 * Structural validation of one step. Returns null when valid, otherwise a
 * human-readable reason. NOTE: this is structural only — it does NOT reject
 * the "***" typed-text placeholder; the runner refuses to execute such steps
 * until the user replaces the placeholder.
 */
export function validateRoutineStep(step: unknown): string | null {
  if (typeof step !== 'object' || step === null) {
    return 'step must be an object';
  }
  const s = step as Record<string, unknown>;
  switch (s.kind) {
    case 'openApp':
      return isNonEmptyString(s.packageName)
        ? null
        : 'openApp step requires a non-empty packageName';
    case 'tap': {
      if (!validateNodeSelector(s.selector)) {
        return 'tap step requires a valid selector (by: id|text|viewId, non-empty value)';
      }
      if (s.fallbackXY !== undefined) {
        const xy = s.fallbackXY as Record<string, unknown>;
        if (
          typeof xy !== 'object' ||
          xy === null ||
          typeof xy.x !== 'number' ||
          typeof xy.y !== 'number'
        ) {
          return 'tap step fallbackXY must be {x: number, y: number}';
        }
      }
      return null;
    }
    case 'type':
      if (!validateNodeSelector(s.selector)) {
        return 'type step requires a valid selector (by: id|text|viewId, non-empty value)';
      }
      return typeof s.text === 'string' && s.text.length > 0
        ? null
        : 'type step requires non-empty text';
    case 'scroll': {
      if (s.direction !== 'forward' && s.direction !== 'backward') {
        return 'scroll step direction must be "forward" or "backward"';
      }
      if (s.selector !== undefined && !validateNodeSelector(s.selector)) {
        return 'scroll step selector must be valid when present';
      }
      return null;
    }
    case 'wait':
      return Number.isInteger(s.ms) &&
        (s.ms as number) >= 0 &&
        (s.ms as number) <= MAX_WAIT_MS
        ? null
        : `wait step ms must be an integer between 0 and ${MAX_WAIT_MS}`;
    case 'back':
    case 'home':
      return null;
    default:
      return `unknown step kind: ${String(s.kind)}`;
  }
}

/** Structural validation of a whole routine (id/name/steps). */
export function validateRoutine(routine: unknown): string | null {
  if (typeof routine !== 'object' || routine === null) {
    return 'routine must be an object';
  }
  const r = routine as Record<string, unknown>;
  if (!isNonEmptyString(r.id)) {
    return 'routine requires a non-empty id';
  }
  if (!isNonEmptyString(r.name)) {
    return 'routine requires a non-empty name';
  }
  if ((r.name as string).trim().length > MAX_NAME_LENGTH) {
    return `routine name must be at most ${MAX_NAME_LENGTH} characters`;
  }
  if (!Array.isArray(r.steps)) {
    return 'routine steps must be an array';
  }
  for (let i = 0; i < r.steps.length; i++) {
    const err = validateRoutineStep(r.steps[i]);
    if (err) {
      return `step ${i + 1}: ${err}`;
    }
  }
  return null;
}
