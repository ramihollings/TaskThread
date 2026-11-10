/**
 * Lane B — autonomous phone agent (SIDELOAD-ONLY).
 *
 * Everything exported here throws or no-ops when `__PHONE_AGENT__` is
 * false. Nothing in the prod entry's import graph may import this module
 * (enforced by ESLint no-restricted-imports + the CI bundle-grep gate).
 */
export {PhoneAgentBridge} from './bridge';
export type {
  ScreenNode,
  ScreenState,
  BridgeAction,
  ActionResult,
  NativeAutomationLike,
  PhoneAgentBridgeLike,
} from './bridge';
export {resolvePhoneAgentEngine} from './engine';
export {
  PhoneAgentSession,
  parseActionJson,
  compactNodes,
  checkActionSafety,
  isSensitivePackage,
  DEFAULT_STEP_BUDGET,
  DEFAULT_QUESTION_TIMEOUT_MS,
} from './PhoneAgentSession';
export type {
  PhoneAgentAction,
  PhoneAgentActionType,
  PhoneAgentEvent,
  PhoneAgentPendingQuestion,
  PhoneAgentQuestionAnswer,
  PhoneAgentQuestionKind,
  PhoneAgentResult,
  PhoneAgentRunOptions,
} from './PhoneAgentSession';
export {actionLabel, PHONE_AGENT_LABELS_MARKER} from './labels';
