import AsyncStorage from '@react-native-async-storage/async-storage';
import {saveDocuments} from '@react-native-documents/picker';
import {unlink} from '@dr.pogodin/react-native-fs';
import vault from '../../../specs/NativeKnowledgeVault';
import {indexedKeys, loadRows, patch, saveRows} from '../rows';
import {
  parseArchive,
  restoreArchive,
  saveArchive,
  openArchive,
} from '../backup';
import {interests} from '../../interests/store';
import {inbox} from '../../inbox/store';
import {personalScope} from '../../notebook/privateRecall';

jest.mock('../../../specs/NativeKnowledgeVault', () => ({
  __esModule: true,
  default: {
    commit: jest.fn(),
    page: jest.fn(),
    matches: jest.fn(),
    encryptArchive: jest.fn(),
    decryptArchive: jest.fn(),
  },
}));
jest.mock('@react-native-documents/picker', () => ({
  saveDocuments: jest.fn(async () => [{uri: 'content://archive'}]),
  pick: jest.fn(async () => [{uri: 'content://cloud/backup'}]),
  types: {allFiles: '*/*'},
}));
jest.mock('@dr.pogodin/react-native-fs', () => ({
  unlink: jest.fn(async () => {}),
}));

const native = jest.mocked(vault!);
const rows = new Map<string, Map<string, string>>();
const empty = {
  notes: [] as {text: string; id: string; updated: number}[],
  saved: [],
};
const note = {id: 'n', text: 'Ravens #birds', updated: 1};
const legacy = {...empty, notes: [note]};
const parse = (v: unknown) => v as typeof empty;
const read = () => loadRows('book', 'old', empty, parse);
beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  rows.clear();
  native.commit.mockImplementation(async raw => {
    for (const batch of JSON.parse(raw) as ReturnType<typeof patch>[]) {
      const section = rows.get(batch.section) ?? new Map();
      for (const key of batch.remove) section.delete(key);
      for (const [key, data] of batch.put) section.set(key, data);
      expect(section.size).toBe(batch.count);
      rows.set(batch.section, section);
    }
    return true;
  });
  native.page.mockImplementation(async (section, after) => {
    const list = [...(rows.get(section) ?? new Map())].map(([k, v], i) => [
      i + 1,
      k,
      v,
    ]);
    return JSON.stringify(list.slice(after, after + 500));
  });
});

it('retries interrupted migration without deleting the original or accepting an unverified copy', async () => {
  await AsyncStorage.setItem('old', JSON.stringify(legacy));
  native.commit.mockRejectedValueOnce(Error('disk'));
  await expect(read()).rejects.toThrow();
  expect(await AsyncStorage.getItem('old')).toBeTruthy();
  const real = native.page.getMockImplementation()!;
  native.page.mockImplementationOnce(real).mockRejectedValueOnce(Error('read'));
  await expect(read()).rejects.toThrow('read');
  rows.get('book')!.set('Note:n', JSON.stringify({...note, text: 'wrong'}));
  await expect(read()).rejects.toThrow('verification');
  expect(await AsyncStorage.getItem('old')).toBeTruthy();
  rows.get('book')!.set('Note:n', JSON.stringify(note));
  expect(await read()).toEqual(legacy);
  expect(await AsyncStorage.getItem('old')).toBeNull();
  expect(native.commit).toHaveBeenCalledTimes(2);
});

it('round trips 10,000 notes across pages and writes a single changed note', async () => {
  const data = {
    ...empty,
    notes: Array.from({length: 10000}, (_, i) => ({
      id: 'id-' + i,
      text: '📖 hello ' + i,
      updated: i,
    })),
  };
  await AsyncStorage.setItem('old', JSON.stringify(data));
  const loaded = await read();
  expect(loaded.notes.length).toBe(10000);
  expect(loaded.notes[9999].text).toBe('📖 hello 9999');
  const changed = {...loaded, notes: [...loaded.notes]};
  changed.notes[50] = {...changed.notes[50], text: 'new'};
  expect(patch('book', loaded, changed).put.map(x => x[0])).toEqual([
    'Note:id-50',
  ]);
  await saveRows('book', 'old', loaded, changed);
  expect((await read()).notes[50].text).toBe('new');
  await saveRows('book', 'old', changed, empty);
  expect(await read()).toEqual(empty);
});

it('uses a full scan when the native index is unavailable', async () => {
  native.matches.mockRejectedValueOnce(Error('No FTS'));
  expect(await indexedKeys('raven')).toBeUndefined();
  native.matches.mockResolvedValueOnce('["Note:n"]');
  expect(await indexedKeys('raven')).toEqual(new Set(['Note:n']));
});

const file = {
  ...legacy,
  format: 'task-thread.library.v1',
  reading: {
    marks: {},
    compact: true,
    copies: [
      {
        id: 'local:1',
        title: 'Offline',
        text: 'article',
        kind: 'Article',
        date: 4,
        source: 's',
      },
    ],
  },
};

it('checks a document provider backup without changing the library', async () => {
  native.decryptArchive.mockResolvedValueOnce(JSON.stringify(file));
  await expect(openArchive('fictional test password')).resolves.toEqual(file);
  expect(native.decryptArchive).toHaveBeenCalledWith(
    'content://cloud/backup',
    'fictional test password',
  );
  expect(native.commit).not.toHaveBeenCalled();
});

it('only hands an encrypted file to the picker and removes it on failure or cancellation', async () => {
  const path = '/cache/private archive.ttbackup';
  native.encryptArchive.mockResolvedValue(path);
  jest
    .mocked(saveDocuments)
    .mockResolvedValueOnce([
      {uri: 'content://cloud', error: 'full', name: null},
    ])
    .mockRejectedValueOnce({code: 'OPERATION_CANCELED'});
  await expect(saveArchive('fictional test password')).rejects.toThrow(
    'Not saved',
  );
  await expect(saveArchive('fictional test password')).rejects.toMatchObject({
    code: 'OPERATION_CANCELED',
  });
  expect(saveDocuments).toHaveBeenCalledWith({
    sourceUris: ['file:///cache/private%20archive.ttbackup'],
    fileName: expect.stringMatching(/^Task-Thread-.+\.ttbackup$/),
    mimeType: 'application/octet-stream',
  });
  expect(unlink).toHaveBeenCalledTimes(2);
  expect(unlink).toHaveBeenCalledWith(path);
});

it('rejects malformed archives and duplicate records before writing', () => {
  for (const unsafe of [
    {...file, autoImages: true},
    {...file, notes: [note, note]},
    {...file, reading: {...file.reading, marks: {'mail:id': {read: true}}}},
  ])
    expect(() => parseArchive(JSON.stringify(unsafe))).toThrow();
  expect(native.commit).not.toHaveBeenCalled();
});

it('restores both stores in one transaction only with sync off and an empty library', async () => {
  const data = parseArchive(JSON.stringify(file));
  await Promise.all([interests.load(), inbox.load()]);
  await expect(restoreArchive(data, () => false)).rejects.toThrow('sync');
  native.commit.mockRejectedValueOnce(Error('disk'));
  await expect(restoreArchive(data, () => true)).rejects.toThrow();
  expect(interests.data.notes).toHaveLength(0);
  expect(inbox.data.copies).toHaveLength(0);
  await restoreArchive(data, () => true);
  expect(JSON.parse(native.commit.mock.calls.at(-1)![0])).toHaveLength(2);
  expect(interests.data.notes).toEqual([note]);
  expect(inbox.data.copies).toEqual(file.reading.copies);
  expect(interests.data.autoImages).toBe(false);
  await expect(restoreArchive(data, () => true)).rejects.toThrow(
    'empty library',
  );
  native.encryptArchive.mockResolvedValueOnce('/cache/test');
  await saveArchive('fictional test password');
  const payload = JSON.parse(native.encryptArchive.mock.calls[0][0]);
  expect(payload).toEqual(file);
});

it('withholds uncertain and superseded notes from personal answers', () => {
  const notes = [note, {...note, id: 'b'}, {...note, id: 'c'}];
  const {items} = personalScope(
    {
      saved: [],
      notes,
      living: {
        questions: [],
        history: [
          {
            label: '#birds',
            action: 'replace',
            at: 3,
            from: {key: 'Note:n', updated: 1},
            to: {key: 'Note:b', updated: 1},
          },
          {
            label: '#birds',
            action: 'flag',
            at: 4,
            from: {key: 'Note:c', updated: 1},
          },
        ],
      },
    },
    {loaded: true, error: null, tasks: [], resources: []},
    [],
  );
  expect(items.map(i => i.key)).toEqual(['Note:b']);
});
