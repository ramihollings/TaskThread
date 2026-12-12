import {chatSessionStore, modelStore} from '../../../store';
import {deepLinkStore} from '../../../store/DeepLinkStore';
import {workspaceStore} from '../../../store/WorkspaceStore';
import {inferenceOwnership} from '../../inferenceOwnership';
import {chatContextDraft} from '../chatContext';
import {openWorkspaceChat} from '../openWorkspaceChat';
import {applyContentPolicy} from '../../privacy/contentPolicy';

jest.mock('../../../store/WorkspaceStore', () => ({
  workspaceStore: {
    load: jest.fn(async () => {}),
    setActiveProject: jest.fn(async () => {}),
  },
}));
jest.mock('../../../store/MemoryStore', () => ({
  memoryStore: {isConsolidating: false},
}));

const chat = chatSessionStore as any;
beforeEach(() => {
  chat.activeSessionId = 'existing';
  chat.sessionNavigationRevision = 10;
  chat.isGenerating = false;
  chat.isPreparing = false;
  (modelStore as any).inferencing = false;
  chat.resetActiveSession.mockImplementation(() => {
    chat.activeSessionId = null;
    chat.sessionNavigationRevision += 1;
  });
  (workspaceStore.load as jest.Mock).mockResolvedValue(undefined);
  (workspaceStore.setActiveProject as jest.Mock).mockResolvedValue(undefined);
  chatContextDraft.setDocuments(10, ['existing-document']);
  deepLinkStore.setPendingMessage(null);
});

describe('opening a scoped workspace conversation', () => {
  it('opens a local editable draft with exact selected sources and releases ownership', async () => {
    applyContentPolicy({hydrated: true, localOnly: true});
    const navigate = jest.fn();
    await openWorkspaceChat(
      {documentIds: ['doc-2', 'doc-2'], prompt: 'Review this'},
      navigate,
    );
    expect(
      chatContextDraft.selectedDocuments(chat.sessionNavigationRevision, []),
    ).toEqual(['doc-2']);
    expect(deepLinkStore.pendingMessage).toBe('Review this');
    expect(deepLinkStore.pendingMessageMode).toBe('replace');
    expect(navigate).toHaveBeenCalledWith('Chat');
    expect(chat.isPreparing).toBe(false);
    expect(inferenceOwnership.currentOwner).toBeNull();
  });

  it('stages a share for prepending to an unfinished new chat', async () => {
    chat.activeSessionId = null;
    const navigate = jest.fn();
    await openWorkspaceChat(
      {prompt: 'Reviewed words\n\n', promptMode: 'prepend'},
      navigate,
    );
    expect(deepLinkStore.pendingMessage).toBe('Reviewed words\n\n');
    expect(deepLinkStore.pendingMessageMode).toBe('prepend');
    expect(navigate).toHaveBeenCalledWith('Chat');
  });

  it('does not replace the current draft or select a project if navigation changes during hydration', async () => {
    let ready!: () => void;
    (workspaceStore.load as jest.Mock).mockReturnValue(
      new Promise<void>(resolve => {
        ready = resolve;
      }),
    );
    const navigate = jest.fn();
    const opening = openWorkspaceChat(
      {projectId: 'project-a', documentIds: ['doc-new']},
      navigate,
    );
    chat.sessionNavigationRevision += 1;
    ready();
    await expect(opening).rejects.toThrow(/conversation changed/i);
    expect(workspaceStore.setActiveProject).not.toHaveBeenCalled();
    expect(chat.resetActiveSession).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(chatContextDraft.selectedDocuments(10, [])).toEqual([
      'existing-document',
    ]);
    expect(chat.isPreparing).toBe(false);
    expect(inferenceOwnership.currentOwner).toBeNull();
  });

  it('keeps another inference owner and the existing draft intact when busy', async () => {
    const lease = inferenceOwnership.acquire('voice', () => false);
    try {
      await expect(
        openWorkspaceChat({documentIds: ['new']}, jest.fn()),
      ).rejects.toThrow(/already running/);
      expect(inferenceOwnership.currentOwner).toBe('voice');
      expect(chatContextDraft.selectedDocuments(10, [])).toEqual([
        'existing-document',
      ]);
      expect(chat.isPreparing).toBe(false);
    } finally {
      lease.release();
    }
  });

  it('releases preparation if loading fails without replacing the current session', async () => {
    (workspaceStore.load as jest.Mock).mockRejectedValue(
      new Error('Disk unavailable'),
    );
    await expect(
      openWorkspaceChat({documentIds: ['new']}, jest.fn()),
    ).rejects.toThrow('Disk unavailable');
    expect(chat.resetActiveSession).not.toHaveBeenCalled();
    expect(chat.isPreparing).toBe(false);
    expect(inferenceOwnership.currentOwner).toBeNull();
  });
});
