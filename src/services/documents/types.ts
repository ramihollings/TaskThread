export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
export const MAX_DOCUMENT_CHARS = 1_000_000;
export const MAX_DOCUMENT_PAGES = 500;
export const MAX_DOCUMENTS = 100;
export type DocumentKind = 'pdf' | 'txt' | 'docx';
export interface DocumentPage {
  page: number;
  text: string;
}
export interface DocumentChunk extends DocumentPage {
  chunkId: string;
}
export interface DocumentRecord {
  id: string;
  title: string;
  kind: DocumentKind;
  createdAt: number;
  size: number;
  pageCount: number;
  charCount: number;
  chunkCount: number;
  status: 'ready' | 'no-text';
}
export interface DocumentSource extends DocumentChunk {
  documentId: string;
  title: string;
}
export interface DocumentContent {
  pages: DocumentPage[];
  chunks: DocumentChunk[];
}
export interface DocumentImport {
  uri: string;
  name?: string | null;
  type?: string | null;
  size?: number | null;
}
export interface DocumentContextOptions {
  mode?: 'search' | 'overview';
  documentIds?: string[];
  maxChars?: number;
  limit?: number;
}
export function assertDocumentId(id: string): void {
  if (!/^doc-[a-z0-9-]{1,100}$/.test(id)) {
    throw new Error('Invalid document identifier.');
  }
}
export function checkDocumentCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new Error('Document import cancelled.');
  }
}
