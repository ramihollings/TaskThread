/**
 * Local-first router (Auto mode) — shared types.
 *
 * The router is deliberately a small deterministic classifier, not a
 * learned model: every routing decision carries the scored signals that
 * produced it, so the UI can explain it and tests can pin it down.
 *
 * A phone local model is a 1–4B model. Anything genuinely hard goes to
 * the user's configured cloud provider/model; anything light stays
 * on-device. When no cloud provider is connected, everything stays
 * local and the decision says so (never a silent failure).
 */

export type RouterTier = 'local' | 'cloud';

/** 'auto' = route per message; 'manual' = use the picked model as-is. */
export type RouterMode = 'auto' | 'manual';

export interface RoutingSignal {
  /** Stable key, e.g. 'long-prompt'. */
  key: string;
  /** Plain-language explanation shown in tests / debugging. */
  label: string;
  points: number;
}

export interface TaskClassification {
  score: number;
  tier: RouterTier;
  signals: RoutingSignal[];
}

export interface CloudTarget {
  serverId: string;
  remoteModelId: string;
  /** Display name, e.g. 'OpenRouter' or 'ChatGPT (your plan)'. */
  serverName: string;
  /** True when the target is a plan (OAuth) connection, not an API key. */
  isPlan?: boolean;
  /** True when the target is one of OpenRouter's own auto presets. */
  isOpenRouterAuto?: boolean;
}

export interface RoutingDecision {
  /** Tier that will answer (after cloud-availability is applied). */
  tier: RouterTier;
  /** Classifier score for the message. */
  score: number;
  /** Plain-language reasons, most significant first. */
  reasons: string[];
  /** True when the task wanted cloud but no cloud provider is connected. */
  cloudUnavailable: boolean;
  /** True when no downloaded local model exists to fall back to. */
  localUnavailable?: boolean;
  /** The cloud model the decision points at, when one exists. */
  cloudTarget?: CloudTarget;
  /** The local model id the decision points at, when routing local. */
  localModelId?: string;
}
