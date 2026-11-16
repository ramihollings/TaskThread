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
