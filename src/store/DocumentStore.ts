import {makeAutoObservable, runInAction} from 'mobx';
import {
  documentRepository,
  type DocumentRepository,
} from '../services/documents/repository';
import type {
  DocumentContextOptions,
  DocumentImport,
  DocumentRecord,
} from '../services/documents/types';

export class DocumentStore {
  documents: DocumentRecord[] = [];
  loaded = false;
  isImporting = false;
  error: string | null = null;
  warning: string | null = null;
  private operation?: AbortController;
  constructor(readonly repository: DocumentRepository = documentRepository) {
    makeAutoObservable(this, {repository: false}, {autoBind: true});
  }
  async load(): Promise<void> {
    try {
      const documents = await this.repository.list();
      runInAction(() => {
        this.documents = documents;
        this.loaded = true;
        this.error = null;
        this.warning = this.repository.warning;
      });
    } catch (error) {
      runInAction(() => {
        this.error = error instanceof Error ? error.message : String(error);
      });
      throw error;
    }
  }
  async importDocument(
    file: DocumentImport,
    options: {signal?: AbortSignal} = {},
  ): Promise<DocumentRecord> {
    if (this.isImporting) {
      throw new Error('Another document import is running.');
    }
    this.isImporting = true;
    this.error = null;
    const operation = new AbortController();
    this.operation = operation;
    const cancel = () => operation.abort();
    if (options.signal?.aborted) {
      operation.abort();
    }
    options.signal?.addEventListener('abort', cancel);
    try {
      const record = await this.repository.importDocument(file, {
        signal: operation.signal,
      });
      await this.load();
      return record;
    } catch (error) {
      runInAction(() => {
        this.error = error instanceof Error ? error.message : String(error);
        this.warning = this.repository.warning;
      });
      throw error;
    } finally {
      options.signal?.removeEventListener('abort', cancel);
      runInAction(() => {
        this.isImporting = false;
        this.operation = undefined;
      });
    }
  }
  cancelImport(): void {
    this.operation?.abort();
  }
  async remove(id: string): Promise<void> {
    try {
      await this.repository.remove(id);
    } finally {
      await this.load();
    }
  }
  search(query: string, options?: DocumentContextOptions) {
    return this.repository.search(query, options);
  }
  getContext(query: string, options?: DocumentContextOptions) {
    return this.repository.getContext(query, options);
  }
  read(id: string) {
    return this.repository.read(id);
  }
}
export const documentStore = new DocumentStore();
