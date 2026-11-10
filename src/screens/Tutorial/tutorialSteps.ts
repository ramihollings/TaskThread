import {getKnowledgeArticle} from '../../content/knowledgeBase';

/**
 * First-run tutorial steps, in order. Copy lives in
 * `src/locales/en.json` under `onboarding.tutorial.steps`, keyed by
 * `id`; each step also names the knowledge-base article the step is
 * about, so the step can link into help. Article ids are validated
 * against the knowledge base (see __tests__/tutorialSteps.test.ts) —
 * a step must never point at an article that does not exist.
 *
 * Steps (grounded in the code, not invented):
 * - first-message: type in the chat box and send (ChatScreen composer).
 * - threads: tap the Thread name in the chat header; per-chat, with a
 *   "No Thread" option (ChatPalModelPickerSheet, knowledgeBase 'threads').
 * - patterns: open Patterns, pick one, fill in the blanks, Run — the
 *   answer lands in chat (PatternDetailSheet → patternStore.runPattern);
 *   15 of the 100 Patterns are free (knowledgeBase 'pro').
 * - indicator: the line under each reply — "Answered on-device" /
 *   "Answered by cloud" (AssistantTurnFooter, locale
 *   `chat.*.routedLocal/routedCloud`); Auto mode picks per message.
 * - memory: on-device consolidation on by default, cloud opt-in
 *   (MemoryStore); saved notes live on the Memories screen.
 * - help: the Knowledge Base (Settings → "Help & knowledge base"), also
 *   reachable from this tutorial's last step.
 */
export interface TutorialStepDef {
  /** Key into `l10n.onboarding.tutorial.steps` for title/body. */
  id:
    | 'first-message'
    | 'threads'
    | 'patterns'
    | 'indicator'
    | 'memory'
    | 'help';
  /** Knowledge-base article id this step is about. */
  articleId: string;
}

export const TUTORIAL_STEPS: readonly TutorialStepDef[] = [
  {id: 'first-message', articleId: 'getting-started'},
  {id: 'threads', articleId: 'threads'},
  {id: 'patterns', articleId: 'getting-started'},
  {id: 'indicator', articleId: 'models'},
  {id: 'memory', articleId: 'privacy'},
  {id: 'help', articleId: 'getting-started'},
] as const;

/** True when every step's article id resolves in the knowledge base. */
export function tutorialStepsHaveValidArticles(): boolean {
  return TUTORIAL_STEPS.every(
    step => getKnowledgeArticle(step.articleId) !== undefined,
  );
}
