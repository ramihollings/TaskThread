import type {MemoryContextSource} from '../memory/retrieval';

export interface ChatDocumentSource {
  documentId: string;
  title: string;
  page: number;
  chunkId: string;
  text: string;
}

/** Snapshot of the excerpts supplied, not a claim that the answer is correct. */
export interface ChatContextSnapshot {
  documents: ChatDocumentSource[];
  memories: MemoryContextSource[];
  project?: {id: string; name: string; text: string};
  skill?: {id: string; name: string; text: string};
}
