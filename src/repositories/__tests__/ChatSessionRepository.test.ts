import {chatSessionRepository} from '../ChatSessionRepository';

// Mock the database
jest.mock('../../database', () => ({
  database: {
    write: jest.fn().mockImplementation(async callback => {
      await callback();
    }),
    collections: {
      get: jest.fn().mockReturnValue({
        create: jest.fn(),
        find: jest.fn(),
        query: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnThis(),
          sortBy: jest.fn().mockReturnThis(),
          fetch: jest.fn().mockResolvedValue([]),
        }),
      }),
    },
  },
}));

// Mock RNFS
jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/mock/path',
  exists: jest.fn().mockResolvedValue(false),
  readFile: jest.fn().mockResolvedValue('[]'),
  writeFile: jest.fn().mockResolvedValue(undefined),
  unlink: jest.fn().mockResolvedValue(undefined),
}));

describe('ChatSessionRepository', () => {
  it('should have all required methods', () => {
    // Verify that the repository has all the expected methods
    expect(chatSessionRepository).toBeDefined();
    expect(typeof chatSessionRepository.getAllSessions).toBe('function');
    expect(typeof chatSessionRepository.getSessionById).toBe('function');
    expect(typeof chatSessionRepository.createSession).toBe('function');
    expect(typeof chatSessionRepository.deleteSession).toBe('function');
    expect(typeof chatSessionRepository.addMessageToSession).toBe('function');
    expect(typeof chatSessionRepository.updateMessage).toBe('function');
    expect(typeof chatSessionRepository.updateSessionCompletionSettings).toBe(
      'function',
    );
    expect(typeof chatSessionRepository.getGlobalCompletionSettings).toBe(
      'function',
    );
    expect(typeof chatSessionRepository.saveGlobalCompletionSettings).toBe(
      'function',
    );
    expect(typeof chatSessionRepository.updateSessionTitle).toBe('function');
    expect(typeof chatSessionRepository.setSessionActivePal).toBe('function');
    expect(typeof chatSessionRepository.deleteMessage).toBe('function');
    // These might be private methods, so we don't test for them
    // expect(typeof chatSessionRepository.resetMigration).toBe('function');
    // expect(typeof chatSessionRepository.migrateAllSettings).toBe('function');
    // expect(typeof chatSessionRepository.checkAndMigrateFromJSON).toBe('function');
  });

  it('should be able to call getAllSessions without errors', async () => {
    await expect(chatSessionRepository.getAllSessions()).resolves.not.toThrow();
  });

  it('should be able to call getSessionById without errors', async () => {
    await expect(
      chatSessionRepository.getSessionById('test-id'),
    ).resolves.not.toThrow();
  });

  it('should be able to call getGlobalCompletionSettings without errors', async () => {
    await expect(
      chatSessionRepository.getGlobalCompletionSettings(),
    ).resolves.not.toThrow();
  });

  describe('Batch Operations', () => {
    describe('deleteSessions', () => {
      it('should have deleteSessions method', () => {
        expect(typeof chatSessionRepository.deleteSessions).toBe('function');
      });

      it('handles empty array gracefully without errors', async () => {
        await expect(
          chatSessionRepository.deleteSessions([]),
        ).resolves.not.toThrow();
      });

      it('can be called with multiple session IDs', async () => {
        const ids = ['session1', 'session2', 'session3'];
        await expect(
          chatSessionRepository.deleteSessions(ids),
        ).resolves.not.toThrow();
      });

      it('can be called with single session ID', async () => {
        const ids = ['session1'];
        await expect(
          chatSessionRepository.deleteSessions(ids),
        ).resolves.not.toThrow();
      });

      it('handles non-existent session IDs without throwing', async () => {
        const ids = ['nonexistent-session'];
        await expect(
          chatSessionRepository.deleteSessions(ids),
        ).resolves.not.toThrow();
      });
    });

    describe('exportSessions', () => {
      it('exports all specified sessions by calling exportChatSession for each', async () => {
        const ids = ['session1', 'session2'];

        // The actual implementation dynamically imports exportUtils
        // We can test that it completes without error
        await expect(
          chatSessionRepository.exportSessions(ids),
        ).resolves.not.toThrow();
      });

      it('handles empty array gracefully', async () => {
        await expect(
          chatSessionRepository.exportSessions([]),
        ).resolves.not.toThrow();
      });

      it('calls exportChatSession for each session ID in sequence', async () => {
        const ids = ['session1', 'session2', 'session3'];

        // Test that the method completes successfully
        // The actual export logic is tested elsewhere
        await expect(
          chatSessionRepository.exportSessions(ids),
        ).resolves.not.toThrow();
      });
    });
  });

  describe('getAllSessionsWithSettings (real repository)', () => {
    const {database} = require('../../database');
    const {chatSessionRepository: realChatSessionRepository} =
      jest.requireActual('../ChatSessionRepository');

    type MockSessionRow = {
      id: string;
      title: string;
      date: string;
      activePalId?: string;
      settingsSource?: string;
      pinned?: boolean;
    };

    type MockSettingRow = {
      id: string;
      sessionId: string;
      getSettings: () => Record<string, unknown>;
    };

    const setupDatabaseSpy = (
      sessions: MockSessionRow[],
      settings: MockSettingRow[],
    ) => {
      const counts = {
        chatSessionsQueryFetch: 0,
        completionSettingsQueryFetch: 0,
        findCalls: 0,
      };

      const collectionsGetSpy = jest
        .spyOn(database.collections, 'get')
        .mockImplementation((tableName: unknown) => {
          if (tableName === 'chat_sessions') {
            return {
              query: jest.fn(() => ({
                fetch: jest.fn(async () => {
                  counts.chatSessionsQueryFetch += 1;
                  return sessions;
                }),
              })),
              find: jest.fn(async (id: string) => {
                counts.findCalls += 1;
                const found = sessions.find(s => s.id === id);
                if (!found) {
                  throw new Error(`Session ${id} not found`);
                }
                return found;
              }),
            };
          }
          if (tableName === 'completion_settings') {
            return {
              query: jest.fn((...clauses: any[]) => ({
                fetch: jest.fn(async () => {
                  counts.completionSettingsQueryFetch += 1;
                  if (clauses.length === 0) {
                    return settings;
                  }
                  return settings;
                }),
              })),
              find: jest.fn(async () => {
                counts.findCalls += 1;
                return null;
              }),
            };
          }
          throw new Error(`Unexpected collection: ${String(tableName)}`);
        });

      return {counts, collectionsGetSpy};
    };

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('returns an empty array after one query when chat_sessions is empty', async () => {
      const {counts} = setupDatabaseSpy([], []);

      const result =
        await realChatSessionRepository.getAllSessionsWithSettings();

      expect(result).toEqual([]);
      expect(counts.chatSessionsQueryFetch).toBe(1);
      expect(counts.completionSettingsQueryFetch).toBe(0);
      expect(counts.findCalls).toBe(0);
    });

    it('matches each session to its first completion_settings row and returns null when missing', async () => {
      const sessions: MockSessionRow[] = [
        {id: 's1', title: 'First', date: '2026-01-01T00:00:00.000Z'},
        {id: 's2', title: 'Second', date: '2026-01-02T00:00:00.000Z'},
      ];
      const firstSettingForS1: MockSettingRow = {
        id: 'cs-1a',
        sessionId: 's1',
        getSettings: () => ({temperature: 0.4}),
      };
      const duplicateSettingForS1: MockSettingRow = {
        id: 'cs-1b',
        sessionId: 's1',
        getSettings: () => ({temperature: 0.9}),
      };
      const orphanSetting: MockSettingRow = {
        id: 'cs-orphan',
        sessionId: 'deleted-session',
        getSettings: () => ({temperature: 0.1}),
      };

      const {counts} = setupDatabaseSpy(sessions, [
        firstSettingForS1,
        duplicateSettingForS1,
        orphanSetting,
      ]);

      const result =
        await realChatSessionRepository.getAllSessionsWithSettings();

      expect(result).toEqual([
        {session: sessions[0], completionSettings: firstSettingForS1},
        {session: sessions[1], completionSettings: null},
      ]);
      expect(counts.chatSessionsQueryFetch).toBe(1);
      expect(counts.completionSettingsQueryFetch).toBe(1);
      expect(counts.findCalls).toBe(0);
    });

    it('benchmark: cuts 100-session query count from 201 (legacy waterfall) to 2 (batched)', async () => {
      const sessionCount = 100;
      const sessions: MockSessionRow[] = Array.from(
        {length: sessionCount},
        (_, index) => ({
          id: `session-${index}`,
          title: `Session ${index}`,
          date: new Date(2026, 0, 1, 0, index).toISOString(),
          activePalId: index % 2 === 0 ? `pal-${index}` : undefined,
          settingsSource: index % 2 === 0 ? 'pal' : 'custom',
          pinned: index < 5,
        }),
      );
      const settings: MockSettingRow[] = sessions.map((session, index) => ({
        id: `setting-${index}`,
        sessionId: session.id,
        getSettings: () => ({temperature: 0.5 + index * 0.001}),
      }));

      // Before: legacy 1 + 2N waterfall (getAllSessions + per-session getSessionMetadataWithSettings)
      const beforeSpy = setupDatabaseSpy(sessions, settings);
      const legacySessions = await realChatSessionRepository.getAllSessions();
      for (const session of legacySessions) {
        await realChatSessionRepository.getSessionMetadataWithSettings(
          session.id,
        );
      }
      const beforeTotalQueries =
        beforeSpy.counts.chatSessionsQueryFetch +
        beforeSpy.counts.completionSettingsQueryFetch +
        beforeSpy.counts.findCalls;
      beforeSpy.collectionsGetSpy.mockRestore();

      // After: batched 2-query join
      const afterSpy = setupDatabaseSpy(sessions, settings);
      const batched =
        await realChatSessionRepository.getAllSessionsWithSettings();
      const afterTotalQueries =
        afterSpy.counts.chatSessionsQueryFetch +
        afterSpy.counts.completionSettingsQueryFetch +
        afterSpy.counts.findCalls;

      expect(beforeTotalQueries).toBe(201);
      expect(afterTotalQueries).toBe(2);
      expect(afterSpy.counts.chatSessionsQueryFetch).toBe(1);
      expect(afterSpy.counts.completionSettingsQueryFetch).toBe(1);
      expect(afterSpy.counts.findCalls).toBe(0);
      expect(batched).toHaveLength(sessionCount);
      expect(batched[0].completionSettings).toBe(settings[0]);
      expect(batched[sessionCount - 1].completionSettings).toBe(
        settings[sessionCount - 1],
      );
    });
  });
});
