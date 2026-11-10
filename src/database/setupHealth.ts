/**
 * Health state for the WatermelonDB setup / migration path.
 *
 * Kept in its own module — not in `index.ts` — for two reasons:
 * - The memory layer reads it without importing the whole database
 *   module (and its model graph).
 * - Jest's global setup (`jest/setup.ts`) mocks the `src/database`
 *   directory module with only `{database}`; a health flag living in
 *   `index.ts` would be invisible (undefined) to every test that
 *   imports the database through the mock, including MemoryStore.
 *   This module is never mocked, so the flag is real everywhere.
 *
 * Behaviour: the adapter runs schema setup / migration lazily on first
 * use. A failure used to be only logged, leaving the database broken
 * for the life of the process. Now the failure is recorded and one
 * fresh-DB recovery is attempted (`unsafeResetDatabase`: drop all
 * tables, re-run migrations). If the recovery succeeds the flag lifts
 * and the database is usable again (stored chats/pals are gone — the
 * price of a corrupt DB file). If no recovery is possible the flag
 * stays set and the memory layer degrades to off (see
 * MemoryStore.loadMemories) instead of retrying a dead database.
 */
let setupError: Error | null = null;
let recoveryAttempted = false;

/** True when DB setup/migration failed and no fresh DB could be created. */
export function isDatabaseDegraded(): boolean {
  return setupError !== null;
}

/** The setup/migration error, if one was recorded. */
export function getDatabaseSetupError(): Error | null {
  return setupError;
}

/**
 * Delete-and-recreate fallback: drop all tables and re-run migrations on
 * the given adapter. Returns true when a reset ran, false when the
 * adapter offers no reset (e.g. the Jest SQLiteAdapter mock). Never
 * swallows a reset failure — callers decide.
 */
export async function resetDatabaseToFresh(
  targetAdapter: unknown,
): Promise<boolean> {
  const resettable = targetAdapter as {
    unsafeResetDatabase?: () => Promise<void>;
  };
  if (typeof resettable?.unsafeResetDatabase !== 'function') {
    return false;
  }
  await resettable.unsafeResetDatabase();
  return true;
}

/**
 * Record a setup/migration failure and attempt the fresh-DB recovery
 * exactly once. `attemptReset` returns true when a fresh DB was
 * created. Safe to call repeatedly; never throws.
 */
export function recordDatabaseSetupError(
  error: unknown,
  attemptReset: () => Promise<boolean>,
): void {
  const err = error instanceof Error ? error : new Error(String(error));
  console.error('Database setup error:', err);
  if (setupError === null) {
    setupError = err;
  }
  if (recoveryAttempted) {
    return;
  }
  recoveryAttempted = true;
  void attemptReset()
    .then(reset => {
      if (reset) {
        setupError = null;
      }
    })
    .catch(resetError => {
      console.error(
        'Database recovery failed; memory layer stays off:',
        resetError,
      );
    });
}

/** Test-only reset of the module-level health state. */
export function __resetDatabaseHealthForTests(): void {
  setupError = null;
  recoveryAttempted = false;
}
