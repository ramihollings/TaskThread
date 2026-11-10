import {Database} from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';
import schema from './schema';
import migrations from './migrations';
import {
  getDatabaseSetupError,
  isDatabaseDegraded,
  recordDatabaseSetupError,
  resetDatabaseToFresh,
  __resetDatabaseHealthForTests,
} from './setupHealth';
import {
  ChatSession,
  Message,
  CompletionSetting,
  GlobalSetting,
  CachedPal,
  UserLibrary,
  SyncStatus,
  LocalPal,
  Memory,
} from './models';

// Setup-failure health state and the fresh-DB fallback live in
// ./setupHealth (re-exported here so the public surface is unchanged).
// See that module for the semantics: one fresh-DB recovery attempt on
// setup error, memory layer off when no recovery is possible.
export {
  getDatabaseSetupError,
  isDatabaseDegraded,
  resetDatabaseToFresh,
  __resetDatabaseHealthForTests,
};

/**
 * Adapter setup-failure handler: record the error and attempt the
 * fresh-DB recovery once (see ./setupHealth). Safe to call repeatedly;
 * never throws.
 */
export function handleDatabaseSetupError(error: unknown): void {
  recordDatabaseSetupError(error, () => resetDatabaseToFresh(adapter));
}

const adapter = new SQLiteAdapter({
  schema,
  migrations,
  dbName: 'taskthread',
  jsi: true, // enable JSI for better performance if available
  onSetUpError: handleDatabaseSetupError,
});

export const database = new Database({
  adapter,
  modelClasses: [
    ChatSession,
    Message,
    CompletionSetting,
    GlobalSetting,
    CachedPal,
    UserLibrary,
    SyncStatus,
    LocalPal,
    Memory,
  ],
});

export {
  ChatSession,
  Message,
  CompletionSetting,
  GlobalSetting,
  CachedPal,
  UserLibrary,
  SyncStatus,
  LocalPal,
  Memory,
};
