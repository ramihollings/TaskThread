/**
 * Lightweight startup diagnostic.
 *
 * Records the last startup stage the app reached, so that if the app
 * crashes again the user can read back how far it got (Settings → About
 * shows the stored stage; the loading screen shows it while starting).
 * This exists for the crash whose code cause could not be evidenced
 * (the reported crash on onboarding step 5): a stage read-back plus a
 * logcat is what turns the next occurrence into a diagnosable one.
 *
 * Stages, in startup order:
 * - "entry" — index.js, before the root component registers.
 * - "stores-init" — App.tsx, once the fire-and-forget store inits kick off.
 * - "navigation-ready" — NavigationContainer onReady.
 * - "chat-mounted" — ChatScreen first mounts (the screen every
 *   already-onboarded user lands on).
 * - "error-boundary" — the root ErrorBoundary caught a render throw.
 *
 * Writes are fire-and-forget and never throw: a diagnostic must never
 * become a crash cause itself. The in-memory copy is what the loading
 * screen and the error fallback read synchronously; AsyncStorage is what
 * survives a crash so the next launch can show the previous run's stage.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const STARTUP_STAGE_STORAGE_KEY = '@taskthread/lastStartupStage/v1';
/**
 * Snapshot of the previous launch's last stage, taken at entry before
 * this launch overwrites the live key. Without this, a crash's evidence
 * would be destroyed by the next launch writing "entry" over it.
 */
export const PREVIOUS_STARTUP_STAGE_STORAGE_KEY =
  '@taskthread/previousStartupStage/v1';

export type StartupStage =
  | 'entry'
  | 'stores-init'
  | 'navigation-ready'
  | 'chat-mounted'
  | 'error-boundary'
  | string;

export interface StartupStageRecord {
  stage: StartupStage;
  /** Unix epoch ms when the stage was recorded. */
  at: number;
}

let lastStage: StartupStageRecord | null = null;

/** Synchronous read of the stage recorded so far in this process. */
export function getLastStartupStageSync(): StartupStage | null {
  return lastStage?.stage ?? null;
}

/** Synchronous read of the full in-memory record, if any. */
export function getLastStartupStageRecordSync(): StartupStageRecord | null {
  return lastStage;
}

/**
 * Record a stage. Updates the in-memory copy immediately and persists it
 * to AsyncStorage in the background. Never throws.
 */
export async function recordStartupStage(stage: StartupStage): Promise<void> {
  const record: StartupStageRecord = {stage, at: Date.now()};
  lastStage = record;
  try {
    const {firebaseNativeBridge} =
      require('./firebase/firebaseNativeBridge') as typeof import('./firebase/firebaseNativeBridge');
    firebaseNativeBridge?.setStartupStage?.(stage);
  } catch {
    // Optional telemetry bridge — never block or fail startup diagnostics.
  }
  try {
    await AsyncStorage.setItem(
      STARTUP_STAGE_STORAGE_KEY,
      JSON.stringify(record),
    );
  } catch (error) {
    // Diagnostic only — log and carry on.
    console.error('Failed to record startup stage:', error);
  }
}

/**
 * Read the stage persisted by the current or a previous run. Returns null
 * when nothing was ever recorded or the stored value is unreadable.
 * Never throws.
 */
export async function getLastStartupStage(): Promise<StartupStageRecord | null> {
  // Fall back to the in-memory record: it is at least as fresh as storage.
  return readStageRecord(STARTUP_STAGE_STORAGE_KEY, true);
}

/**
 * Read the previous launch's last stage (snapshotted at this launch's
 * entry, before the live key was overwritten). This is the read-back
 * that matters after a crash: it says how far the crashed run got.
 * Never throws.
 */
export async function getPreviousStartupStage(): Promise<StartupStageRecord | null> {
  // No in-memory fallback here: the current run's stage is NOT the
  // previous run's stage, and reporting it as such would mislead.
  return readStageRecord(PREVIOUS_STARTUP_STAGE_STORAGE_KEY, false);
}

async function readStageRecord(
  key: string,
  fallbackToMemory: boolean,
): Promise<StartupStageRecord | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) {
      return fallbackToMemory ? lastStage : null;
    }
    const parsed = JSON.parse(raw) as Partial<StartupStageRecord>;
    if (typeof parsed.stage !== 'string' || typeof parsed.at !== 'number') {
      return fallbackToMemory ? lastStage : null;
    }
    return {stage: parsed.stage, at: parsed.at};
  } catch (error) {
    console.error('Failed to read startup stage:', error);
    return fallbackToMemory ? lastStage : null;
  }
}

/**
 * Call once at entry (index.js): snapshot the previous launch's last
 * stage under its own key, then record "entry" for this launch. Never
 * throws.
 */
export async function beginStartupRecording(): Promise<void> {
  try {
    const previous = await AsyncStorage.getItem(STARTUP_STAGE_STORAGE_KEY);
    if (previous) {
      await AsyncStorage.setItem(PREVIOUS_STARTUP_STAGE_STORAGE_KEY, previous);
    }
  } catch (error) {
    console.error('Failed to snapshot previous startup stage:', error);
  }
  await recordStartupStage('entry');
}

/**
 * Deepest active route name from a NavigationContainer state object
 * (walks nested navigators). Returns undefined when it cannot be read.
 * Used to record `screen:<RouteName>` breadcrumbs — e.g. a crash on the
 * "What's your pal for?" screen leaves `screen:Onboarding5` behind.
 */
export function getActiveRouteName(state: unknown): string | undefined {
  let current = state as
    | {index?: number; routes?: Array<{name?: string; state?: unknown}>}
    | null
    | undefined;
  while (current?.routes && current.routes.length > 0) {
    const index =
      typeof current.index === 'number'
        ? current.index
        : current.routes.length - 1;
    const route = current.routes[index];
    if (!route) {
      return undefined;
    }
    if (route.state) {
      current = route.state as typeof current;
      continue;
    }
    return route.name;
  }
  return undefined;
}
