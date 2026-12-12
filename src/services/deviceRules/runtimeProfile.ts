import type {ContextParams} from 'llama.rn';

export type PerformanceMode = 'saver' | 'balanced' | 'maximum';
export type LoadSignals = {
  availableBytes?: number;
  lowPowerMode?: boolean;
  batteryLevel?: number;
  batteryState?: string;
  hot?: boolean;
  recovering?: boolean;
};

type Settings = Omit<ContextParams, 'model'>;

// Sample at model load boundaries only. Recreating a live context during a
// reply would discard KV state. These caps never replace saved user values.
export function planModelLoad(
  settings: Settings,
  mode: PerformanceMode,
  signals: LoadSignals,
) {
  const lowMemory =
    (signals.availableBytes ?? 0) > 0 &&
    signals.availableBytes! < 1536 * 1024 * 1024;
  const lowBattery =
    signals.lowPowerMode ||
    (signals.batteryState === 'unplugged' &&
      (signals.batteryLevel ?? -1) >= 0 &&
      signals.batteryLevel! <= 0.2);
  const reason = signals.recovering
    ? 'Recovery after an interrupted load'
    : signals.hot
      ? 'Device is warm'
      : lowMemory
        ? 'Limited free memory'
        : mode === 'saver'
          ? 'Battery saver'
          : mode !== 'maximum' && lowBattery
            ? 'Low battery'
            : '';
  if (!reason) return {settings, reason};
  const reduceMemory = signals.recovering || lowMemory;
  const context = reduceMemory
    ? Math.min(settings.n_ctx ?? 2048, 2048)
    : settings.n_ctx;
  const batch = Math.min(
    settings.n_batch ?? 128,
    reduceMemory ? 64 : 128,
    context ?? Infinity,
  );
  return {
    reason,
    settings: {
      ...settings,
      n_ctx: context,
      n_threads: Math.min(settings.n_threads ?? 2, 2),
      n_batch: batch,
      n_ubatch: Math.min(settings.n_ubatch ?? 64, 64, batch),
      ...(reduceMemory ? {use_mlock: false} : {}),
    },
  };
}

export function isAllocationFailure(error: unknown) {
  return (
    error instanceof Error &&
    /out of memory|bad_alloc|cannot allocate memory|failed to allocate|\benomem\b/i.test(
      error.message,
    )
  );
}
