import {
  MeetingRepository,
  MAX_SAVED_MEETINGS,
  createMeetingFileIndexStorage,
} from '../meetingFiles';
import {Buffer} from 'buffer';

function fixture() {
  const files = new Map<string, string>();
  const values = new Map<string, string>();
  const directories = new Set<string>();
  const fs = {
    mkdir: jest.fn(async (path: string) => {
      directories.add(path);
    }),
    writeFile: jest.fn(async (path: string, text: string) => {
      files.set(path, text);
    }),
    readFile: jest.fn(async (path: string) => {
      if (!files.has(path)) {
        throw new Error('Missing file');
      }
      return files.get(path)!;
    }),
    unlink: jest.fn(async (path: string) => {
      for (const key of files.keys()) {
        if (key === path || key.startsWith(`${path}/`)) {
          files.delete(key);
        }
      }
    }),
    exists: jest.fn(
      async (path: string) => files.has(path) || directories.has(path),
    ),
  };
  const storage = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: jest.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
  };
  return {
    repository: new MeetingRepository({fs, storage, root: '/docs/meetings'}),
    fs,
    storage,
    files,
    values,
  };
}

it('saves transcript content in owned files and reloads a small metadata index', async () => {
  const f = fixture();
  const capture = await f.repository.create('Weekly review');
  await f.repository.setAudio(
    capture.id,
    ['/docs/meetings/' + capture.id + '/one.wav'],
    1200,
  );
  await f.repository.saveTranscript(capture.id, 'An editable transcript.');
  const index = JSON.stringify([...f.values.values()]);
  expect(index).not.toContain('An editable transcript.');
  const saved = (await f.repository.list())[0];
  expect(saved.transcriptPath).toBeTruthy();
  expect(await f.repository.readTranscript(saved.id)).toBe(
    'An editable transcript.',
  );
});

it('does not replace a saved transcript when publishing its index fails', async () => {
  const f = fixture();
  const capture = await f.repository.create('Review');
  await f.repository.saveTranscript(capture.id, 'Original');
  f.storage.setItem.mockRejectedValueOnce(new Error('Storage full'));
  await expect(
    f.repository.saveTranscript(capture.id, 'Edited'),
  ).rejects.toThrow('Storage full');
  expect(await f.repository.readTranscript(capture.id)).toBe('Original');
});

it('serializes concurrent saves so both captures survive', async () => {
  const f = fixture();
  await Promise.all([f.repository.create('One'), f.repository.create('Two')]);
  expect((await f.repository.list()).map(item => item.title).sort()).toEqual([
    'One',
    'Two',
  ]);
});

it('rejects paths outside the owned capture directory', async () => {
  const f = fixture();
  const capture = await f.repository.create('Review');
  await expect(
    f.repository.setAudio(capture.id, ['/unowned/audio.wav'], 10),
  ).rejects.toThrow('owned');
});

it.each([
  '/..',
  '/.',
  '/../other.wav',
  '/%2e%2e/file.wav',
  '/sub\\..\\file.wav',
])(
  'rejects unsafe owned-looking suffix %s before any cleanup',
  async suffix => {
    const f = fixture();
    const capture = await f.repository.create('Review');
    await expect(
      f.repository.setAudio(capture.id, [capture.directory + suffix], 10),
    ).rejects.toThrow('owned');
    expect(f.fs.unlink).not.toHaveBeenCalled();
  },
);

it('makes deletion failures visible and keeps the index available for retry', async () => {
  const f = fixture();
  const capture = await f.repository.create('Review');
  f.fs.unlink.mockRejectedValueOnce(new Error('File busy'));
  await expect(f.repository.remove(capture.id)).rejects.toThrow('File busy');
  expect((await f.repository.list())[0].id).toBe(capture.id);
});

it('bounds history without silently discarding saved meetings', async () => {
  const f = fixture();
  for (let i = 0; i < MAX_SAVED_MEETINGS; i++) {
    await f.repository.create(`Meeting ${i}`);
  }
  await expect(f.repository.create('Too many')).rejects.toThrow('Delete');
  expect(await f.repository.list()).toHaveLength(MAX_SAVED_MEETINGS);
});

it('keeps the previously published disk index readable when a rename fails', async () => {
  const f = fixture();
  const fs = {
    ...f.fs,
    readdir: async (directory: string) =>
      Array.from(f.files.keys())
        .filter(path => path.startsWith(`${directory}/`))
        .map(path => path.slice(directory.length + 1)),
    moveFile: jest.fn(async (from: string, to: string) => {
      f.files.set(to, f.files.get(from)!);
      f.files.delete(from);
    }),
  };
  const storage = createMeetingFileIndexStorage('/docs/meetings', fs);
  await storage.setItem('ignored', 'previous index');
  fs.moveFile.mockRejectedValueOnce(new Error('Rename failed'));
  await expect(storage.setItem('ignored', 'unpublished index')).rejects.toThrow(
    'Rename failed',
  );
  expect(await storage.getItem('ignored')).toBe('previous index');
  expect(f.fs.mkdir).toHaveBeenCalledWith('/docs/meetings', {
    NSURLIsExcludedFromBackupKey: true,
  });
});

it('retires previous saved text files after publishing an edit', async () => {
  const f = fixture();
  const capture = await f.repository.create('Review');
  await f.repository.saveTranscript(capture.id, 'First version');
  await f.repository.saveTranscript(capture.id, 'Corrected version');
  expect([...f.files.values()]).toEqual(['Corrected version']);
});

it('recovers finalized recording chunks after restart and skips unfinished WAVs', async () => {
  const f = fixture();
  const capture = await f.repository.create('Interrupted recording');
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.write('WAVE', 8);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(16000, 24);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(32000, 40);
  const unfinished = Buffer.from(header);
  unfinished.writeUInt32LE(0, 40);
  Object.assign(f.fs, {
    readdir: async () => [
      'recording-001.wav',
      'recording-002.wav',
      'other.txt',
    ],
    stat: async () => ({size: 32044}),
    read: async (path: string) =>
      (path.endsWith('001.wav') ? header : unfinished).toString('base64'),
  });
  expect(await f.repository.recoverRecordings()).toBe(1);
  const recovered = (await f.repository.list())[0];
  expect(recovered.audioPaths).toEqual([
    `${capture.directory}/recording-001.wav`,
  ]);
  expect(recovered.durationMs).toBe(1000);
  expect(await f.repository.recoverRecordings()).toBe(0);
});

it('restores meeting text without audio and retains local recordings on remote deletion', async () => {
  const a = fixture(),
    b = fixture();
  const m = await a.repository.create('Sync meeting');
  await a.repository.setAudio(m.id, [m.directory + '/one.wav'], 2300);
  await a.repository.saveTranscript(m.id, 'Reviewed text');
  await a.repository.saveSummary(m.id, 'Summary');
  const data = await a.repository.syncSnapshot();
  expect(JSON.stringify(data)).not.toContain('one.wav');
  await b.repository.applySync('[]', data, () => {});
  expect(await b.repository.readTranscript(m.id)).toBe('Reviewed text');
  expect(await b.repository.readSummary(m.id)).toBe('Summary');
  expect((await b.repository.list())[0].audioPaths).toEqual([]);
  await a.repository.applySync(JSON.stringify(data), [], () => {});
  expect((await a.repository.list())[0].audioPaths).toEqual([
    m.directory + '/one.wav',
  ]);
  expect(await a.repository.syncSnapshot()).toEqual([]);
});
