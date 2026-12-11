import AsyncStorage from '@react-native-async-storage/async-storage';
import {useEffect, useMemo, useSyncExternalStore} from 'react';

import {
  clampThreadAvatarConfig,
  DEFAULT_THREAD_AVATAR_CONFIG,
  THREAD_AVATAR_STORAGE_KEY,
  type ResolvedThreadAvatarConfig,
  type ThreadAvatarConfig,
} from './threadKnot';

export interface AvatarPreferenceStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface ThreadAvatarPreferenceSnapshot {
  config: ThreadAvatarConfig;
  saving: boolean;
  error: string | null;
  hydrated: boolean;
}

/** One preference source; callers may supply storage for isolated instances. */
export function createThreadAvatarPreferences(
  storage: AvatarPreferenceStorage = AsyncStorage,
  debounceMs = 240,
) {
  let snapshot: ThreadAvatarPreferenceSnapshot = {
    config: clampThreadAvatarConfig(DEFAULT_THREAD_AVATAR_CONFIG),
    saving: false,
    error: null,
    hydrated: false,
  };
  const listeners = new Set<() => void>();
  let hydration: Promise<void> | null = null;
  let writing: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let editsBeforeHydration: Partial<ThreadAvatarConfig> = {};
  let revision = 0;
  let dirty = false;

  const publish = (patch: Partial<ThreadAvatarPreferenceSnapshot>) => {
    snapshot = {...snapshot, ...patch};
    listeners.forEach(listener => listener());
  };

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const schedule = () => {
    clearTimer();
    timer = setTimeout(() => {
      timer = null;
      void flush();
    }, debounceMs);
  };

  const hydrate = (): Promise<void> => {
    if (snapshot.hydrated) {
      return Promise.resolve();
    }
    if (hydration) {
      return hydration;
    }
    hydration = (async () => {
      try {
        const raw = await storage.getItem(THREAD_AVATAR_STORAGE_KEY);
        let saved: Partial<ThreadAvatarConfig> | null = null;
        let error: string | null = null;
        try {
          saved = raw ? JSON.parse(raw) : null;
        } catch {
          // Malformed data is recoverable by choosing/resetting an appearance.
          error =
            'Could not load your saved appearance. Choose a look to replace it.';
        }
        const config = clampThreadAvatarConfig({
          ...clampThreadAvatarConfig(saved),
          ...editsBeforeHydration,
        });
        editsBeforeHydration = {};
        publish({config, hydrated: true, saving: dirty, error});
        if (dirty) {
          schedule();
        }
      } catch {
        // Keep the read retryable; never replace unread settings with defaults.
        publish({
          saving: false,
          error: 'Could not load your appearance. Try again.',
        });
      }
    })().finally(() => {
      hydration = null;
    });
    return hydration;
  };

  const flush = async (): Promise<void> => {
    clearTimer();
    await hydrate();
    clearTimer();
    if (!snapshot.hydrated) {
      return;
    }
    if (writing) {
      return writing;
    }
    if (!dirty) {
      return;
    }
    writing = (async () => {
      while (dirty) {
        const config = snapshot.config;
        const writingRevision = revision;
        dirty = false;
        publish({saving: true, error: null});
        try {
          await storage.setItem(
            THREAD_AVATAR_STORAGE_KEY,
            JSON.stringify(config),
          );
        } catch {
          dirty = true;
          publish({
            saving: false,
            error:
              'Could not save your appearance. Your changes are still here; try again.',
          });
          return;
        }
        // Coalesce everything received while this write was in flight.
        dirty = revision !== writingRevision;
      }
      publish({saving: false, error: null});
    })();
    try {
      await writing;
    } finally {
      writing = null;
    }
  };

  const updateConfig = (patch: Partial<ThreadAvatarConfig>) => {
    if (!snapshot.hydrated) {
      // Retain only explicit edits, not the temporary defaults shown on mount.
      editsBeforeHydration = {...editsBeforeHydration, ...patch};
    }
    revision += 1;
    dirty = true;
    publish({
      config: clampThreadAvatarConfig({...snapshot.config, ...patch}),
      saving: true,
    });
    if (snapshot.hydrated) {
      schedule();
    } else {
      void hydrate();
    }
  };

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    hydrate,
    updateConfig,
    resetConfig: () =>
      updateConfig(clampThreadAvatarConfig(DEFAULT_THREAD_AVATAR_CONFIG)),
    flush,
  };
}

export const threadAvatarPreferences = createThreadAvatarPreferences();

export function useThreadAvatarConfig() {
  const snapshot = useSyncExternalStore(
    threadAvatarPreferences.subscribe,
    threadAvatarPreferences.getSnapshot,
    threadAvatarPreferences.getSnapshot,
  );
  useEffect(() => {
    void threadAvatarPreferences.hydrate();
  }, []);
  return {
    config: snapshot.config,
    saving: snapshot.saving,
    error: snapshot.error,
    updateConfig: threadAvatarPreferences.updateConfig,
    resetConfig: threadAvatarPreferences.resetConfig,
  };
}

export function hasCustomAvatarConfig(
  override?: Partial<ThreadAvatarConfig> | null,
): boolean {
  return Boolean(
    override &&
      typeof override === 'object' &&
      !Array.isArray(override) &&
      Object.values(override).some(value => value !== undefined),
  );
}

/**
 * Safely merges a global ThreadAvatarConfig with an optional per-Pal override
 * through clampThreadAvatarConfig so malformed or partial overrides never crash.
 */
export function resolveThreadAvatarConfig(
  globalConfig: ThreadAvatarConfig,
  override?: Partial<ThreadAvatarConfig> | null,
): ResolvedThreadAvatarConfig {
  const base = clampThreadAvatarConfig(globalConfig);
  if (!override || typeof override !== 'object' || Array.isArray(override)) {
    return base;
  }

  const definedOverride: Partial<ThreadAvatarConfig> = {};
  for (const [key, value] of Object.entries(override)) {
    if (value !== undefined) {
      (definedOverride as Record<string, unknown>)[key] = value;
    }
  }

  const geometryPreset =
    definedOverride.geometryPreset &&
    typeof definedOverride.geometryPreset === 'object' &&
    !Array.isArray(definedOverride.geometryPreset)
      ? {
          p:
            definedOverride.geometryPreset.p !== undefined
              ? definedOverride.geometryPreset.p
              : base.geometryPreset.p,
          q:
            definedOverride.geometryPreset.q !== undefined
              ? definedOverride.geometryPreset.q
              : base.geometryPreset.q,
        }
      : base.geometryPreset;

  return clampThreadAvatarConfig({
    ...base,
    ...definedOverride,
    geometryPreset,
  });
}

/**
 * Shared resolver hook that merges the global workspace ThreadAvatarConfig
 * with an optional per-Pal override.
 */
export function useResolvedThreadAvatarConfig(
  override?: Partial<ThreadAvatarConfig> | null,
) {
  const global = useThreadAvatarConfig();
  const hasCustomConfig = hasCustomAvatarConfig(override);
  const config = useMemo(
    () => resolveThreadAvatarConfig(global.config, override),
    [global.config, override],
  );
  return {
    ...global,
    config,
    globalConfig: global.config,
    hasCustomConfig,
  };
}
