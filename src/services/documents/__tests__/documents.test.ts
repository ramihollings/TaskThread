import {DocumentRepository, type DocumentFiles} from '../repository';
import {chunkPages, formatDocumentContext, rankSources} from '../retrieval';
import type {DocumentSource} from '../types';
import {activeDocumentStages} from '../temporaryFiles';

jest.mock('../extraction', () => ({extractPages: jest.fn()}));

function setup() {
  const files = new Map<string, string>();
  const directories = new Set<string>();
  const fs: DocumentFiles = {
    exists: jest.fn(async path => files.has(path) || directories.has(path)),
    mkdir: jest.fn(async path => {
      directories.add(path);
      directories.add('/library');
    }),
    readdir: jest.fn(async path => [
      ...new Set(
        [...files.keys(), ...directories]
          .filter(item => item.startsWith(`${path}/`))
          .map(item => item.slice(path.length + 1).split('/')[0]),
      ),
    ]),
    readFile: jest.fn(async path => {
      if (!files.has(path)) {
        throw new Error('Missing file');
      }
      return files.get(path)!;
    }),
    writeFile: jest.fn(async (path, text) => {
      files.set(path, text);
    }),
    copyFile: jest.fn(async (from, to) => {
      files.set(to, files.get(from)!);
    }),
    moveFile: jest.fn(async (from, to) => {
      if (files.has(to)) {
        throw new Error('Already exists');
      }
      files.set(to, files.get(from)!);
      files.delete(from);
    }),
    unlink: jest.fn(async path => {
      for (const key of files.keys()) {
        if (key === path || key.startsWith(`${path}/`)) {
          files.delete(key);
        }
      }
      directories.delete(path);
    }),
    stat: jest.fn(async path => ({size: files.get(path)?.length ?? 0})),
  };
  const extract = jest.fn(async () => [
    {page: 1, text: 'Meeting budget is 250 dollars.'},
    {page: 2, text: 'The project deadline is Friday.'},
  ]);
  let id = 0;
  const create = () =>
    new DocumentRepository({
      fs,
      root: '/library',
      extract,
      copy: async (source, destination) => {
        await fs.copyFile(source, destination);
        return (await fs.stat(destination)).size;
      },
      newId: () => `doc-test-${++id}`,
      now: () => 12345,
    });
  files.set('/input.pdf', '%PDF-1.7 sample');
  return {repository: create(), create, fs, files, directories, extract};
}

describe('local document repository', () => {
  it('recovers abandoned pattern files without deleting a live attachment operation', async () => {
    const {repository, directories, files} = setup();
    directories.add('/library');
    directories.add('/library/attachment-live');
    directories.add('/library/attachment-abandoned');
    files.set('/library/attachment-live/original.pdf', 'live');
    files.set('/library/attachment-abandoned/original.pdf', 'abandoned');
    activeDocumentStages.add('attachment-live');
    try {
      await repository.list();
      expect(files.has('/library/attachment-live/original.pdf')).toBe(true);
      expect(files.has('/library/attachment-abandoned/original.pdf')).toBe(
        false,
      );
    } finally {
      activeDocumentStages.delete('attachment-live');
    }
  });
  it('provides an explicitly partial overview only for selected documents', async () => {
    const {repository} = setup();
    const record = await repository.importDocument({
      uri: '/input.pdf',
      name: 'Plan.pdf',
    });
    expect(await repository.getContext('overview', {mode: 'overview'})).toEqual(
      {text: '', sources: []},
    );
    const context = await repository.getContext('overview', {
      mode: 'overview',
      documentIds: [record.id],
      maxChars: 500,
    });
    expect(context.text).toContain('Partial overview');
    expect(context.text.length).toBeLessThanOrEqual(500);
    expect(context.sources.map(source => source.page)).toEqual([1, 2]);
  });
  it('imports real page text, persists provenance and returns only relevant bounded sources after reload', async () => {
    const {repository, create} = setup();
    const record = await repository.importDocument({
      uri: '/input.pdf',
      name: 'Plan.pdf',
    });
    expect(record).toMatchObject({kind: 'pdf', pageCount: 2, status: 'ready'});
    const reloaded = create();
    expect(await reloaded.list()).toHaveLength(1);
    const context = await reloaded.getContext('What is the project deadline?', {
      documentIds: [record.id],
      maxChars: 300,
    });
    expect(context.sources).toHaveLength(1);
    expect(context.sources[0]).toMatchObject({
      page: 2,
      documentId: record.id,
      text: 'The project deadline is Friday.',
    });
    expect(context.text.length).toBeLessThanOrEqual(300);
    expect(await reloaded.getContext('quantum astronomy')).toEqual({
      text: '',
      sources: [],
    });
  });
  it('never labels an image-only PDF as searchable', async () => {
    const {repository, extract} = setup();
    extract.mockResolvedValue([{page: 1, text: ''}]);
    const record = await repository.importDocument({
      uri: '/input.pdf',
      name: 'scan.pdf',
    });
    expect(record.status).toBe('no-text');
    expect(await repository.search('scan')).toEqual([]);
  });
  it('keeps the old index and removes staged source when publication fails', async () => {
    const {repository, fs, files} = setup();
    const first = await repository.importDocument({
      uri: '/input.pdf',
      name: 'first.pdf',
    });
    const move = fs.moveFile as jest.Mock;
    const original = move.getMockImplementation()!;
    move.mockImplementation(async (from: string, to: string) => {
      if (to.includes('/index-')) {
        throw new Error('Disk full');
      }
      return original(from, to);
    });
    await expect(
      repository.importDocument({uri: '/input.pdf', name: 'second.pdf'}),
    ).rejects.toThrow('Disk full');
    expect(await repository.list()).toEqual([first]);
    expect([...files.keys()].some(path => path.includes('doc-test-2/'))).toBe(
      false,
    );
  });
  it('serializes concurrent imports without losing either record', async () => {
    const {repository} = setup();
    await Promise.all([
      repository.importDocument({uri: '/input.pdf', name: 'one.pdf'}),
      repository.importDocument({uri: '/input.pdf', name: 'two.pdf'}),
    ]);
    expect((await repository.list()).map(item => item.title).sort()).toEqual([
      'one.pdf',
      'two.pdf',
    ]);
  });
  it('cancels extraction before publication and cleans up original files', async () => {
    const {repository, extract, files} = setup();
    const operation = new AbortController();
    extract.mockImplementation(async () => {
      operation.abort();
      return [{page: 1, text: 'partial'}];
    });
    await expect(
      repository.importDocument(
        {uri: '/input.pdf', name: 'cancel.pdf'},
        {signal: operation.signal},
      ),
    ).rejects.toThrow('cancelled');
    expect(await repository.list()).toEqual([]);
    expect([...files.keys()].some(path => path.includes('/doc-'))).toBe(false);
  });
  it('retains a deletion tombstone and retries files that could not be removed', async () => {
    const {repository, create, fs, files} = setup();
    const record = await repository.importDocument({
      uri: '/input.pdf',
      name: 'private.pdf',
    });
    const unlink = fs.unlink as jest.Mock;
    const original = unlink.getMockImplementation()!;
    unlink.mockImplementation(async path => {
      if (path.endsWith(record.id)) {
        throw new Error('Locked');
      }
      return original(path);
    });
    await expect(repository.remove(record.id)).rejects.toThrow('remain');
    expect(await repository.list()).toEqual([]);
    expect(files.has(`/library/${record.id}/original.pdf`)).toBe(true);
    unlink.mockImplementation(original);
    expect(await create().list()).toEqual([]);
    expect(files.has(`/library/${record.id}/original.pdf`)).toBe(false);
  });
  it('does not read/delete a path injected through corrupted metadata', async () => {
    const {repository, files, fs} = setup();
    await repository.importDocument({uri: '/input.pdf', name: 'normal.pdf'});
    const path = [...files.keys()].find(key => /index-\d+\.json$/.test(key))!;
    const index = JSON.parse(files.get(path)!);
    index.documents[0].id = '../secret';
    files.set(path, JSON.stringify(index));
    await expect(repository.list()).rejects.toThrow('identifier');
    expect(fs.unlink).not.toHaveBeenCalledWith('/secret');
  });
  it('refuses remote source URLs and oversized imports before copying', async () => {
    const {repository, fs} = setup();
    await expect(
      repository.importDocument({
        uri: 'https://host/private.pdf',
        name: 'x.pdf',
      }),
    ).rejects.toThrow('selected on this device');
    await expect(
      repository.importDocument({
        uri: '/input.pdf',
        name: 'x.pdf',
        size: 21 * 1024 * 1024,
      }),
    ).rejects.toThrow('20 MiB');
    expect(fs.copyFile).not.toHaveBeenCalled();
  });
  it('cleans incomplete imports only after validating the authoritative index', async () => {
    const {repository, directories, files} = setup();
    directories.add('/library');
    directories.add('/library/doc-interrupted');
    files.set('/library/doc-interrupted/original.pdf', 'partial');
    await repository.list();
    expect(files.has('/library/doc-interrupted/original.pdf')).toBe(false);
  });
  it('reads index once and loads 20 documents with bounded concurrency on cold search, then serves warm searches and overviews from cache with 0 reads and 0 re-chunking', async () => {
    const retrieval = require('../retrieval');
    const chunkSpy = jest.spyOn(retrieval, 'chunkPages');
    try {
      const {files, directories, fs, extract} = setup();
      let activeReads = 0;
      let maxActiveReads = 0;
      const baseReadFile = fs.readFile as jest.Mock;
      const baseImpl = baseReadFile.getMockImplementation()!;
      baseReadFile.mockImplementation(async (path: string, enc: 'utf8') => {
        if (path.endsWith('/content.json')) {
          activeReads += 1;
          maxActiveReads = Math.max(maxActiveReads, activeReads);
          await new Promise<void>(resolve => setImmediate(resolve));
          activeReads -= 1;
        }
        return baseImpl(path, enc);
      });
      let seq = 0;
      const makeRepo = () =>
        new DocumentRepository({
          fs,
          root: '/library',
          extract,
          copy: async (source, destination) => {
            await fs.copyFile(source, destination);
            return (await fs.stat(destination)).size;
          },
          newId: () => `doc-perf-${String(++seq).padStart(2, '0')}`,
          now: () => 12345 + seq,
          readConcurrency: 5,
        });
      const writer = makeRepo();
      const docIds: string[] = [];
      for (let i = 1; i <= 20; i += 1) {
        extract.mockResolvedValueOnce([
          {page: 1, text: `Document ${i} introduction text.`},
          {page: 2, text: `Document ${i} quarterly milestone deadline ${i}.`},
        ]);
        const record = await writer.importDocument({
          uri: '/input.pdf',
          name: `Doc-${i}.pdf`,
        });
        docIds.push(record.id);
        // New imports omit redundant chunks from content.json.
        const stored = JSON.parse(
          files.get(`/library/${record.id}/content.json`)!,
        );
        expect(stored.pages).toHaveLength(2);
        expect(stored.chunks).toBeUndefined();
      }
      // Fresh repository instance for a true cold-cache search.
      const reader = makeRepo();
      baseReadFile.mockClear();
      chunkSpy.mockClear();
      activeReads = 0;
      maxActiveReads = 0;

      const coldSearch = await reader.search('quarterly milestone deadline', {
        documentIds: docIds,
        limit: 6,
      });
      const coldReads = baseReadFile.mock.calls.map(call => call[0] as string);
      const coldIndexReads = coldReads.filter(p =>
        /\/index-\d+\.json$/.test(p),
      );
      const coldContentReads = coldReads.filter(p =>
        p.endsWith('/content.json'),
      );
      expect(coldIndexReads).toHaveLength(1);
      expect(coldContentReads).toHaveLength(20);
      expect(maxActiveReads).toBeGreaterThan(1);
      expect(maxActiveReads).toBeLessThanOrEqual(5);
      expect(chunkSpy).toHaveBeenCalledTimes(20);
      expect(coldSearch).toHaveLength(6);

      // Warm repeat search: 0 disk reads, 0 chunkPages calls, exact output parity.
      baseReadFile.mockClear();
      chunkSpy.mockClear();
      const warmSearch = await reader.search('quarterly milestone deadline', {
        documentIds: docIds,
        limit: 6,
      });
      expect(baseReadFile).not.toHaveBeenCalled();
      expect(chunkSpy).not.toHaveBeenCalled();
      expect(warmSearch).toEqual(coldSearch);

      // Warm overview fallback: 0 disk reads, 0 chunkPages calls.
      const warmOverview = await reader.getContext('summarize', {
        documentIds: docIds,
        limit: 6,
        maxChars: 4000,
        mode: 'overview',
      });
      expect(baseReadFile).not.toHaveBeenCalled();
      expect(chunkSpy).not.toHaveBeenCalled();
      expect(warmOverview.text).toContain('Partial overview');
      expect(warmOverview.sources.length).toBeGreaterThan(0);

      // Cold overview on another fresh repository must return byte-for-byte identical output.
      const coldOverviewRepo = makeRepo();
      const coldOverview = await coldOverviewRepo.getContext('summarize', {
        documentIds: docIds,
        limit: 6,
        maxChars: 4000,
        mode: 'overview',
      });
      expect(warmOverview).toEqual(coldOverview);
      expect(directories.has('/library')).toBe(true);
    } finally {
      chunkSpy.mockRestore();
    }
  });
  it('parses legacy content.json with stored chunks while ignoring tampered chunk provenance, rejects tampered pages, and evicts deleted docs from cache', async () => {
    const {repository, create, files} = setup();
    const record = await repository.importDocument({
      uri: '/input.pdf',
      name: 'Plan.pdf',
    });
    const contentPath = `/library/${record.id}/content.json`;
    // Simulate legacy content.json containing both pages and forged chunks.
    files.set(
      contentPath,
      JSON.stringify({
        pages: [
          {page: 1, text: 'Meeting budget is 250 dollars.'},
          {page: 2, text: 'The project deadline is Friday.'},
        ],
        chunks: [{page: 99, chunkId: 'forged', text: 'Forged chunk'}],
      }),
    );
    const loaded = await create().read(record.id);
    expect(loaded.chunks.every(chunk => chunk.chunkId !== 'forged')).toBe(true);
    expect(loaded.chunks[1]).toMatchObject({
      page: 2,
      text: 'The project deadline is Friday.',
    });

    // Tampering with pages on disk still triggers validation error on cold read.
    files.set(
      contentPath,
      JSON.stringify({
        pages: [{page: 1, text: 'Only one page instead of two.'}],
      }),
    );
    await expect(create().read(record.id)).rejects.toThrow(
      'Saved document text is invalid',
    );

    // Restore valid content, warm the cache, then delete and verify immediate eviction.
    files.set(
      contentPath,
      JSON.stringify({
        pages: [
          {page: 1, text: 'Meeting budget is 250 dollars.'},
          {page: 2, text: 'The project deadline is Friday.'},
        ],
      }),
    );
    const warm = await repository.search('deadline');
    expect(warm).toHaveLength(1);
    await repository.remove(record.id);
    await expect(repository.read(record.id)).rejects.toThrow(
      'no longer in the library',
    );
    expect(await repository.search('deadline')).toEqual([]);
  });
  it('enforces the in-memory LRU byte cap by evicting least-recently-used documents', async () => {
    const {fs, extract} = setup();
    let seq = 0;
    const repo = new DocumentRepository({
      fs,
      root: '/library',
      extract,
      copy: async (source, destination) => {
        await fs.copyFile(source, destination);
        return (await fs.stat(destination)).size;
      },
      newId: () => `doc-lru-${++seq}`,
      now: () => 50000 + seq,
      // Enough for ~1 document (~240 bytes) but not 2 documents (~480 bytes).
      maxCacheBytes: 320,
    });
    extract.mockResolvedValueOnce([{page: 1, text: 'a'.repeat(60)}]);
    const first = await repo.importDocument({uri: '/input.pdf', name: 'a.pdf'});
    extract.mockResolvedValueOnce([{page: 1, text: 'b'.repeat(60)}]);
    const second = await repo.importDocument({
      uri: '/input.pdf',
      name: 'b.pdf',
    });

    const readFileMock = fs.readFile as jest.Mock;
    readFileMock.mockClear();

    await repo.read(first.id);
    await repo.read(second.id); // Evicts `first` due to maxCacheBytes.
    readFileMock.mockClear();

    // `second` is still cached (0 content reads).
    await repo.read(second.id);
    expect(
      readFileMock.mock.calls.filter(c =>
        (c[0] as string).endsWith('/content.json'),
      ),
    ).toHaveLength(0);

    // `first` was evicted, so reading it requires 1 content.json disk read.
    await repo.read(first.id);
    expect(
      readFileMock.mock.calls.filter(c =>
        (c[0] as string).endsWith('/content.json'),
      ),
    ).toHaveLength(1);
  });
});

describe('source extraction and local ranking', () => {
  it('chunks long documents without crossing page boundaries or losing text', () => {
    const pages = [
      {page: 1, text: 'a'.repeat(3000)},
      {page: 2, text: 'Second page'},
    ];
    const chunks = chunkPages(pages);
    expect(chunks.every(chunk => chunk.text.length <= 1400)).toBe(true);
    expect(chunks.filter(chunk => chunk.page === 1)).toHaveLength(3);
    expect(chunks.at(-1)).toMatchObject({page: 2, text: 'Second page'});
    expect(new Set(chunks.map(chunk => chunk.chunkId)).size).toBe(
      chunks.length,
    );
  });
  it('requires textual evidence and keeps all returned citations inside the budget', () => {
    const source: DocumentSource = {
      documentId: 'doc-test',
      title: 'Budget.pdf',
      page: 7,
      chunkId: 'p7-c1',
      text: 'Deadline is Friday. '.repeat(100),
    };
    expect(rankSources('budget', [source])).toEqual([]);
    const result = formatDocumentContext(rankSources('Friday', [source]), 250);
    expect(result.text.length).toBeLessThanOrEqual(250);
    expect(result.sources[0].text.length).toBeLessThan(source.text.length);
    expect(result.text).toContain(result.sources[0].text);
    expect(formatDocumentContext([source], 0)).toEqual({text: '', sources: []});
  });
});
