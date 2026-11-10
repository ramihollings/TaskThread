import {modelStore} from '../store';
import type {CompletionEngine} from '../utils/completionTypes';

/**
 * Lane B engine resolution.
 *
 * SIDELOAD-ONLY: throws when `__PHONE_AGENT__` is false.
 */

// CI bundle-grep marker: literal runtime string (see README.md).
export const PHONE_AGENT_ENGINE_MARKER = 'phoneAgent/engine';

/**
 * Resolve the completion engine for the phone agent's thinking step —
 * the SAME resolution the chat agent loop uses (see `useChatSession`):
 * `modelStore.engine`, which is the local llama.rn engine by default and
 * the BYOK OpenAI-compatible cloud engine when the user has a remote
 * model active. Returns null when no model is loaded.
 */
export function resolvePhoneAgentEngine(): CompletionEngine | null {
  if (!__PHONE_AGENT__) {
    throw new Error(
      'Phone agent engine is sideload-only: __PHONE_AGENT__ is false in this build.',
    );
  }
  return modelStore.engine ?? null;
}
