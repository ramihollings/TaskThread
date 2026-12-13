import * as RNFS from '@dr.pogodin/react-native-fs';
import {v4 as uuid} from 'uuid';
import {detectDocKind} from '../documentIngestion';
import {extractPages} from './extraction';
import {copyFileBounded} from '../files/boundedCopy';
import {activeDocumentStages} from './temporaryFiles';
import {chunkPages, formatDocumentContext, rankSources} from './retrieval';
import {
  assertDocumentId,
  checkDocumentCancelled,
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENT_CHARS,
  MAX_DOCUMENT_PAGES,
  MAX_DOCUMENTS,
  type DocumentContent,
  type DocumentContextOptions,
  type DocumentImport,
  type DocumentRecord,
  type DocumentSource,
} from './types';

export type PortableDocument = Pick<
  DocumentRecord,
  'id' | 'title' | 'kind' | 'size' | 'createdAt'
> & {pages: DocumentContent['pages']};
export function parseDocuments(raw: string): PortableDocument[] {
  const documents: PortableDocument[] = JSON.parse(raw);
  if (
    !Array.isArray(documents) ||
    documents.length > MAX_DOCUMENTS ||
    new Set(documents.map(d => d.id)).size !== documents.length
  )
    throw Error('Invalid document collection');
  let bytes = 0;
  for (const d of documents) {
    assertDocumentId(d.id);
    bytes += d.size;
    if (
      typeof d.title !== 'string' ||
      !d.title.trim() ||
      d.title.length > 180 ||
      !['txt', 'pdf', 'docx'].includes(d.kind) ||
      !Number.isSafeInteger(d.size) ||
      d.size < 1 ||
      d.size > MAX_DOCUMENT_BYTES ||
      bytes > MAX_LIBRARY_BYTES ||
      !Number.isFinite(d.createdAt) ||
      !Array.isArray(d.pages) ||
      !d.pages.length ||
      d.pages.length > MAX_DOCUMENT_PAGES ||
      d.pages.some((p, i) => p.page !== i + 1 || typeof p.text !== 'string') ||
      d.pages.reduce((n, p) => n + p.text.length, 0) > MAX_DOCUMENT_CHARS ||
      chunkPages(d.pages).length > 3000
    )
      throw Error('Invalid document pages');
  }
  return documents;
}

const MAX_LIBRARY_BYTES = 500 * 1024 * 1024;

export interface DocumentFiles {
  exists(path: string): Promise<boolean>;
  mkdir(
    path: string,
    options?: {NSURLIsExcludedFromBackupKey?: boolean},
  ): Promise<unknown>;
  readdir(path: string): Promise<string[]>;
  readFile(path: string, encoding: 'utf8'): Promise<string>;
  writeFile(path: string, text: string, encoding: 'utf8'): Promise<unknown>;
  moveFile(from: string, to: string): Promise<unknown>;
  copyFile(from: string, to: string): Promise<unknown>;
  unlink(path: string): Promise<unknown>;
  stat(path: string): Promise<{size: number}>;
}
interface Index {
  version: 1;
  documents: DocumentRecord[];
  trash: string[];
}
interface Dependencies {
  fs: DocumentFiles;
  root: string;
  extract: typeof extractPages;
  copy: typeof copyFileBounded;
  newId?: () => string;
  now?: () => number;
  maxCacheBytes?: number;
  readConcurrency?: number;
}
interface CachedDocument {
  revision: number;
  signature: string;
  content: DocumentContent;
  sizeBytes: number;
}
interface CachedIndex {
  name: string;
  size: number;
  index: Index;
}

const DEFAULT_MAX_CACHE_BYTES = 16 * 1024 * 1024;
const DEFAULT_READ_CONCURRENCY = 5;

function recordSignature(record: DocumentRecord): string {
  return `${record.createdAt}:${record.size}:${record.pageCount}:${record.charCount}:${record.chunkCount}:${record.status}`;
}

function contentByteSize(content: DocumentContent): number {
  let chars = 0;
  for (const page of content.pages) {
    chars += page.text.length;
  }
  for (const chunk of content.chunks) {
    chars += chunk.text.length;
  }
  return chars * 2;
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) {
    return [];
  }
  const results = new Array<R>(items.length);
  const limit = Math.max(1, Math.min(Math.floor(concurrency), items.length));
  let nextIndex = 0;
  const runWorker = async () => {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current], current);
    }
  };
  await Promise.all(Array.from({length: limit}, () => runWorker()));
  return results;
}

export class DocumentRepository {
  warning: string | null = null;
  private readonly deps: Dependencies;
  private readonly maxCacheBytes: number;
  private readonly readConcurrency: number;
  private readonly contentCache = new Map<string, CachedDocument>();
  private cachedBytes = 0;
  private cachedIndex: CachedIndex | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private revision = 0;
  constructor(deps?: Dependencies) {
    this.deps = deps ?? {
      fs: RNFS,
      root: `${RNFS.DocumentDirectoryPath}/documents`,
      extract: extractPages,
      copy: copyFileBounded,
    };
    this.maxCacheBytes = Math.max(
      0,
      this.deps.maxCacheBytes ?? DEFAULT_MAX_CACHE_BYTES,
    );
    this.readConcurrency = Math.max(
      1,
      Math.floor(this.deps.readConcurrency ?? DEFAULT_READ_CONCURRENCY),
    );
  }
  private evictCached(id: string): void {
    const existing = this.contentCache.get(id);
    if (existing) {
      this.cachedBytes -= existing.sizeBytes;
      this.contentCache.delete(id);
    }
  }
  private getCached(
    record: DocumentRecord,
    revision: number,
  ): DocumentContent | null {
    const entry = this.contentCache.get(record.id);
    if (!entry) {
      return null;
    }
    if (
      entry.revision !== revision ||
      entry.signature !== recordSignature(record)
    ) {
      this.evictCached(record.id);
      return null;
    }
    // Move to most-recently-used position.
    this.contentCache.delete(record.id);
    this.contentCache.set(record.id, entry);
    return entry.content;
  }
  private setCached(
    record: DocumentRecord,
    revision: number,
    content: DocumentContent,
  ): void {
    if (revision < this.revision || this.maxCacheBytes <= 0) {
      return;
    }
    const sizeBytes = contentByteSize(content);
    this.evictCached(record.id);
    if (sizeBytes > this.maxCacheBytes) {
      return;
    }
    while (
      this.cachedBytes + sizeBytes > this.maxCacheBytes &&
      this.contentCache.size > 0
    ) {
      const oldestKey = this.contentCache.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.evictCached(oldestKey);
    }
    this.contentCache.set(record.id, {
      revision,
      signature: recordSignature(record),
      content,
      sizeBytes,
    });
    this.cachedBytes += sizeBytes;
  }
  private syncCacheWithSavedIndex(index: Index): void {
    const activeRecords = new Map(
      index.documents.map(record => [record.id, record]),
    );
    for (const [id, entry] of [...this.contentCache.entries()]) {
      const record = activeRecords.get(id);
      if (!record || entry.signature !== recordSignature(record)) {
        this.evictCached(id);
      } else {
        entry.revision = this.revision;
      }
    }
  }
  private exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation);
    this.queue = result.catch(() => {});
    return result;
  }
  private directory(id: string): string {
    assertDocumentId(id);
    return `${this.deps.root}/${id}`;
  }
  private async names(): Promise<string[]> {
    if (!(await this.deps.fs.exists(this.deps.root))) {
      return [];
    }
    return (await this.deps.fs.readdir(this.deps.root))
      .filter(name => /^index-\d{1,16}\.json$/.test(name))
      .sort((a, b) => Number(b.slice(6, -5)) - Number(a.slice(6, -5)));
  }
  private async readIndex(
    useCache = false,
  ): Promise<{index: Index; revision: number}> {
    const names = await this.names();
    if (!names.length) {
      this.cachedIndex = null;
      return {index: {version: 1, documents: [], trash: []}, revision: 0};
    }
    const latestName = names[0];
    const revision = Number(latestName.slice(6, -5));
    this.revision = Math.max(this.revision, revision);
    const path = `${this.deps.root}/${latestName}`;
    const {size} = await this.deps.fs.stat(path);
    if (size > 256 * 1024) {
      throw new Error(
        'Document library index is oversized. Saved files have been retained.',
      );
    }
    if (
      useCache &&
      this.cachedIndex &&
      this.cachedIndex.name === latestName &&
      this.cachedIndex.size === size
    ) {
      return {index: this.cachedIndex.index, revision};
    }
    const value: Index = JSON.parse(await this.deps.fs.readFile(path, 'utf8'));
    if (
      value.version !== 1 ||
      !Array.isArray(value.documents) ||
      value.documents.length > MAX_DOCUMENTS ||
      !Array.isArray(value.trash) ||
      value.trash.length > MAX_DOCUMENTS
    ) {
      throw new Error(
        'Document library index is invalid. Saved files have been retained.',
      );
    }
    const ids = new Set<string>();
    for (const record of value.documents) {
      assertDocumentId(record?.id);
      if (
        ids.has(record.id) ||
        typeof record.title !== 'string' ||
        !record.title.trim() ||
        record.title.length > 180 ||
        !['pdf', 'txt', 'docx'].includes(record.kind) ||
        !['ready', 'no-text'].includes(record.status) ||
        !Number.isSafeInteger(record.size) ||
        record.size < 1 ||
        record.size > MAX_DOCUMENT_BYTES ||
        !Number.isSafeInteger(record.pageCount) ||
        record.pageCount < 1 ||
        record.pageCount > MAX_DOCUMENT_PAGES ||
        !Number.isSafeInteger(record.charCount) ||
        record.charCount < 0 ||
        record.charCount > MAX_DOCUMENT_CHARS ||
        !Number.isSafeInteger(record.chunkCount) ||
        record.chunkCount < 0 ||
        record.chunkCount > 3000 ||
        !Number.isFinite(record.createdAt)
      ) {
        throw new Error(
          'Document library metadata is invalid. Saved files have been retained.',
        );
      }
      ids.add(record.id);
    }
    value.trash.forEach(id => {
      assertDocumentId(id);
      if (ids.has(id)) {
        throw new Error('Document deletion metadata is invalid.');
      }
    });
    this.cachedIndex = {name: latestName, size, index: value};
    return {index: value, revision};
  }
  private async index(): Promise<Index> {
    return (await this.readIndex(false)).index;
  }
  private async save(index: Index): Promise<void> {
    await this.deps.fs.mkdir(this.deps.root, {
      NSURLIsExcludedFromBackupKey: true,
    });
    const previous = await this.names();
    this.revision = Math.max((this.deps.now ?? Date.now)(), this.revision + 1);
    const path = `${this.deps.root}/index-${this.revision}.json`;
    await this.deps.fs.writeFile(`${path}.part`, JSON.stringify(index), 'utf8');
    await this.deps.fs.moveFile(`${path}.part`, path);
    this.cachedIndex = null;
    this.syncCacheWithSavedIndex(index);
    this.warning = null;
    for (const old of previous) {
      try {
        await this.deps.fs.unlink(`${this.deps.root}/${old}`);
      } catch {
        this.warning =
          'Saved, but older document metadata could not be removed. Free storage and reopen Documents to retry.';
      }
    }
  }
  private async purge(index: Index): Promise<void> {
    const pending: string[] = [];
    for (const id of index.trash) {
      try {
        const path = this.directory(id);
        if (await this.deps.fs.exists(path)) {
          await this.deps.fs.unlink(path);
        }
      } catch {
        pending.push(id);
      }
    }
    if (pending.length !== index.trash.length) {
      index.trash = pending;
      await this.save(index);
    }
    if (pending.length) {
      this.warning =
        'Some deleted document files remain on this device. Free storage and reopen Documents to retry removal.';
    }
  }
  private async cleanupInterruptedImports(index: Index): Promise<void> {
    if (!(await this.deps.fs.exists(this.deps.root))) {
      return;
    }
    const retained = new Set([
      ...index.documents.map(item => item.id),
      ...index.trash,
    ]);
    const latestIndex = (await this.names())[0];
    for (const name of await this.deps.fs.readdir(this.deps.root)) {
      const orphan =
        /^doc-[a-z0-9-]{1,100}$/.test(name) &&
        !retained.has(name) &&
        !activeDocumentStages.has(name);
      const abandonedAttachment =
        /^attachment-[a-z0-9-]{1,100}$/.test(name) &&
        !activeDocumentStages.has(name);
      const partial = /^index-\d{1,16}\.json\.part$/.test(name);
      const obsolete =
        /^index-\d{1,16}\.json$/.test(name) && name !== latestIndex;
      if (orphan || abandonedAttachment || partial || obsolete) {
        try {
          await this.deps.fs.unlink(`${this.deps.root}/${name}`);
        } catch {
          this.warning =
            'Some interrupted import files or old metadata could not be removed. Free storage and reopen Documents to retry.';
        }
      }
    }
  }
  async list(): Promise<DocumentRecord[]> {
    return this.exclusive(async () => {
      const index = await this.index();
      this.warning = null;
      await this.purge(index);
      await this.cleanupInterruptedImports(index);
      return index.documents;
    });
  }
  private assertQuota(index: Index, incomingSize: number): void {
    if (index.documents.length >= MAX_DOCUMENTS) {
      throw new Error(
        'The library holds up to 100 documents. Remove a document before importing another.',
      );
    }
    if (
      index.documents.reduce((sum, record) => sum + record.size, 0) +
        incomingSize >
      MAX_LIBRARY_BYTES
    ) {
      throw new Error(
        'The document library is limited to 500 MiB. Remove a document to free space.',
      );
    }
  }
  async importDocument(
    file: DocumentImport,
    options: {signal?: AbortSignal} = {},
  ): Promise<DocumentRecord> {
    const {signal} = options;
    checkDocumentCancelled(signal);
    const kind = detectDocKind(file.name ?? '', file.type ?? undefined);
    if (!kind) {
      throw new Error('Choose a PDF, TXT or DOCX document.');
    }
    if (
      !/^(?:content:\/\/|file:\/\/|\/)/.test(file.uri) ||
      file.uri.includes('\0')
    ) {
      throw new Error('Only a file selected on this device can be imported.');
    }
    if (
      file.size != null &&
      (!Number.isFinite(file.size) ||
        file.size < 0 ||
        file.size > MAX_DOCUMENT_BYTES)
    ) {
      throw new Error('Documents must be no larger than 20 MiB.');
    }
    const metadata = await this.deps.fs.stat(file.uri);
    if (
      !Number.isFinite(metadata.size) ||
      metadata.size < 1 ||
      metadata.size > MAX_DOCUMENT_BYTES
    ) {
      throw new Error('Choose a nonempty document no larger than 20 MiB.');
    }
    await this.queue;
    const preflightIndex = await this.index();
    this.assertQuota(preflightIndex, metadata.size);

    const id = this.deps.newId?.() ?? `doc-${uuid()}`;
    const directory = this.directory(id);
    if (activeDocumentStages.has(id)) {
      throw new Error('Document import identifier already exists. Try again.');
    }
    activeDocumentStages.add(id);
    let created = false;
    let published = false;
    try {
      checkDocumentCancelled(signal);
      if (await this.deps.fs.exists(directory)) {
        throw new Error(
          'Document import identifier already exists. Try again.',
        );
      }
      await this.deps.fs.mkdir(directory, {NSURLIsExcludedFromBackupKey: true});
      created = true;
      const path = `${directory}/original.${kind}`;
      await this.deps.copy(file.uri, path, MAX_DOCUMENT_BYTES, id, signal);
      const actual = await this.deps.fs.stat(path);
      if (
        actual.size < 1 ||
        actual.size > MAX_DOCUMENT_BYTES ||
        actual.size !== metadata.size
      ) {
        throw new Error(
          'Document size changed during import. Choose the file again.',
        );
      }
      checkDocumentCancelled(signal);
      const pages = await this.deps.extract(path, kind, id, signal);
      checkDocumentCancelled(signal);
      const chunks = chunkPages(pages);
      const record: DocumentRecord = {
        id,
        title:
          (file.name ?? `Untitled ${kind.toUpperCase()}`)
            // eslint-disable-next-line no-control-regex -- Strip control characters from untrusted display names.
            .replace(/[\u0000-\u001f]/g, ' ')
            .trim()
            .slice(0, 180) || 'Untitled document',
        kind,
        createdAt: (this.deps.now ?? Date.now)(),
        size: actual.size,
        pageCount: pages.length,
        charCount: pages.reduce((sum, page) => sum + page.text.length, 0),
        chunkCount: chunks.length,
        status: chunks.length ? 'ready' : 'no-text',
      };
      await this.deps.fs.writeFile(
        `${directory}/content.json.part`,
        JSON.stringify({pages}),
        'utf8',
      );
      await this.deps.fs.moveFile(
        `${directory}/content.json.part`,
        `${directory}/content.json`,
      );
      checkDocumentCancelled(signal);
      return await this.exclusive(async () => {
        const index = await this.index();
        await this.purge(index);
        checkDocumentCancelled(signal);
        this.assertQuota(index, record.size);
        index.documents.unshift(record);
        await this.save(index);
        this.evictCached(id);
        published = true;
        return record;
      });
    } finally {
      try {
        if (!published && created) {
          try {
            await this.deps.fs.unlink(directory);
          } catch {
            this.warning =
              'Import did not finish and a partial file could not be removed. Reopen Documents to retry cleanup.';
          }
        }
      } finally {
        activeDocumentStages.delete(id);
      }
    }
  }
  private async readRecord(
    record: DocumentRecord,
    revision: number,
  ): Promise<DocumentContent> {
    const cached = this.getCached(record, revision);
    if (cached) {
      return cached;
    }
    const path = `${this.directory(record.id)}/content.json`;
    if ((await this.deps.fs.stat(path)).size > 16 * 1024 * 1024) {
      throw new Error('Saved document text is oversized.');
    }
    const parsed: unknown = JSON.parse(
      await this.deps.fs.readFile(path, 'utf8'),
    );
    const pages =
      parsed && typeof parsed === 'object'
        ? (parsed as {pages?: unknown}).pages
        : undefined;
    if (
      !Array.isArray(pages) ||
      pages.length !== record.pageCount ||
      pages.some(
        (page, position) =>
          !page ||
          typeof page !== 'object' ||
          (page as {page?: unknown}).page !== position + 1 ||
          typeof (page as {text?: unknown}).text !== 'string',
      ) ||
      pages.reduce(
        (sum, page) => sum + (page as {text: string}).text.length,
        0,
      ) > MAX_DOCUMENT_CHARS
    ) {
      throw new Error(
        'Saved document text is invalid. Import the source again.',
      );
    }
    const validatedPages = pages as DocumentContent['pages'];
    // Rebuild source IDs from validated pages instead of trusting stored chunk provenance.
    const result: DocumentContent = {
      pages: validatedPages,
      chunks: chunkPages(validatedPages),
    };
    this.setCached(record, revision, result);
    return result;
  }
  async read(id: string): Promise<DocumentContent> {
    await this.queue;
    const {index, revision} = await this.readIndex(true);
    const record = index.documents.find(item => item.id === id);
    if (!record) {
      throw new Error('This document is no longer in the library.');
    }
    return this.readRecord(record, revision);
  }
  private async portableIndex() {
    const {index, revision} = await this.readIndex(true);
    const rows: PortableDocument[] = [];
    for (const d of index.documents) {
      if (d.status !== 'ready') continue;
      const {pages} = await this.readRecord(d, revision);
      rows.push({
        id: d.id,
        title: d.title,
        kind: d.kind,
        size: d.size,
        createdAt: d.createdAt,
        pages,
      });
    }
    return rows;
  }
  syncSnapshot() {
    return this.exclusive(() => this.portableIndex());
  }

  // A synced copy is searchable using the same page citations. Never replace
  // an existing local original with remotely supplied bytes.
  applySync(expected: string, next: PortableDocument[], current: () => void) {
    return this.exclusive(async () => {
      const local = await this.portableIndex();
      if (JSON.stringify(local) !== expected) throw Error('Library changed');
      const index = await this.index();
      const retained = new Set(next.map(d => d.id));
      const removed = local.filter(d => !retained.has(d.id));
      index.documents = index.documents.filter(
        d => d.status !== 'ready' || retained.has(d.id),
      );
      index.trash.push(...removed.map(d => d.id));
      for (const d of next) {
        const old = local.find(item => item.id === d.id);
        if (old) {
          if (JSON.stringify(old) !== JSON.stringify(d))
            throw Error('Document ID collision');
          continue;
        }
        this.assertQuota(index, d.size);
        const directory = this.directory(d.id);
        if (
          activeDocumentStages.has(d.id) ||
          (await this.deps.fs.exists(directory)) ||
          index.trash.includes(d.id)
        )
          throw Error('Document storage is busy');
        current();
        await this.deps.fs.mkdir(directory, {
          NSURLIsExcludedFromBackupKey: true,
        });
        const {pages, id, title, createdAt, kind, size} = d;
        await this.deps.fs.writeFile(
          directory + '/content.json',
          JSON.stringify({pages}),
          'utf8',
        );
        index.documents.push({
          id,
          title,
          createdAt,
          kind,
          size,
          pageCount: pages.length,
          chunkCount: chunkPages(pages).length,
          charCount: pages.reduce((n, p) => n + p.text.length, 0),
          status: 'ready',
        });
      }
      current();
      index.documents.sort((a, b) => b.createdAt - a.createdAt);
      await this.save(index);
      await this.purge(index);
    });
  }

  async remove(id: string): Promise<void> {
    return this.exclusive(async () => {
      const index = await this.index();
      assertDocumentId(id);
      if (!index.documents.some(item => item.id === id)) {
        await this.purge(index);
        return;
      }
      index.documents = index.documents.filter(item => item.id !== id);
      index.trash = [...new Set([...index.trash, id])];
      await this.save(index);
      this.evictCached(id);
      await this.purge(index);
      if (index.trash.length) {
        throw new Error(
          this.warning ?? 'Some document files could not be removed.',
        );
      }
    });
  }
  async search(
    query: string,
    options: DocumentContextOptions = {},
  ): Promise<DocumentSource[]> {
    await this.queue;
    const {index, revision} = await this.readIndex(true);
    const selected = options.documentIds
      ? index.documents.filter(record =>
          options.documentIds!.includes(record.id),
        )
      : index.documents;
    const ready = selected.filter(record => record.status === 'ready');
    const contents = await mapWithConcurrency(
      ready,
      this.readConcurrency,
      record => this.readRecord(record, revision),
    );
    const candidates: DocumentSource[] = [];
    for (let i = 0; i < ready.length; i += 1) {
      const record = ready[i];
      const content = contents[i];
      candidates.push(
        ...rankSources(
          query,
          content.chunks.map(chunk => ({
            ...chunk,
            documentId: record.id,
            title: record.title,
          })),
          options.limit ?? 8,
        ),
      );
    }
    return rankSources(query, candidates, options.limit ?? 8);
  }
  async getContext(
    query: string,
    options: DocumentContextOptions = {},
  ): Promise<{text: string; sources: DocumentSource[]}> {
    if (options.mode === 'overview') {
      if (!options.documentIds?.length) {
        return {text: '', sources: []};
      }
      await this.queue;
      const {index, revision} = await this.readIndex(true);
      const records = index.documents.filter(
        record =>
          options.documentIds!.includes(record.id) && record.status === 'ready',
      );
      const contents = await mapWithConcurrency(
        records,
        this.readConcurrency,
        record => this.readRecord(record, revision),
      );
      const groups: DocumentSource[][] = [];
      for (let i = 0; i < records.length; i += 1) {
        const record = records[i];
        const {chunks} = contents[i];
        const positions = [
          ...new Set([0, Math.floor(chunks.length / 2), chunks.length - 1]),
        ];
        groups.push(
          positions
            .filter(position => position >= 0)
            .map(position => ({
              ...chunks[position],
              documentId: record.id,
              title: record.title,
            })),
        );
      }
      const samples: DocumentSource[] = [];
      for (let depth = 0; depth < 3; depth += 1) {
        for (const group of groups) {
          if (group[depth]) {
            samples.push(group[depth]);
          }
        }
      }
      const note =
        'Partial overview: these are selected excerpts, not the complete documents. Limit conclusions to the quoted text.\n\n';
      const budget = Math.max(0, Math.min(16000, options.maxChars ?? 8000));
      const context = formatDocumentContext(
        samples.slice(0, Math.max(1, Math.min(20, options.limit ?? 8))),
        Math.max(0, budget - note.length),
      );
      return context.sources.length
        ? {text: note + context.text, sources: context.sources}
        : {text: '', sources: []};
    }
    return formatDocumentContext(
      await this.search(query, options),
      options.maxChars ?? 8000,
    );
  }
}
export const documentRepository = new DocumentRepository();
