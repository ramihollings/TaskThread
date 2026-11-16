import type {MessageType} from '../../utils/types';

const mockRecords = new Map<string, any>();
const mockDisk = new Map<string, any>();
let mockBatchFailure = false;
let mockSerial = 0;
const mockBatch = jest.fn(async (...records: any[]) => {
  const operations = records.map(record => ({
    record,
    kind: record._preparedState,
  }));
  // Watermelon clears prepared state before its adapter has committed.
  records.forEach(record => {
    record._preparedState = null;
  });
  if (mockBatchFailure) {
    throw new Error('SQLite storage full');
  }
  for (const {record, kind} of operations) {
    if (kind === 'destroyPermanently') {
      mockDisk.delete(record.id);
      mockRecords.delete(record.id);
    } else {
      mockDisk.set(record.id, {...record._raw});
      mockRecords.set(record.id, record);
    }
  }
});

function mockRecord(
  id: string,
  position: number,
  text: string,
  author = 'user',
) {
  const record: any = {
    id,
    _raw: {
      id,
      sessionId: 'chat-a',
      position,
      text,
      type: 'text',
      author,
      metadata: '{}',
      createdAt: position,
      _status: 'synced',
    },
    _preparedState: null,
    _isEditing: false,
    prepareDestroyPermanently() {
      if (this._preparedState) {
        throw new Error('Record has pending changes');
      }
      this._raw._status = 'deleted';
      this._preparedState = 'destroyPermanently';
      return this;
    },
  };
  for (const key of [
    'sessionId',
    'position',
    'text',
    'type',
    'author',
    'metadata',
    'createdAt',
  ]) {
    Object.defineProperty(record, key, {
      get: () => record._raw[key],
      set: value => {
        record._raw[key] = value;
      },
    });
  }
  return record;
}

jest.mock('../../database', () => ({
  database: {
    write: async (callback: () => Promise<unknown>) => callback(),
    batch: (...records: any[]) => mockBatch(...records),
    collections: {
      get: () => ({
        query: () => ({fetch: async () => [...mockRecords.values()]}),
        prepareCreate: (mutate: (record: any) => void) => {
          const record = mockRecord(`replacement-${++mockSerial}`, 0, '');
          record._preparedState = 'create';
          mutate(record);
          return record;
        },
      }),
    },
  },
}));
jest.unmock('../ChatSessionRepository');
const {chatSessionRepository} = jest.requireActual(
  '../ChatSessionRepository',
) as typeof import('../ChatSessionRepository');

const replacement: MessageType.Text = {
  id: '',
  type: 'text',
  text: 'Corrected question',
  author: {id: 'user', firstName: 'Sam'},
  createdAt: 1000,
  imageUris: ['file:///new.jpg'],
  metadata: {workspaceDocumentIds: ['doc-a']},
};

beforeEach(() => {
  mockBatchFailure = false;
  mockRecords.clear();
  mockDisk.clear();
  mockSerial = 0;
  for (const record of [
    mockRecord('old', 1, 'Older question'),
    mockRecord('old-reply', 2, 'Older answer', 'assistant'),
    mockRecord('target', 3, 'Original question'),
    mockRecord('reply', 4, 'Original answer', 'assistant'),
  ]) {
    mockRecords.set(record.id, record);
    mockDisk.set(record.id, {...record._raw});
  }
});

describe('atomic edited-message replacement', () => {
  it('commits a replacement and removes its old tail in one batch while retaining older history', async () => {
    const result = await chatSessionRepository.replaceMessageAndFollowing(
      'chat-a',
      'target',
      replacement,
    );
    expect(mockBatch).toHaveBeenCalledTimes(1);
    expect([...mockDisk.keys()]).toEqual([
      'old',
      'old-reply',
      result.message.id,
    ]);
    expect(mockDisk.get('old')?.text).toBe('Older question');
    const saved = mockDisk.get(result.message.id);
    expect(saved).toMatchObject({
      text: 'Corrected question',
      position: 3,
      author: 'user',
      sessionId: 'chat-a',
    });
    expect(JSON.parse(saved.metadata)).toMatchObject({
      imageUris: ['file:///new.jpg'],
      authorData: {firstName: 'Sam'},
      workspaceDocumentIds: ['doc-a'],
    });
    expect(result.removedIds.sort()).toEqual(['reply', 'target']);
  });

  it('preserves durable history and restores cached model state after a rejected batch, permitting retry', async () => {
    const before = [...mockDisk.entries()].map(([id, row]) => [id, {...row}]);
    mockBatchFailure = true;
    await expect(
      chatSessionRepository.replaceMessageAndFollowing(
        'chat-a',
        'target',
        replacement,
      ),
    ).rejects.toThrow('SQLite storage full');
    expect([...mockDisk.entries()]).toEqual(before);
    expect(mockRecords.get('target')._raw._status).toBe('synced');
    expect(mockRecords.get('reply')._raw._status).toBe('synced');
    expect(mockRecords.get('target')._preparedState).toBeNull();
    mockBatchFailure = false;
    await chatSessionRepository.replaceMessageAndFollowing(
      'chat-a',
      'target',
      replacement,
    );
    expect(
      [...mockDisk.values()].some(row => row.text === 'Corrected question'),
    ).toBe(true);
  });

  it('validates the pinned session and author before preparing any mutations', async () => {
    await expect(
      chatSessionRepository.replaceMessageAndFollowing(
        'different-chat',
        'target',
        replacement,
      ),
    ).rejects.toThrow();
    await expect(
      chatSessionRepository.replaceMessageAndFollowing(
        'chat-a',
        'reply',
        replacement,
      ),
    ).rejects.toThrow();
    expect(mockBatch).not.toHaveBeenCalled();
    expect(mockDisk.size).toBe(4);
    expect(mockRecords.get('target')._raw._status).toBe('synced');
  });

  it('rechecks cancellation/navigation immediately before preparing the batch', async () => {
    const guard = () => {
      throw new Error('Conversation changed');
    };
    await expect(
      chatSessionRepository.replaceMessageAndFollowing(
        'chat-a',
        'target',
        replacement,
        guard,
      ),
    ).rejects.toThrow('Conversation changed');
    expect(mockBatch).not.toHaveBeenCalled();
    expect(mockDisk.size).toBe(4);
    expect(mockRecords.get('target')._preparedState).toBeNull();
  });
});
