/**
 * Cloud / local target resolution for Auto routing.
 *
 * These are pure functions over the model lists the stores already
 * maintain — no store imports, so they are unit-testable in isolation
 * and the hook stays the only place that talks to the stores.
 *
 * Auto uses connected ChatGPT first, then the first selected API model
 * in picker order (official OpenAI first), then remaining plans.
 * Explicit model choice is handled outside Auto.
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
    targets.find(t => t.serverId === 'plan-chatgpt') ??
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
