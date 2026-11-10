/**
 * Cloud / local target resolution for Auto routing.
 *
 * These are pure functions over the model lists the stores already
 * maintain — no store imports, so they are unit-testable in isolation
 * and the hook stays the only place that talks to the stores.
 *
 * Cloud preference order (the user's configured cloud first):
 *  1. An OpenRouter `openrouter/auto` / `openrouter/auto-code` preset
 *     the user selected. These are OpenRouter's own router presets —
 *     preset model choices, not new routing on Task Thread's side — so
 *     picking them here adds no new OpenRouter routing. (OpenAI's
 *     Nov 20 router rule does not apply to Task Thread as an ordinary
 *     BYOK app; nothing here routes around it.)
 *  2. Any other cloud model the user selected (first in picker order).
 *  3. A connected plan model (ChatGPT / Grok sign-in), which
 *     ModelStore.remoteModels also surfaces.
 *
 * Provider settings are respected by construction: the target is
 * always a model the user already configured — its server entry
 * (URL, API key, timeout, server type) is used verbatim by the
 * existing `setRemoteModel` path. The router never invents a server,
 * a model id, or a credential, and model ids always come from the
 * live GET /v1/models lists, never from a hard-coded catalogue.
 */

import type {Model} from '../../utils/types';
import {ModelOrigin} from '../../utils/types';
import type {CloudTarget} from './types';

/**
 * OpenRouter's own auto presets, selectable as ordinary remote models.
 * Matched on the remote model id the provider advertises.
 */
export const OPENROUTER_AUTO_MODEL_IDS = [
  'openrouter/auto',
  'openrouter/auto-code',
] as const;

export function isOpenRouterAutoModel(remoteModelId: string): boolean {
  return (OPENROUTER_AUTO_MODEL_IDS as readonly string[]).includes(
    remoteModelId,
  );
}

function toCloudTarget(model: Model): CloudTarget | undefined {
  if (!model.serverId || !model.remoteModelId) {
    return undefined;
  }
  return {
    serverId: model.serverId,
    remoteModelId: model.remoteModelId,
    serverName: model.serverName ?? model.name,
    isPlan: model.serverId.startsWith('plan-'),
    isOpenRouterAuto: isOpenRouterAutoModel(model.remoteModelId),
  };
}

/**
 * Pick the cloud model Auto escalates to, from the remote models the
 * user has configured. Returns undefined when no cloud provider is
 * connected — the caller must then stay local and say so.
 */
export function resolveCloudTargetFromModels(
  remoteModels: Model[],
): CloudTarget | undefined {
  const targets = remoteModels
    .map(toCloudTarget)
    .filter((t): t is CloudTarget => t !== undefined);
  if (targets.length === 0) {
    return undefined;
  }
  return (
    targets.find(t => t.isOpenRouterAuto) ??
    targets.find(t => !t.isPlan) ??
    targets[0]
  );
}

/**
 * Pick the local model Auto answers with, from the downloaded local
 * models. Prefers the last-used model (the user's established local
 * default), then the first downloaded local model. Returns undefined
 * when no local model is downloaded.
 */
export function resolveLocalTarget(
  availableModels: Model[],
  lastUsedModelId?: string,
): Model | undefined {
  const localModels = availableModels.filter(
    m => m.origin !== ModelOrigin.REMOTE,
  );
  if (localModels.length === 0) {
    return undefined;
  }
  if (lastUsedModelId) {
    const lastUsed = localModels.find(m => m.id === lastUsedModelId);
    if (lastUsed) {
      return lastUsed;
    }
  }
  return localModels[0];
}
