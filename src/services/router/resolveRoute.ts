/**
 * `resolveRoute` — the single decision point Auto mode calls before
 * sending a message. Combines the deterministic classifier with
 * cloud/local availability:
 *
 * - Classifier says cloud + a cloud target exists → cloud.
 * - Classifier says cloud + no cloud connected → local, with
 *   `cloudUnavailable: true` so the UI can say so plainly.
 * - Classifier says local → local (and reports the local model id
 *   when one was supplied).
 * - No local model downloaded + classifier says local → local anyway
 *   with `localUnavailable: true`; the caller keeps the current
 *   model rather than switching to nothing.
 */

import {classifyRoutingTask, type ClassifyInput} from './classifier';
import type {CloudTarget, RoutingDecision} from './types';

export interface ResolveRouteInput extends ClassifyInput {
  cloudTarget?: CloudTarget;
  localModelId?: string;
}

export function resolveRoute(input: ResolveRouteInput): RoutingDecision {
  const classification = classifyRoutingTask(input);
  const reasons = classification.signals.map(s => s.label);
  const base = {
    score: classification.score,
    cloudTarget: input.cloudTarget,
    localModelId: input.localModelId,
  };

  if (classification.tier === 'cloud') {
    if (input.cloudTarget) {
      return {
        ...base,
        tier: 'cloud',
        reasons: [
          `Needs the cloud model (${input.cloudTarget.serverName} · ${input.cloudTarget.remoteModelId})`,
          ...reasons,
        ],
        cloudUnavailable: false,
      };
    }
    // Hard task, no cloud connected: stay local and say so. Never a
    // silent failure, never a fake cloud answer.
    return {
      ...base,
      tier: 'local',
      reasons: ['No cloud connected — stayed on-device', ...reasons],
      cloudUnavailable: true,
    };
  }

  return {
    ...base,
    tier: 'local',
    reasons:
      reasons.length > 0 ? reasons : ['Light task — on-device is enough'],
    cloudUnavailable: false,
    localUnavailable: !input.localModelId,
  };
}
