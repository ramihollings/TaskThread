/**
 * On-device-vs-cloud STT source selection.
 *
 * Pure function over the user's preference, whether the on-device Whisper
 * model is on disk, and whether a connected cloud provider exists — no
 * store imports, so it is unit-testable in isolation.
 *
 * Preference order:
 * - `on-device`: on-device Whisper only. Without the model there is no
 *   fallback — the caller must offer the download instead of silently
 *   switching backends.
 * - `cloud`: the connected provider only. Without one there is nothing to
 *   fall back to.
 * - `auto` (default): on-device when the model is ready, otherwise the
 *   connected provider, otherwise unavailable. On-device is preferred
 *   because it is free, private (audio never leaves the device), and
 *   works offline.
 */
import type {CloudTarget} from '../router/types';
import type {SttSource, SttSourcePreference} from './types';

export type SttSourceResolution =
  | {source: SttSource}
  | {source: undefined; reason: 'no-model' | 'no-provider' | 'unavailable'};

export interface ResolveSttSourceInput {
  preference: SttSourcePreference;
  /** True when the Whisper model file is downloaded and ready. */
  modelReady: boolean;
  /** Cloud target from the router's cloud resolution, if any. */
  cloudTarget: CloudTarget | undefined;
}

export function resolveSttSource({
  preference,
  modelReady,
  cloudTarget,
}: ResolveSttSourceInput): SttSourceResolution {
  if (preference === 'on-device') {
    return modelReady
      ? {source: 'on-device'}
      : {source: undefined, reason: 'no-model'};
  }
  if (preference === 'cloud') {
    return cloudTarget
      ? {source: 'cloud'}
      : {source: undefined, reason: 'no-provider'};
  }
  // auto
  if (modelReady) {
    return {source: 'on-device'};
  }
  if (cloudTarget) {
    return {source: 'cloud'};
  }
  return {source: undefined, reason: 'unavailable'};
}
