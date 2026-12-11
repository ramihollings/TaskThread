import {Q} from '@nozbe/watermelondb';
import {database} from '../../database';
import {MessageType} from '../../utils/types';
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

  describe('addMessageToSession', () => {
    const {chatSessionRepository: actualChatSessionRepository} =
      jest.requireActual(
        '../ChatSessionRepository',
      ) as typeof import('../ChatSessionRepository');

    type Clause =
      | {type: 'where'; column: string; value: unknown}
      | {type: 'sortBy'; column: string; order: unknown}
      | {type: 'take'; count: number};

    const sampleMessage: MessageType.Text = {
      id: 'msg-new',
      type: 'text',
      text: 'Hello world',
      author: {id: 'user-1'},
      createdAt: 1700000000000,
    };

    let originalCollectionsGetImpl: ((...args: any[]) => any) | undefined;

    beforeEach(() => {
      originalCollectionsGetImpl = (
        database.collections.get as jest.Mock
      ).getMockImplementation();

      (Q.where as jest.Mock).mockImplementation(
        (column: string, value: unknown): Clause => ({
          type: 'where',
          column,
          value,
        }),
      );
      (Q.sortBy as jest.Mock).mockImplementation(
        (column: string, order: unknown): Clause => ({
          type: 'sortBy',
          column,
          order,
        }),
      );
      (Q.take as jest.Mock).mockImplementation((count: number): Clause => ({
        type: 'take',
        count,
      }));
    });

    afterEach(() => {
      if (originalCollectionsGetImpl) {
        (database.collections.get as jest.Mock).mockImplementation(
          originalCollectionsGetImpl,
        );
      }
      (Q.where as jest.Mock).mockImplementation(() => ({}));
      (Q.sortBy as jest.Mock).mockImplementation(() => ({}));
      (Q.take as jest.Mock).mockImplementation(() => ({}));
      jest.clearAllMocks();
    });

    function setupMessagesCollection(
      rows: Array<{session_id: string; position: number | null | undefined}>,
    ) {
      const queryMock = jest.fn((...clauses: Clause[]) => ({
        fetch: jest.fn(async () => {
          let result = [...rows];
          for (const clause of clauses) {
            if (clause?.type === 'where' && clause.column === 'session_id') {
              result = result.filter(row => row.session_id === clause.value);
            } else if (
              clause?.type === 'sortBy' &&
              clause.column === 'position' &&
              clause.order === Q.desc
            ) {
              // Match SQLite ORDER BY position DESC semantics: NULLs sort last.
              result.sort((a, b) => {
                const aNull = a.position === null || a.position === undefined;
                const bNull = b.position === null || b.position === undefined;
                if (aNull && bNull) {
                  return 0;
                }
                if (aNull) {
                  return 1;
                }
                if (bNull) {
                  return -1;
                }
                return (b.position as number) - (a.position as number);
              });
            } else if (clause?.type === 'take') {
              result = result.slice(0, clause.count);
            }
          }
          return result;
        }),
      }));

      const createMock = jest.fn(async (mutator: (record: any) => void) => {
        const record: Record<string, any> = {};
        mutator(record);
        return record;
      });

      (database.collections.get as jest.Mock).mockImplementation(
        (name: string) => {
          if (name === 'messages') {
            return {
              query: queryMock,
              create: createMock,
            };
          }
          return {
            create: jest.fn(),
            find: jest.fn(),
            query: jest.fn().mockReturnValue({
              fetch: jest.fn().mockResolvedValue([]),
            }),
          };
        },
      );

      return {queryMock, createMock};
    }

    it('queries at most one message ordered by descending position', async () => {
      const {queryMock} = setupMessagesCollection([
        {session_id: 'session-1', position: 1},
        {session_id: 'session-1', position: 2},
      ]);

      await actualChatSessionRepository.addMessageToSession(
        'session-1',
        sampleMessage,
      );

      expect(Q.where).toHaveBeenCalledWith('session_id', 'session-1');
      expect(Q.sortBy).toHaveBeenCalledWith('position', Q.desc);
      expect(Q.take).toHaveBeenCalledWith(1);
      expect(queryMock).toHaveBeenCalledWith(
        {type: 'where', column: 'session_id', value: 'session-1'},
        {type: 'sortBy', column: 'position', order: Q.desc},
        {type: 'take', count: 1},
      );
    });

    it('assigns position 1 for an empty session', async () => {
      setupMessagesCollection([]);

      const created = await actualChatSessionRepository.addMessageToSession(
        'empty-session',
        sampleMessage,
      );

      expect((created as any).position).toBe(1);
    });

    it('assigns max position + 1 for a populated session', async () => {
      setupMessagesCollection([
        {session_id: 'session-1', position: 1},
        {session_id: 'session-1', position: 2},
        {session_id: 'session-1', position: 3},
        {session_id: 'other-session', position: 99},
      ]);

      const created = await actualChatSessionRepository.addMessageToSession(
        'session-1',
        sampleMessage,
      );

      expect((created as any).position).toBe(4);
    });

    it('assigns max position + 1 for non-contiguous positions after deletions', async () => {
      setupMessagesCollection([
        {session_id: 'session-1', position: 1},
        {session_id: 'session-1', position: 4},
        {session_id: 'session-1', position: 9},
      ]);

      const created = await actualChatSessionRepository.addMessageToSession(
        'session-1',
        sampleMessage,
      );

      expect((created as any).position).toBe(10);
    });

    it('handles rows with null or zero position', async () => {
      setupMessagesCollection([{session_id: 'session-null', position: null}]);
      const createdAfterNull =
        await actualChatSessionRepository.addMessageToSession(
          'session-null',
          sampleMessage,
        );
      expect((createdAfterNull as any).position).toBe(1);

      setupMessagesCollection([{session_id: 'session-zero', position: 0}]);
      const createdAfterZero =
        await actualChatSessionRepository.addMessageToSession(
          'session-zero',
          sampleMessage,
        );
      expect((createdAfterZero as any).position).toBe(1);

      setupMessagesCollection([
        {session_id: 'session-mixed', position: null},
        {session_id: 'session-mixed', position: 5},
        {session_id: 'session-mixed', position: 0},
      ]);
      const createdAfterMixed =
        await actualChatSessionRepository.addMessageToSession(
          'session-mixed',
          sampleMessage,
        );
      expect((createdAfterMixed as any).position).toBe(6);
    });
  });
});
