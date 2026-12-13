import {DocumentRepository, type DocumentFiles} from '../repository';
import {chunkPages, formatDocumentContext, rankSources} from '../retrieval';
import {
  MAX_DOCUMENTS,
  type DocumentRecord,
  type DocumentSource,
} from '../types';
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
  it('allows concurrent list, read, search, and getContext while importDocument is paused in extract', async () => {
    const {repository, extract} = setup();
    const existing = await repository.importDocument({
      uri: '/input.pdf',
      name: 'existing.pdf',
    });

    let releaseExtract!: () => void;
    let enteredExtract!: () => void;
    const extractEntered = new Promise<void>(resolve => {
      enteredExtract = resolve;
    });
    const extractGate = new Promise<void>(resolve => {
      releaseExtract = resolve;
    });
    extract.mockImplementationOnce(async () => {
      enteredExtract();
      await extractGate;
      return [{page: 1, text: 'Newly imported report.'}];
    });

    const importPromise = repository.importDocument({
      uri: '/input.pdf',
      name: 'slow.pdf',
    });
    await extractEntered;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () =>
          reject(new Error('Read paths stalled behind importDocument lock')),
        100,
      );
    });
    try {
      const [listed, content, searchResults, context] = await Promise.race([
        Promise.all([
          repository.list(),
          repository.read(existing.id),
          repository.search('deadline'),
          repository.getContext('What is the project deadline?', {
            documentIds: [existing.id],
          }),
        ]),
        timeout,
      ]);
      expect(listed.map(item => item.id)).toEqual([existing.id]);
      expect(content.pages).toHaveLength(2);
      expect(searchResults).toHaveLength(1);
      expect(context.sources).toHaveLength(1);
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
      releaseExtract();
    }

    const imported = await importPromise;
    expect(imported.title).toBe('slow.pdf');
    expect((await repository.list()).map(item => item.id)).toEqual([
      imported.id,
      existing.id,
    ]);
  });
  it('benchmarks concurrent list, read, and getContext latency during a simulated 250 ms import', async () => {
    const {repository, extract} = setup();
    const existing = await repository.importDocument({
      uri: '/input.pdf',
      name: 'existing.pdf',
    });
    const simulatedImportMs = 260;

    // Before (lock-bound baseline): read paths queue behind a 260 ms exclusive import.
    let serializedQueue: Promise<unknown> = Promise.resolve();
    const runExclusive = <T>(op: () => Promise<T>): Promise<T> => {
      const result = serializedQueue.then(op);
      serializedQueue = result.catch(() => {});
      return result;
    };
    const lockedImport = runExclusive(
      () =>
        new Promise<void>(resolve => setTimeout(resolve, simulatedImportMs)),
    );
    const measureMs = async (op: () => Promise<unknown>): Promise<number> => {
      const start = Date.now();
      await op();
      return Date.now() - start;
    };
    const [beforeListMs, beforeReadMs, beforeContextMs] = await Promise.all([
      measureMs(() => runExclusive(() => repository.list())),
      measureMs(async () => {
        await serializedQueue;
        return repository.read(existing.id);
      }),
      measureMs(() =>
        runExclusive(() =>
          repository.getContext('What is the project deadline?', {
            documentIds: [existing.id],
          }),
        ),
      ),
    ]);
    await lockedImport;
    expect(beforeListMs).toBeGreaterThanOrEqual(250);
    expect(beforeReadMs).toBeGreaterThanOrEqual(250);
    expect(beforeContextMs).toBeGreaterThanOrEqual(250);

    // After (staged outside lock): read paths complete immediately while extract runs for 260 ms.
    let extractStarted!: () => void;
    const started = new Promise<void>(resolve => {
      extractStarted = resolve;
    });
    extract.mockImplementationOnce(async () => {
      extractStarted();
      await new Promise<void>(resolve =>
        setTimeout(resolve, simulatedImportMs),
      );
      return [{page: 1, text: 'Delayed import content.'}];
    });
    const importPromise = repository.importDocument({
      uri: '/input.pdf',
      name: 'delayed.pdf',
    });
    await started;

    const [afterListMs, afterReadMs, afterContextMs] = await Promise.all([
      measureMs(() => repository.list()),
      measureMs(() => repository.read(existing.id)),
      measureMs(() =>
        repository.getContext('What is the project deadline?', {
          documentIds: [existing.id],
        }),
      ),
    ]);
    expect(afterListMs).toBeLessThan(20);
    expect(afterReadMs).toBeLessThan(20);
    expect(afterContextMs).toBeLessThan(20);
    await importPromise;
  });
  it('protects a live doc-* stage during concurrent list while still deleting orphaned doc-* folders', async () => {
    const {repository, directories, files, extract} = setup();
    directories.add('/library');
    directories.add('/library/doc-orphaned');
    files.set('/library/doc-orphaned/original.pdf', 'abandoned');

    let enteredExtract!: () => void;
    let releaseExtract!: () => void;
    const extractEntered = new Promise<void>(resolve => {
      enteredExtract = resolve;
    });
    const extractGate = new Promise<void>(resolve => {
      releaseExtract = resolve;
    });
    extract.mockImplementationOnce(async () => {
      enteredExtract();
      await extractGate;
      return [{page: 1, text: 'Live import text.'}];
    });

    const importPromise = repository.importDocument({
      uri: '/input.pdf',
      name: 'live.pdf',
    });
    await extractEntered;

    expect(activeDocumentStages.has('doc-test-1')).toBe(true);
    expect(await repository.list()).toEqual([]);
    expect(files.has('/library/doc-test-1/original.pdf')).toBe(true);
    expect(files.has('/library/doc-orphaned/original.pdf')).toBe(false);

    releaseExtract();
    const record = await importPromise;
    expect(record.id).toBe('doc-test-1');
    expect(activeDocumentStages.has('doc-test-1')).toBe(false);
    expect((await repository.list()).map(item => item.id)).toEqual([record.id]);
  });
  it('enforces MAX_DOCUMENTS inside the publish lock and cleans up the losing concurrent import', async () => {
    const {repository, directories, files, extract} = setup();
    directories.add('/library');
    const seeded: DocumentRecord[] = Array.from(
      {length: MAX_DOCUMENTS - 1},
      (_, index) => ({
        id: `doc-seed-${index + 1}`,
        title: `seed-${index + 1}.pdf`,
        kind: 'pdf',
        createdAt: 1000 + index,
        size: 16,
        pageCount: 1,
        charCount: 10,
        chunkCount: 1,
        status: 'ready',
      }),
    );
    files.set(
      '/library/index-1.json',
      JSON.stringify({version: 1, documents: seeded, trash: []}),
    );

    let enteredCount = 0;
    let bothEntered!: () => void;
    const allEntered = new Promise<void>(resolve => {
      bothEntered = resolve;
    });
    let releaseAll!: () => void;
    const gate = new Promise<void>(resolve => {
      releaseAll = resolve;
    });
    extract.mockImplementation(async () => {
      enteredCount += 1;
      if (enteredCount === 2) {
        bothEntered();
      }
      await gate;
      return [{page: 1, text: 'Concurrent quota test.'}];
    });

    const first = repository.importDocument({
      uri: '/input.pdf',
      name: 'first.pdf',
    });
    const second = repository.importDocument({
      uri: '/input.pdf',
      name: 'second.pdf',
    });
    await allEntered;
    releaseAll();

    const results = await Promise.allSettled([first, second]);
    const fulfilled = results.filter(
      (r): r is PromiseFulfilledResult<DocumentRecord> =>
        r.status === 'fulfilled',
    );
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason.message).toBe(
      'The library holds up to 100 documents. Remove a document before importing another.',
    );
    const winnerId = fulfilled[0].value.id;
    const loserId = winnerId === 'doc-test-1' ? 'doc-test-2' : 'doc-test-1';
    expect(await repository.list()).toHaveLength(MAX_DOCUMENTS);
    expect([...files.keys()].some(path => path.includes(`/${loserId}/`))).toBe(
      false,
    );
    expect(activeDocumentStages.size).toBe(0);
  });
  it('enforces the 500 MiB budget inside the publish lock and cleans up the losing concurrent import', async () => {
    const {repository, directories, files, fs, extract} = setup();
    directories.add('/library');
    const mib = 1024 * 1024;
    const seeded: DocumentRecord[] = [
      ...Array.from({length: 24}, (_, index) => ({
        id: `doc-big-${index + 1}`,
        title: `big-${index + 1}.pdf`,
        kind: 'pdf' as const,
        createdAt: 1000 + index,
        size: 20 * mib,
        pageCount: 1,
        charCount: 10,
        chunkCount: 1,
        status: 'ready' as const,
      })),
      {
        id: 'doc-big-25',
        title: 'big-25.pdf',
        kind: 'pdf',
        createdAt: 1025,
        size: 10 * mib,
        pageCount: 1,
        charCount: 10,
        chunkCount: 1,
        status: 'ready',
      },
    ];
    files.set(
      '/library/index-1.json',
      JSON.stringify({version: 1, documents: seeded, trash: []}),
    );
    const stat = fs.stat as jest.Mock;
    const originalStat = stat.getMockImplementation()!;
    stat.mockImplementation(async (path: string) => {
      if (path === '/input.pdf' || path.endsWith('/original.pdf')) {
        return {size: 8 * mib};
      }
      return originalStat(path);
    });

    let enteredCount = 0;
    let bothEntered!: () => void;
    const allEntered = new Promise<void>(resolve => {
      bothEntered = resolve;
    });
    let releaseAll!: () => void;
    const gate = new Promise<void>(resolve => {
      releaseAll = resolve;
    });
    extract.mockImplementation(async () => {
      enteredCount += 1;
      if (enteredCount === 2) {
        bothEntered();
      }
      await gate;
      return [{page: 1, text: 'Concurrent budget test.'}];
    });

    const first = repository.importDocument({
      uri: '/input.pdf',
      name: 'first.pdf',
    });
    const second = repository.importDocument({
      uri: '/input.pdf',
      name: 'second.pdf',
    });
    await allEntered;
    releaseAll();

    const results = await Promise.allSettled([first, second]);
    const fulfilled = results.filter(
      (r): r is PromiseFulfilledResult<DocumentRecord> =>
        r.status === 'fulfilled',
    );
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason.message).toBe(
      'The document library is limited to 500 MiB. Remove a document to free space.',
    );
    const winnerId = fulfilled[0].value.id;
    const loserId = winnerId === 'doc-test-1' ? 'doc-test-2' : 'doc-test-1';
    expect([...files.keys()].some(path => path.includes(`/${loserId}/`))).toBe(
      false,
    );
    expect(activeDocumentStages.size).toBe(0);
  });
  it('cleans up staged files and leaves index unchanged when cancelled during copy, extract, or before save', async () => {
    // 1. Cancel during copy
    {
      const {fs, files, extract} = setup();
      const operation = new AbortController();
      const repo = new DocumentRepository({
        fs,
        root: '/library',
        extract,
        copy: async (source, destination) => {
          await fs.copyFile(source, destination);
          operation.abort();
          return (await fs.stat(destination)).size;
        },
        newId: () => 'doc-cancel-copy',
        now: () => 12345,
      });
      await expect(
        repo.importDocument(
          {uri: '/input.pdf', name: 'copy-cancel.pdf'},
          {signal: operation.signal},
        ),
      ).rejects.toThrow('Document import cancelled.');
      expect(await repo.list()).toEqual([]);
      expect(
        [...files.keys()].some(path => path.includes('/doc-cancel-copy/')),
      ).toBe(false);
      expect(activeDocumentStages.has('doc-cancel-copy')).toBe(false);
    }

    // 2. Cancel during extract
    {
      const {repository, extract, files} = setup();
      const operation = new AbortController();
      extract.mockImplementationOnce(async () => {
        operation.abort();
        return [{page: 1, text: 'partial'}];
      });
      await expect(
        repository.importDocument(
          {uri: '/input.pdf', name: 'extract-cancel.pdf'},
          {signal: operation.signal},
        ),
      ).rejects.toThrow('Document import cancelled.');
      expect(await repository.list()).toEqual([]);
      expect([...files.keys()].some(path => path.includes('/doc-'))).toBe(
        false,
      );
      expect(activeDocumentStages.size).toBe(0);
    }

    // 3. Cancel inside exclusive publish lock right before save(index)
    {
      const {repository, fs, files} = setup();
      const existing = await repository.importDocument({
        uri: '/input.pdf',
        name: 'existing.pdf',
      });
      const operation = new AbortController();
      let armed = false;
      const moveFile = fs.moveFile as jest.Mock;
      const originalMove = moveFile.getMockImplementation()!;
      moveFile.mockImplementation(async (from: string, to: string) => {
        const result = await originalMove(from, to);
        if (to.endsWith('/content.json')) {
          armed = true;
        }
        return result;
      });
      const readFile = fs.readFile as jest.Mock;
      const originalRead = readFile.getMockImplementation()!;
      readFile.mockImplementation(async (path: string, encoding: 'utf8') => {
        const content = await originalRead(path, encoding);
        if (armed && /index-\d+\.json$/.test(path)) {
          armed = false;
          operation.abort();
        }
        return content;
      });

      await expect(
        repository.importDocument(
          {uri: '/input.pdf', name: 'save-cancel.pdf'},
          {signal: operation.signal},
        ),
      ).rejects.toThrow('Document import cancelled.');
      expect(await repository.list()).toEqual([existing]);
      expect(
        [...files.keys()].some(path => path.includes('/doc-test-2/')),
      ).toBe(false);
      expect(activeDocumentStages.size).toBe(0);
    }
  });
  it('rejects duplicate IDs in activeDocumentStages or on disk without deleting pre-existing directories', async () => {
    const {fs, files, directories, extract} = setup();
    directories.add('/library');
    directories.add('/library/doc-existing');
    files.set('/library/doc-existing/original.pdf', 'keep-me');

    const repoOnDisk = new DocumentRepository({
      fs,
      root: '/library',
      extract,
      copy: async (source, destination) => {
        await fs.copyFile(source, destination);
        return (await fs.stat(destination)).size;
      },
      newId: () => 'doc-existing',
      now: () => 12345,
    });
    await expect(
      repoOnDisk.importDocument({uri: '/input.pdf', name: 'dup.pdf'}),
    ).rejects.toThrow('Document import identifier already exists. Try again.');
    expect(files.has('/library/doc-existing/original.pdf')).toBe(true);
    expect(activeDocumentStages.has('doc-existing')).toBe(false);

    activeDocumentStages.add('doc-active');
    try {
      const repoInMemory = new DocumentRepository({
        fs,
        root: '/library',
        extract,
        copy: async (source, destination) => {
          await fs.copyFile(source, destination);
          return (await fs.stat(destination)).size;
        },
        newId: () => 'doc-active',
        now: () => 12345,
      });
      await expect(
        repoInMemory.importDocument({uri: '/input.pdf', name: 'dup2.pdf'}),
      ).rejects.toThrow(
        'Document import identifier already exists. Try again.',
      );
      expect(activeDocumentStages.has('doc-active')).toBe(true);
    } finally {
      activeDocumentStages.delete('doc-active');
    }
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

it('restores searchable pages to a second device without copying source paths', async () => {
  const a = setup(),
    b = setup();
  const doc = await a.repository.importDocument({
    uri: '/input.pdf',
    name: 'Project.pdf',
  });
  const data = await a.repository.syncSnapshot();
  expect(JSON.stringify(data)).not.toContain('/library');
  await b.repository.applySync('[]', data, () => {});
  expect(await b.repository.read(doc.id)).toEqual(
    await a.repository.read(doc.id),
  );
  await expect(b.repository.applySync('[]', [], () => {})).rejects.toThrow(
    'changed',
  );
  expect((await b.repository.list())[0].id).toBe(doc.id);
  await b.repository.applySync(JSON.stringify(data), [], () => {});
  expect(await b.repository.list()).toEqual([]);
});
