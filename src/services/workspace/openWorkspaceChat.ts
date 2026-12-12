import {inferenceOwnership} from '../inferenceOwnership';
import {chatContextDraft} from './chatContext';
import {ROUTES} from '../../utils/navigationConstants';

/** Prepare an editable prompt. Opening a document never sends its contents. */
export async function openWorkspaceChat(
  input: {
    documentIds?: string[];
    projectId?: string | null;
    prompt?: string;
    promptMode?: 'replace' | 'prepend';
  },
  navigate: (route: string, params?: any) => void,
): Promise<void> {
  // Runtime imports keep store initialization acyclic.
  const {chatSessionStore, modelStore} = require('../../store');
  const {workspaceStore} = require('../../store/WorkspaceStore');
  const {deepLinkStore} = require('../../store/DeepLinkStore');
  const {memoryStore} = require('../../store/MemoryStore');
  const lease = inferenceOwnership.acquire(
    'workspace',
    () =>
      chatSessionStore.isGenerating ||
      chatSessionStore.isPreparing ||
      modelStore.inferencing ||
      memoryStore.isConsolidating,
  );
  const revision = chatSessionStore.sessionNavigationRevision;
  chatSessionStore.setIsPreparing(true);
  try {
    await workspaceStore.load();
    if (chatSessionStore.sessionNavigationRevision !== revision) {
      throw new Error('The conversation changed. Open your selection again.');
    }
    if (input.projectId !== undefined) {
      await workspaceStore.setActiveProject(input.projectId);
    }
    if (chatSessionStore.sessionNavigationRevision !== revision) {
      throw new Error('The conversation changed. Open your selection again.');
    }
    chatSessionStore.resetActiveSession();
    chatContextDraft.setDocuments(
      chatSessionStore.sessionNavigationRevision,
      input.documentIds ?? [],
    );
    deepLinkStore.setPendingMessage(input.prompt ?? null, input.promptMode);
    navigate(ROUTES.CHAT);
  } finally {
    lease.release(() => chatSessionStore.setIsPreparing(false));
  }
}
