/**
 * Deterministic task classifier for Auto routing.
 *
 * Scores a user message on transparent signals — length, conversation
 * depth, explicit hard-task intent, and images the local model cannot
 * see — and routes to cloud at or above CLOUD_THRESHOLD. Nothing here
 * calls a model: the score is pure arithmetic over the text, so the
 * decision is reproducible and every point is explainable via
 * `signals`.
 *
 * Calibration (a 1–4B on-device model handles the local side):
 * - Short greetings, quick Q&A, short drafts and summaries stay local.
 * - One hard intent alone (a small code function, a short plan) stays
 *   local — the local model can do it, and over-escalating wastes the
 *   user's cloud budget.
 * - A hard intent plus a long prompt / long conversation, a long
 *   pasted document to analyse, or images without local vision goes
 *   to cloud.
 */

import type {RoutingSignal, TaskClassification} from './types';

/** Score at or above this routes to cloud. */
export const CLOUD_THRESHOLD = 4;

/** Word counts that step the length signal up. */
const LENGTH_TIERS = [
  {words: 800, points: 3, label: 'Very long prompt (800+ words)'},
  {words: 300, points: 2, label: 'Long prompt (300+ words)'},
  {words: 120, points: 1, label: 'Longish prompt (120+ words)'},
] as const;

const HISTORY_TIERS = [
  {turns: 12, points: 2, label: 'Long conversation (12+ turns)'},
  {turns: 6, points: 1, label: 'Ongoing conversation (6+ turns)'},
] as const;

/**
 * Hard-task intents. Most are worth 3 points: one hard intent plus
 * any length or history bonus escalates, while a single short hard ask
 * stays local. Long-form writing is worth 4 on its own — it demands
 * sustained long output, which is exactly where a 1–4B model falls
 * over, so it escalates without needing a second signal.
 */
const HARD_INTENTS: Array<{pattern: RegExp; label: string; points?: number}> = [
  {
    pattern: /\b(debug|debugging|fix (this|the) (bug|crash|error)|traceback|stack trace)\b/i,
    label: 'Debugging a bug or crash',
  },
  {
    pattern: /\b(essay|blog post|research paper|white ?paper|long[- ]form|write a (story|novel|report|chapter))\b/i,
    label: 'Long-form writing',
    points: 4,
  },
  {
    pattern: /\b(analys[ez]e|analyse|compare|evaluate|critique|review this|deep dive)\b/i,
    label: 'Analysis or comparison',
  },
  {
    pattern: /\b(plan|itinerary|roadmap|multi[- ]step|step[- ]by[- ]step|strategy)\b/i,
    label: 'Multi-step planning',
  },
  {
    pattern: /\b(proof|prove|theorem|derive|integral|differential equation)\b/i,
    label: 'Maths or proof',
  },
  {
    pattern: /\b(write|create|generate|build|implement|refactor)\b.{0,40}\b(code|function|script|program|app|api|regex|sql query)\b/i,
    label: 'Writing or refactoring code',
  },
  {
    pattern: /\btranslat(e|ion)\b/i,
    label: 'Translation',
  },
];

const SHORT_MESSAGE_WORDS = 12;

export interface ClassifyInput {
  text: string;
  /** Number of messages already in the conversation. */
  historyTurns?: number;
  /** True when the message carries images. */
  hasImages?: boolean;
  /** True when the active local model can see images. */
  localVisionActive?: boolean;
}

export function countWords(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return text.trim() ? words.length : 0;
}

export function classifyRoutingTask(input: ClassifyInput): TaskClassification {
  const text = input.text ?? '';
  const wordCount = countWords(text);
  const signals: RoutingSignal[] = [];
  let score = 0;

  const add = (key: string, label: string, points: number) => {
    score += points;
    signals.push({key, label, points});
  };

  // Length: a long pasted document is the strongest single local-model
  // stressor (context + reasoning over the whole paste).
  for (const tier of LENGTH_TIERS) {
    if (wordCount >= tier.words) {
      add('long-prompt', tier.label, tier.points);
      break;
    }
  }

  // Conversation depth: a long thread needs the stronger model to hold
  // the whole thread together.
  const turns = input.historyTurns ?? 0;
  for (const tier of HISTORY_TIERS) {
    if (turns >= tier.turns) {
      add('long-history', tier.label, tier.points);
      break;
    }
  }

  // Hard intents: each adds its points, so one hard intent plus any
  // length or history bonus escalates, while a single short hard ask
  // stays local — except long-form writing, which escalates on its own.
  for (const intent of HARD_INTENTS) {
    if (intent.pattern.test(text)) {
      add('hard-intent', intent.label, intent.points ?? 3);
      break;
    }
  }

  // Images the local model cannot see must go to a vision-capable cloud
  // model (when one is connected — availability is applied later in
  // resolveRoute, which falls back to local and says so).
  if (input.hasImages && !input.localVisionActive) {
    add('images-no-local-vision', 'Images attached, local model has no vision', 4);
  }

  // Short, intent-free messages are the clearest local case.
  if (wordCount > 0 && wordCount <= SHORT_MESSAGE_WORDS && signals.length === 0) {
    add('short-message', 'Short message', -2);
  }

  if (score < 0) {
    score = 0;
  }

  return {
    score,
    tier: score >= CLOUD_THRESHOLD ? 'cloud' : 'local',
    signals,
  };
}
