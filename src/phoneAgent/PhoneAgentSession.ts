import type {
  ApiCompletionParams,
  CompletionEngine,
  CompletionResult,
} from '../utils/completionTypes';
import {
  PhoneAgentBridge,
  type BridgeAction,
  type PhoneAgentBridgeLike,
  type ScreenNode,
  type ScreenState,
} from './bridge';
import {resolvePhoneAgentEngine} from './engine';

export {actionLabel} from './labels';

/**
 * Lane B — autonomous phone agent session (Artemis-Flash-style
 * observe→act loop).
 *
 * SIDELOAD-ONLY: the constructor throws when `__PHONE_AGENT__` is false,
 * and nothing in the prod entry's import graph may import this module.
 * Google Play prohibits accessibility-based apps that autonomously
 * initiate, plan, and execute actions, so this code must never ship in
 * the prod Play build.
 */

// CI bundle-grep marker: a literal runtime string (Hermes can DCE
// pure-comment literals). If `PhoneAgentSession` appears in a prod Play
// APK's index.android.bundle, the __PHONE_AGENT__ gate has been violated.
export const PHONE_AGENT_SESSION_MARKER = 'phoneAgent/PhoneAgentSession';

/** Default cap on observe→act iterations per run. */
export const DEFAULT_STEP_BUDGET = 25;
/** Max nodes rendered into a single observation prompt. */
const MAX_COMPACT_NODES = 200;
/** How many of the most recent observations stay raw in the prompt. */
const RAW_OBSERVATION_WINDOW = 3;
/** Consecutive safety denials before the run aborts. */
const MAX_CONSECUTIVE_DENIALS = 2;
/** Default wait for a user answer to ask_approval / ask_choice. */
export const DEFAULT_QUESTION_TIMEOUT_MS = 120000;

/**
 * Hard deny-list of sensitive packages. The agent may neither open these
 * apps nor interact with them while they are in the foreground. Banking
 * and payment apps routinely block accessibility or silently no-op, so
 * refusing up front is both safer and more honest than failing opaquely.
 */
const SENSITIVE_PACKAGES = new Set([
  'com.chase.sig.android',
  'com.bankofamerica.android',
  'com.wellsfargo.mobile',
  'com.citi.citimobile',
  'com.paypal.android.p2pmobile',
]);

export type PhoneAgentActionType =
  | 'tap_index'
  | 'tap_xy'
  | 'type'
  | 'scroll'
  | 'back'
  | 'home'
  | 'open_app'
  | 'ask_approval'
  | 'ask_choice'
  | 'done';

export interface PhoneAgentAction {
  action: PhoneAgentActionType;
  nodeId?: number;
  x?: number;
  y?: number;
  text?: string;
  direction?: 'forward' | 'backward';
  packageName?: string;
  /** Question text for ask_approval / ask_choice. */
  question?: string;
  /** Options for ask_choice (2–6 non-empty strings). */
  options?: string[];
  thought?: string;
}

export type PhoneAgentQuestionKind = 'approval' | 'choice';

/**
 * Answer supplied by the UI via `session.answerQuestion(...)`:
 * `{approved}` for an approval question, `{choiceIndex}` or `{choice}`
 * (the option text) for a choice question.
 */
export type PhoneAgentQuestionAnswer =
  | {approved: boolean}
  | {choiceIndex: number}
  | {choice: string};

/** Public snapshot of the question the session is currently paused on. */
export interface PhoneAgentPendingQuestion {
  step: number;
  kind: PhoneAgentQuestionKind;
  question: string;
  options?: string[];
}

export interface PhoneAgentRunOptions {
  /** Natural-language goal, e.g. "Open Settings and turn on Wi-Fi". */
  goal: string;
  /** Completion engine for the thinking step. Defaults to the same
   *  resolution the chat agent uses (local llama.rn, or BYOK
   *  OpenAI-compatible cloud when a remote model is active). */
  engine?: CompletionEngine;
  /** Bridge to the AutomationModule. Injected in tests. */
  bridge?: PhoneAgentBridgeLike;
  /** Max observe→act iterations. Default 25. */
  maxSteps?: number;
  /** Must be true to allow set_text into a node flagged password:true. */
  confirmedSensitive?: boolean;
  /** How long ask_approval / ask_choice waits for the user's answer
   *  before the question is treated as declined. Default 120000 (2 min).
   *  Injectable so tests can use a tiny value instead of fake timers. */
  questionTimeoutMs?: number;
  /** External abort signal; session.cancel() aborts independently. */
  signal?: AbortSignal;
}

export type PhoneAgentEvent =
  | {type: 'run_started'; goal: string}
  | {type: 'step_started'; step: number}
  | {
      type: 'observation';
      step: number;
      packageName: string;
      nodeCount: number;
    }
  | {type: 'thinking'; step: number; text: string}
  | {
      type: 'action';
      step: number;
      action: PhoneAgentAction;
      /** Screen the action was proposed on (lets the UI render
       *  plain-language labels via actionLabel). */
      state?: ScreenState;
    }
  | {
      type: 'question_requested';
      step: number;
      kind: PhoneAgentQuestionKind;
      question: string;
      options?: string[];
    }
  | {
      type: 'question_answered';
      step: number;
      /** Human summary of the answer, e.g. `User approved: …`. */
      answer: string;
      timedOut?: boolean;
      cancelled?: boolean;
    }
  | {
      type: 'action_denied';
      step: number;
      action: PhoneAgentAction;
      reason: string;
    }
  | {type: 'action_result'; step: number; ok: boolean; error?: string}
  | {
      type: 'run_finished';
      outcome: PhoneAgentResult['outcome'];
      summary: string;
      stepsTaken: number;
    };

export interface PhoneAgentResult {
  outcome: 'done' | 'budget_exhausted' | 'cancelled' | 'denied' | 'error';
  summary: string;
  stepsTaken: number;
}

interface TranscriptStep {
  step: number;
  packageName: string;
  compactObservation: string;
  actionJson: string;
  resultLine: string;
}

/** How a paused question wait ended. */
interface QuestionOutcome {
  /** Line recorded in history and shown to the model as the step result. */
  resultLine: string;
  /** For action_result: approved / a choice was made. */
  ok: boolean;
  timedOut: boolean;
  cancelled: boolean;
}

type EngineMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

const SYSTEM_PROMPT = `You are an on-device Android automation agent. You see one screen at a time as a compact node list and choose exactly ONE action per turn.

Reply with exactly one JSON object and no other text. Schema:
{"action":"tap_index","nodeId":12,"thought":"short reason"}
{"action":"tap_xy","x":540,"y":960,"thought":"..."}
{"action":"type","nodeId":5,"text":"hello","thought":"..."}
{"action":"scroll","nodeId":3,"direction":"forward","thought":"..."}
{"action":"back","thought":"..."}
{"action":"home","thought":"..."}
{"action":"open_app","packageName":"com.example.app","thought":"..."}
{"action":"ask_approval","question":"Delete this photo?","thought":"..."}
{"action":"ask_choice","question":"Which account should I use?","options":["Personal","Work"],"thought":"..."}
{"action":"done","thought":"..."}  // goal achieved, or impossible — explain in thought

Rules:
- Node ids are only valid for the CURRENT observation; never reuse ids from earlier steps.
- Prefer tap_index on a labeled node over tap_xy coordinates.
- "type" replaces the field's text; only use it on an input node.
- After each action you get a new observation; wait for it instead of chaining assumptions.
- Banking, finance, and payment apps are off-limits; the bridge will refuse those actions.
- Use "ask_approval" BEFORE any irreversible or hard-to-undo step (deleting, sending, posting, purchasing, changing important settings) and whenever you are unsure whether to proceed. The run pauses until the user answers; the answer comes back as the step result. If the user declines, adapt your plan — do not repeat the same question.
- Use "ask_choice" when two or more on-screen paths are genuinely ambiguous and picking wrong would waste steps or change the outcome. Offer 2–6 short options. The chosen option comes back as the step result.
- Asking a question counts as a step and pauses the run, so ask sparingly — only when a wrong guess is costly.
- If the goal is achieved or clearly impossible, return {"action":"done"}.`;

function shortClassName(className: string): string {
  return className
    .replace(/^android\.widget\./, '')
    .replace(/^android\.view\./, '');
}

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

/** Render a ScreenState's nodes as compact `[id] Class "label" (flags)` lines. */
export function compactNodes(nodes: ScreenNode[]): string {
  const lines: string[] = [];
  let shown = 0;
  let truncated = false;
  for (const n of nodes) {
    const label = (n.text ?? '').trim() || (n.contentDesc ?? '').trim() || '';
    const interactive = n.clickable || n.scrollable || n.checkable || n.focused;
    if (!interactive && !label) {
      continue;
    }
    if (shown >= MAX_COMPACT_NODES) {
      truncated = true;
      break;
    }
    const parts = [`[${n.id}]`, shortClassName(n.className)];
    if (label) {
      parts.push(`"${truncate(label, 60)}"`);
    }
    const flags: string[] = [];
    if (n.clickable) {
      flags.push('clickable');
    }
    if (n.scrollable) {
      flags.push('scrollable');
    }
    if (n.password) {
      flags.push('password');
    }
    if (!n.enabled) {
      flags.push('disabled');
    }
    if (flags.length > 0) {
      parts.push(`(${flags.join(',')})`);
    }
    lines.push(parts.join(' '));
    shown += 1;
  }
  if (truncated) {
    lines.push(`… node list truncated at ${MAX_COMPACT_NODES} entries`);
  }
  return lines.length > 0
    ? lines.join('\n')
    : '(no interactive nodes on screen)';
}

const ACTION_TYPES: PhoneAgentActionType[] = [
  'tap_index',
  'tap_xy',
  'type',
  'scroll',
  'back',
  'home',
  'open_app',
  'ask_approval',
  'ask_choice',
  'done',
];

interface ParsedAction {
  ok: true;
  action: PhoneAgentAction;
}
interface ParseFailure {
  ok: false;
  error: string;
}

/** Extract one PhoneAgentAction from the model's raw text output. */
export function parseActionJson(text: string): ParsedAction | ParseFailure {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = (fenced ? fenced[1] : text).trim();
  const jsonMatch = candidate.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return {ok: false, error: 'no JSON object found in model output'};
  }
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
  } catch {
    return {ok: false, error: 'model output is not valid JSON'};
  }
  if (!ACTION_TYPES.includes(raw.action as PhoneAgentActionType)) {
    return {
      ok: false,
      error: `unknown action "${String(raw.action)}"; expected one of ${ACTION_TYPES.join(', ')}`,
    };
  }
  const action = raw as unknown as PhoneAgentAction;
  switch (action.action) {
    case 'tap_index':
    case 'type':
      if (typeof action.nodeId !== 'number') {
        return {
          ok: false,
          error: `"${action.action}" requires a numeric nodeId`,
        };
      }
      if (action.action === 'type' && typeof action.text !== 'string') {
        return {ok: false, error: '"type" requires a text string'};
      }
      break;
    case 'tap_xy':
      if (typeof action.x !== 'number' || typeof action.y !== 'number') {
        return {ok: false, error: '"tap_xy" requires numeric x and y'};
      }
      break;
    case 'scroll':
      if (
        action.direction !== undefined &&
        action.direction !== 'forward' &&
        action.direction !== 'backward'
      ) {
        return {
          ok: false,
          error: '"scroll" direction must be "forward" or "backward"',
        };
      }
      break;
    case 'open_app':
      if (typeof action.packageName !== 'string' || !action.packageName) {
        return {ok: false, error: '"open_app" requires a packageName'};
      }
      break;
    case 'ask_approval':
      if (
        typeof action.question !== 'string' ||
        !action.question.trim()
      ) {
        return {
          ok: false,
          error: '"ask_approval" requires a non-empty question string',
        };
      }
      action.question = action.question.trim();
      break;
    case 'ask_choice': {
      if (
        typeof action.question !== 'string' ||
        !action.question.trim()
      ) {
        return {
          ok: false,
          error: '"ask_choice" requires a non-empty question string',
        };
      }
      if (
        !Array.isArray(action.options) ||
        action.options.length < 2 ||
        action.options.length > 6 ||
        action.options.some(
          o => typeof o !== 'string' || !o.trim(),
        )
      ) {
        return {
          ok: false,
          error: '"ask_choice" requires options: 2–6 non-empty strings',
        };
      }
      action.question = action.question.trim();
      action.options = action.options.map(o => o.trim());
      break;
    }
    default:
      break;
  }
  return {ok: true, action};
}

interface SafetyVerdict {
  allowed: boolean;
  reason?: string;
}

/**
 * Safety gate applied to every model-proposed action BEFORE it touches
 * the bridge. Deny-listed packages can never be opened or interacted
 * with; password fields need the explicit `confirmedSensitive` run
 * option.
 */
export function checkActionSafety(
  action: PhoneAgentAction,
  state: ScreenState,
  confirmedSensitive: boolean,
): SafetyVerdict {
  if (action.action === 'open_app') {
    if (action.packageName && SENSITIVE_PACKAGES.has(action.packageName)) {
      return {
        allowed: false,
        reason: `Refusing to open sensitive package ${action.packageName} (banking/finance deny-list).`,
      };
    }
    return {allowed: true};
  }
  if (
    action.action === 'done' ||
    action.action === 'back' ||
    action.action === 'home' ||
    // Question actions never touch the bridge — asking the user is always
    // safe, even while a sensitive package is in the foreground.
    action.action === 'ask_approval' ||
    action.action === 'ask_choice'
  ) {
    return {allowed: true};
  }
  if (SENSITIVE_PACKAGES.has(state.packageName)) {
    return {
      allowed: false,
      reason: `Refusing to act inside sensitive package ${state.packageName} (banking/finance deny-list).`,
    };
  }
  if (action.action === 'type' && typeof action.nodeId === 'number') {
    const node = state.nodes.find(n => n.id === action.nodeId);
    if (node?.password && !confirmedSensitive) {
      return {
        allowed: false,
        reason:
          'Refusing to type into a password field without explicit confirmation (run option confirmedSensitive).',
      };
    }
  }
  return {allowed: true};
}

export function isSensitivePackage(packageName: string): boolean {
  return SENSITIVE_PACKAGES.has(packageName);
}

export class PhoneAgentSession {
  private readonly options: Required<
    Omit<PhoneAgentRunOptions, 'engine' | 'bridge' | 'signal'>
  > & {
    engine?: CompletionEngine;
    bridge?: PhoneAgentBridgeLike;
    signal?: AbortSignal;
  };
  private readonly abortController = new AbortController();
  private history: TranscriptStep[] = [];
  /**
   * The single in-flight question, if the loop is paused on an
   * ask_approval / ask_choice action. Only one question can be pending
   * at a time — the loop is strictly sequential. `answer` resolves the
   * wait with the user's answer; timeout and cancel settle it too.
   */
  private pendingQuestion: (PhoneAgentPendingQuestion & {
    answer: (answer: PhoneAgentQuestionAnswer) => void;
  }) | null = null;

  constructor(options: PhoneAgentRunOptions) {
    if (!__PHONE_AGENT__) {
      throw new Error(
        'PhoneAgentSession is sideload-only: __PHONE_AGENT__ is false in this build.',
      );
    }
    if (!options.goal || !options.goal.trim()) {
      throw new Error('PhoneAgentSession requires a non-empty goal.');
    }
    this.options = {
      goal: options.goal.trim(),
      engine: options.engine,
      bridge: options.bridge,
      maxSteps: options.maxSteps ?? DEFAULT_STEP_BUDGET,
      confirmedSensitive: options.confirmedSensitive ?? false,
      questionTimeoutMs:
        options.questionTimeoutMs ?? DEFAULT_QUESTION_TIMEOUT_MS,
      signal: options.signal,
    };
  }

  /** Abort the run. The loop observes the signal between steps and stops
   *  the in-flight engine completion, mirroring AgentRunner. When the
   *  loop is paused on a question, aborting settles that wait as
   *  cancelled (see waitForQuestionAnswer), so cancel() always works
   *  while paused. */
  cancel(): void {
    this.abortController.abort();
  }

  /** The question the loop is currently paused on, if any. */
  getPendingQuestion(): PhoneAgentPendingQuestion | null {
    if (!this.pendingQuestion) {
      return null;
    }
    const {step, kind, question, options} = this.pendingQuestion;
    return {step, kind, question, options};
  }

  /**
   * Answer the pending ask_approval / ask_choice question.
   *
   * - approval question: pass `{approved: boolean}`.
   * - choice question: pass `{choiceIndex: number}` or `{choice: string}`
   *   (the option text).
   *
   * Returns true when a question was pending and has been answered.
   * Calling it with no question pending is a safe no-op returning false,
   * so late or double taps in the UI cannot corrupt the run.
   */
  answerQuestion(answer: PhoneAgentQuestionAnswer): boolean {
    const pending = this.pendingQuestion;
    if (!pending) {
      return false;
    }
    pending.answer(answer);
    return true;
  }

  private get aborted(): boolean {
    return (
      this.abortController.signal.aborted ||
      this.options.signal?.aborted === true
    );
  }

  /**
   * The observe→act loop. Yields events for the live step log and
   * resolves to the final run result.
   */
  async *run(): AsyncGenerator<PhoneAgentEvent, PhoneAgentResult, void> {
    const {goal, maxSteps, confirmedSensitive} = this.options;
    yield {type: 'run_started', goal};

    const engine = this.options.engine ?? resolvePhoneAgentEngine();
    if (!engine) {
      const summary =
        'No completion engine available: load a local model or configure a BYOK cloud model first.';
      yield {type: 'run_finished', outcome: 'error', summary, stepsTaken: 0};
      return {outcome: 'error', summary, stepsTaken: 0};
    }
    const bridge = this.options.bridge ?? new PhoneAgentBridge();

    // Mirror AgentRunner: the session owns the abort→engine.stopCompletion
    // translation because it holds both the signal and the engine handle.
    const onAbort = () => {
      (async () => {
        try {
          await engine.stopCompletion?.();
        } catch (err) {
          console.warn('[phone-agent] engine.stopCompletion failed:', err);
        }
      })();
    };
    this.abortController.signal.addEventListener('abort', onAbort);
    this.options.signal?.addEventListener('abort', onAbort);

    const finish = (
      outcome: PhoneAgentResult['outcome'],
      summary: string,
      stepsTaken: number,
    ): PhoneAgentResult => {
      this.abortController.signal.removeEventListener('abort', onAbort);
      this.options.signal?.removeEventListener('abort', onAbort);
      return {outcome, summary, stepsTaken};
    };

    try {
      const serviceEnabled = await bridge.isServiceEnabled();
      if (!serviceEnabled) {
        const summary =
          'The Task Thread automation accessibility service is not enabled. Enable it in Android Settings → Accessibility first.';
        yield {type: 'run_finished', outcome: 'error', summary, stepsTaken: 0};
        return finish('error', summary, 0);
      }

      let consecutiveDenials = 0;
      let step = 0;
      for (; step < maxSteps; step += 1) {
        if (this.aborted) {
          const summary = 'Run cancelled by the user.';
          yield {
            type: 'run_finished',
            outcome: 'cancelled',
            summary,
            stepsTaken: step,
          };
          return finish('cancelled', summary, step);
        }
        yield {type: 'step_started', step};

        let state: ScreenState;
        try {
          state = await bridge.getScreenState();
        } catch (err) {
          const summary = `Failed to read the screen state: ${err instanceof Error ? err.message : String(err)}`;
          yield {
            type: 'run_finished',
            outcome: 'error',
            summary,
            stepsTaken: step,
          };
          return finish('error', summary, step);
        }
        const compactObservation = compactNodes(state.nodes ?? []);
        yield {
          type: 'observation',
          step,
          packageName: state.packageName,
          nodeCount: (state.nodes ?? []).length,
        };

        // Think: one completion over goal + compressed history + current
        // observation. The model must answer with a single JSON action.
        const params = {
          messages: this.buildMessages({
            step,
            packageName: state.packageName,
            compactObservation,
          }),
        } as unknown as ApiCompletionParams;
        let thinkingText = '';
        let completion: CompletionResult;
        try {
          completion = await engine.completion(params, data => {
            if (this.aborted) {
              return;
            }
            if (data.content) {
              thinkingText += data.content;
            }
          });
        } catch (err) {
          const summary = `Thinking step failed: ${err instanceof Error ? err.message : String(err)}`;
          yield {
            type: 'run_finished',
            outcome: 'error',
            summary,
            stepsTaken: step,
          };
          return finish('error', summary, step);
        }
        // The abort may have landed while the engine was generating (the
        // completion above only resolves because stopCompletion was
        // called). Re-check before acting on the model's output.
        if (this.aborted) {
          const summary = 'Run cancelled by the user.';
          yield {
            type: 'run_finished',
            outcome: 'cancelled',
            summary,
            stepsTaken: step,
          };
          return finish('cancelled', summary, step);
        }
        const modelText =
          (completion.content || completion.text || '') + thinkingText;
        yield {type: 'thinking', step, text: modelText};

        const parsed = parseActionJson(modelText);
        if (!parsed.ok) {
          this.recordStep(
            step,
            state.packageName,
            compactObservation,
            '(unparseable)',
            `parse error: ${parsed.error}`,
          );
          yield {
            type: 'action_result',
            step,
            ok: false,
            error: `Could not parse action JSON: ${parsed.error}. Reply with exactly one JSON action object.`,
          };
          continue;
        }
        const action = parsed.action;
        yield {type: 'action', step, action, state};

        if (action.action === 'done') {
          const summary =
            action.thought?.trim() || 'Agent reported the goal as done.';
          yield {
            type: 'run_finished',
            outcome: 'done',
            summary,
            stepsTaken: step + 1,
          };
          return finish('done', summary, step + 1);
        }

        const safety = checkActionSafety(action, state, confirmedSensitive);
        if (!safety.allowed) {
          consecutiveDenials += 1;
          const reason = safety.reason ?? 'Denied by safety policy.';
          yield {type: 'action_denied', step, action, reason};
          this.recordStep(
            step,
            state.packageName,
            compactObservation,
            JSON.stringify(action),
            `DENIED: ${reason}`,
          );
          if (consecutiveDenials >= MAX_CONSECUTIVE_DENIALS) {
            const summary = `Stopped after ${consecutiveDenials} consecutive safety denials: ${reason}`;
            yield {
              type: 'run_finished',
              outcome: 'denied',
              summary,
              stepsTaken: step + 1,
            };
            return finish('denied', summary, step + 1);
          }
          continue;
        }

        // Question actions pause the loop instead of touching the
        // bridge: emit question_requested, wait for the UI to call
        // answerQuestion(), then feed the answer back to the model as
        // this step's result. A declined answer is NOT a safety denial
        // (consecutiveDenials is left untouched) — the model simply sees
        // "User declined: …" and can adapt. Questions consume a step
        // from the same budget as any other action, which also bounds
        // ask-loops: the model cannot ask forever.
        if (
          action.action === 'ask_approval' ||
          action.action === 'ask_choice'
        ) {
          const kind: PhoneAgentQuestionKind =
            action.action === 'ask_approval' ? 'approval' : 'choice';
          const question = action.question ?? '';
          yield {
            type: 'question_requested',
            step,
            kind,
            question,
            options: kind === 'choice' ? action.options : undefined,
          };
          const outcome = await this.waitForQuestionAnswer({
            step,
            kind,
            question,
            options: kind === 'choice' ? action.options : undefined,
          });
          yield {
            type: 'question_answered',
            step,
            answer: outcome.resultLine,
            timedOut: outcome.timedOut || undefined,
            cancelled: outcome.cancelled || undefined,
          };
          yield {
            type: 'action_result',
            step,
            ok: outcome.ok,
            error: outcome.ok ? undefined : outcome.resultLine,
          };
          this.recordStep(
            step,
            state.packageName,
            compactObservation,
            JSON.stringify(action),
            outcome.resultLine,
          );
          if (outcome.cancelled) {
            const summary = 'Run cancelled by the user.';
            yield {
              type: 'run_finished',
              outcome: 'cancelled',
              summary,
              stepsTaken: step + 1,
            };
            return finish('cancelled', summary, step + 1);
          }
          continue;
        }
        consecutiveDenials = 0;

        const exec = await this.executeAction(bridge, action);
        yield {type: 'action_result', step, ok: exec.ok, error: exec.error};
        this.recordStep(
          step,
          state.packageName,
          compactObservation,
          JSON.stringify(this.redactActionForHistory(action, state)),
          exec.ok ? 'ok' : `FAILED: ${exec.error ?? 'unknown error'}`,
        );
      }

      const summary = `Step budget of ${maxSteps} exhausted without the agent reporting done.`;
      yield {
        type: 'run_finished',
        outcome: 'budget_exhausted',
        summary,
        stepsTaken: step,
      };
      return finish('budget_exhausted', summary, step);
    } catch (err) {
      const summary = `Run failed: ${err instanceof Error ? err.message : String(err)}`;
      yield {type: 'run_finished', outcome: 'error', summary, stepsTaken: 0};
      return finish('error', summary, 0);
    }
  }

  /**
   * Pause until the UI answers the pending question, the question
   * timeout elapses, or the run is cancelled — whichever comes first.
   * Timeout resolves as a decline (the abort-safe default: nothing
   * irreversible proceeds without an explicit yes, and no choice is
   * picked on the user's behalf); cancel resolves as cancelled so the
   * loop can end the run.
   */
  private waitForQuestionAnswer(
    pending: PhoneAgentPendingQuestion,
  ): Promise<QuestionOutcome> {
    const timeoutMs = this.options.questionTimeoutMs;
    return new Promise<QuestionOutcome>(resolve => {
      let settled = false;
      const settle = (outcome: QuestionOutcome) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        this.abortController.signal.removeEventListener('abort', onAbort);
        this.options.signal?.removeEventListener('abort', onAbort);
        if (this.pendingQuestion?.step === pending.step) {
          this.pendingQuestion = null;
        }
        resolve(outcome);
      };
      const onAbort = () =>
        settle({
          resultLine: `Run cancelled while waiting for an answer to: ${pending.question}`,
          ok: false,
          timedOut: false,
          cancelled: true,
        });
      const timer = setTimeout(
        () =>
          settle({
            resultLine: `User declined: ${pending.question} (timed out — no answer within ${Math.round(timeoutMs / 1000)}s)`,
            ok: false,
            timedOut: true,
            cancelled: false,
          }),
        timeoutMs,
      );
      this.abortController.signal.addEventListener('abort', onAbort);
      this.options.signal?.addEventListener('abort', onAbort);
      this.pendingQuestion = {
        ...pending,
        answer: answer =>
          settle(this.resolveQuestionAnswer(pending, answer)),
      };
      // The run may have been cancelled in the same tick the question
      // was requested (before this wait was installed).
      if (this.aborted) {
        onAbort();
      }
    });
  }

  /** Turn a UI answer into the step's outcome / result line. */
  private resolveQuestionAnswer(
    pending: PhoneAgentPendingQuestion,
    answer: PhoneAgentQuestionAnswer,
  ): QuestionOutcome {
    const declined: QuestionOutcome = {
      resultLine: `User declined: ${pending.question}`,
      ok: false,
      timedOut: false,
      cancelled: false,
    };
    if (pending.kind === 'approval') {
      if ('approved' in answer) {
        return answer.approved
          ? {
              resultLine: `User approved: ${pending.question}`,
              ok: true,
              timedOut: false,
              cancelled: false,
            }
          : declined;
      }
      // A choice-shaped answer to an approval question cannot be read
      // as consent — treat it as a decline rather than guessing.
      return declined;
    }
    // Choice question: accept an index or the option text.
    const options = pending.options ?? [];
    let chosen: string | undefined;
    if ('choiceIndex' in answer) {
      chosen = options[answer.choiceIndex];
    } else if ('choice' in answer) {
      chosen = options.includes(answer.choice)
        ? answer.choice
        : answer.choice.trim() || undefined;
    }
    if (chosen) {
      return {
        resultLine: `User chose "${chosen}": ${pending.question}`,
        ok: true,
        timedOut: false,
        cancelled: false,
      };
    }
    // Declined / out-of-range / shape-mismatched answers never pick an
    // option on the user's behalf.
    return declined;
  }

  private recordStep(
    step: number,
    packageName: string,
    compactObservation: string,
    actionJson: string,
    resultLine: string,
  ): void {
    this.history.push({
      step,
      packageName,
      compactObservation,
      actionJson,
      resultLine,
    });
  }

  /** Hide typed text for password nodes from the stored history. */
  private redactActionForHistory(
    action: PhoneAgentAction,
    state: ScreenState,
  ): PhoneAgentAction {
    if (action.action !== 'type' || typeof action.nodeId !== 'number') {
      return action;
    }
    const node = state.nodes.find(n => n.id === action.nodeId);
    if (node?.password) {
      return {...action, text: '***'};
    }
    return action;
  }

  /**
   * History compression: the last RAW_OBSERVATION_WINDOW steps stay raw
   * (observation + action + result); older steps collapse into one-line
   * summaries so the prompt stays bounded over long runs.
   */
  private buildMessages(current: {
    step: number;
    packageName: string;
    compactObservation: string;
  }): EngineMessage[] {
    const messages: EngineMessage[] = [
      {role: 'system', content: SYSTEM_PROMPT},
      {
        role: 'user',
        content: `Goal: ${this.options.goal}\n\nAchieve the goal using the actions above. Start by observing the current screen.`,
      },
    ];
    const older = this.history.slice(
      0,
      Math.max(0, this.history.length - RAW_OBSERVATION_WINDOW),
    );
    const recent = this.history.slice(
      this.history.length - RAW_OBSERVATION_WINDOW,
    );
    if (older.length > 0) {
      messages.push({
        role: 'user',
        content:
          'Earlier steps (compressed summaries):\n' +
          older
            .map(
              s =>
                `Step ${s.step} [${s.packageName}]: ${s.actionJson} → ${s.resultLine}`,
            )
            .join('\n'),
      });
    }
    for (const s of recent) {
      messages.push({
        role: 'user',
        content: `Observation (step ${s.step}, package ${s.packageName}):\n${s.compactObservation}`,
      });
      messages.push({role: 'assistant', content: s.actionJson});
      messages.push({role: 'user', content: `Result: ${s.resultLine}`});
    }
    messages.push({
      role: 'user',
      content: `Observation (step ${current.step}, package ${current.packageName}):\n${current.compactObservation}\n\nChoose the next single action as JSON.`,
    });
    return messages;
  }

  private async executeAction(
    bridge: PhoneAgentBridgeLike,
    action: PhoneAgentAction,
  ): Promise<{ok: boolean; error?: string}> {
    try {
      switch (action.action) {
        case 'tap_index': {
          const res = await bridge.performAction({
            type: 'tap_node',
            nodeId: action.nodeId!,
          });
          return this.toExecResult(res);
        }
        case 'tap_xy': {
          const res = await bridge.performAction({
            type: 'tap_xy',
            x: action.x!,
            y: action.y!,
          });
          return this.toExecResult(res);
        }
        case 'type': {
          const res = await bridge.performAction({
            type: 'set_text',
            nodeId: action.nodeId!,
            text: action.text ?? '',
          });
          return this.toExecResult(res);
        }
        case 'scroll': {
          const bridgeAction: BridgeAction = {
            type: 'scroll',
            direction: action.direction ?? 'forward',
          };
          if (typeof action.nodeId === 'number') {
            bridgeAction.nodeId = action.nodeId;
          }
          return this.toExecResult(await bridge.performAction(bridgeAction));
        }
        case 'back':
          return this.toExecResult(await bridge.performAction({type: 'back'}));
        case 'home':
          return this.toExecResult(await bridge.performAction({type: 'home'}));
        case 'open_app': {
          const ok = await bridge.openApp(action.packageName!);
          return ok
            ? {ok: true}
            : {
                ok: false,
                error: `open_app failed: package ${action.packageName} not found`,
              };
        }
        case 'ask_approval':
        case 'ask_choice':
          // Intercepted in the loop (pause + wait for the UI); never
          // executed through the bridge.
          return {ok: true};
        case 'done':
          return {ok: true};
        default:
          return {
            ok: false,
            error: `unsupported action: ${(action as PhoneAgentAction).action}`,
          };
      }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  private toExecResult(res: {ok: boolean; error?: string}): {
    ok: boolean;
    error?: string;
  } {
    return res.ok
      ? {ok: true}
      : {ok: false, error: res.error ?? 'bridge reported failure'};
  }
}
