import {makeAutoObservable} from 'mobx';

/** Unsaved document selection belongs to one navigation revision only. */
export class ChatContextDraft {
  revision = -1;
  documentIds: string[] = [];

  constructor() {
    makeAutoObservable(this);
  }

  setDocuments(revision: number, ids: string[]) {
    this.revision = revision;
    this.documentIds = Array.from(new Set(ids)).slice(0, 20);
  }

  selectedDocuments(
    revision: number,
    messages: Array<{metadata?: Record<string, any>}>,
  ): string[] {
    if (revision === this.revision) {
      return [...this.documentIds];
    }
    // Chat messages are newest first. An explicitly empty selection clears it.
    const previous = messages.find(message =>
      Array.isArray(message.metadata?.workspaceDocumentIds),
    );
    return (previous?.metadata?.workspaceDocumentIds ?? [])
      .filter((id: unknown): id is string => typeof id === 'string')
      .slice(0, 20);
  }
}

export const chatContextDraft = new ChatContextDraft();
