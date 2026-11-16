const mockRecords = new Map<string, any>();
const mockBatch = jest.fn();
const mockCollection = {
  find: async (id: string) => {
    const storedRecord = mockRecords.get(id);
    if (!storedRecord) {
      throw new Error('Missing note');
    }
    return storedRecord;
  },
  query: () => ({fetch: async () => [...mockRecords.values()]}),
};
jest.mock('../../../database', () => ({
  database: {
    collections: {get: () => mockCollection},
    write: async (fn: () => Promise<void>) => fn(),
    batch: (...records: any[]) => mockBatch(...records),
  },
}));
import {WatermelonMemoryBackend} from '../MemoryRepository';

function record(id: string) {
  return {
    id,
    _raw: {
      id,
      title: 'Private',
      content: 'Project details',
      scope: 'project:alpha',
      links: '[]',
    },
    _preparedState: null as string | null,
    _isEditing: false,
    get title() {
      return this._raw.title;
    },
    set title(value: string) {
      this._raw.title = value;
    },
    get content() {
      return this._raw.content;
    },
    set content(value: string) {
      this._raw.content = value;
    },
    get scope() {
      return this._raw.scope;
    },
    set scope(value: string) {
      this._raw.scope = value;
    },
    prepareUpdate(fn: (draft: any) => void) {
      this._isEditing = true;
      fn(this);
      this._isEditing = false;
      this._preparedState = 'update';
      return this;
    },
    toMemoryRecord() {
      return {
        id,
        kind: 'fact',
        title: this.title,
        content: this.content,
        scope: this.scope,
        links: [],
        pinnedToIndex: false,
        createdAt: 1,
        updatedAt: 1,
      };
    },
  };
}
it('restores prepared cached scopes after an adapter transaction failure', async () => {
  mockRecords.clear();
  mockRecords.set('m1', record('m1'));
  const backend = new WatermelonMemoryBackend();
  const before = await backend.list();
  mockBatch.mockRejectedValueOnce(new Error('SQLite full'));
  await expect(
    backend.applyChanges([
      {op: 'update', id: 'm1', patch: {scope: 'global', content: 'Changed'}},
    ]),
  ).rejects.toThrow('SQLite full');
  expect(await backend.list()).toEqual(before);
  expect(mockRecords.get('m1')._preparedState).toBeNull();
});
