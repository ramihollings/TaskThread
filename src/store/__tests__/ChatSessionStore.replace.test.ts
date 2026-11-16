import {runInAction} from 'mobx';
import {chatSessionStore, defaultCompletionSettings} from '../ChatSessionStore';
import {chatSessionRepository} from '../../repositories/ChatSessionRepository';
import type {MessageType} from '../../utils/types';

const text = (id: string, body: string, author = 'user'): MessageType.Text => ({
  id,
  type: 'text',
  text: body,
  author: {id: author},
  createdAt: 1,
});
const replacement = () => text('', 'Revised');

beforeEach(() => {
  (chatSessionRepository as any).replaceMessageAndFollowing = jest.fn(
    async () => ({message: {id: 'saved-new'}, removedIds: ['reply', 'target']}),
  );
  runInAction(() => {
    chatSessionStore.sessions = [
      {
        id: 'chat-a',
        title: 'Existing',
        date: '',
        messages: [
          text('reply', 'Answer', 'assistant'),
          text('target', 'Question'),
          text('older', 'Older'),
        ],
        completionSettings: defaultCompletionSettings,
        settingsSource: 'custom',
      },
    ];
    chatSessionStore.activeSessionId = 'chat-a';
    chatSessionStore.sessionNavigationRevision = 7;
    chatSessionStore.isEditMode = true;
    chatSessionStore.editingMessageId = 'target';
  });
});

describe('accepted message replacement', () => {
  it('publishes the committed replacement while retaining older rows and clears edit mode', async () => {
    const message = replacement();
    await chatSessionStore.replaceEditedMessage(message, {
      sessionId: 'chat-a',
      messageId: 'target',
      revision: 7,
    });
    expect(message.id).toBe('saved-new');
    expect(chatSessionStore.sessions[0].messages.map(item => item.id)).toEqual([
      'saved-new',
      'older',
    ]);
    expect(chatSessionStore.isEditMode).toBe(false);
    expect(chatSessionStore.editingMessageId).toBeNull();
  });

  it('retains the original history and editable draft identity if storage rejects replacement', async () => {
    (
      chatSessionRepository.replaceMessageAndFollowing as jest.Mock
    ).mockRejectedValue(new Error('Storage full'));
    const before = JSON.stringify(chatSessionStore.sessions[0].messages);
    await expect(
      chatSessionStore.replaceEditedMessage(replacement()),
    ).rejects.toThrow('Storage full');
    expect(JSON.stringify(chatSessionStore.sessions[0].messages)).toBe(before);
    expect(chatSessionStore.isEditMode).toBe(true);
    expect(chatSessionStore.editingMessageId).toBe('target');
  });

  it('does not edit a newly selected conversation after an awaited preparation changes navigation', async () => {
    let resume!: () => void;
    (
      chatSessionRepository.replaceMessageAndFollowing as jest.Mock
    ).mockImplementation(async (_sessionId, _messageId, _message, guard) => {
      await new Promise<void>(resolve => {
        resume = resolve;
      });
      guard();
      return {message: {id: 'saved-new'}, removedIds: ['reply', 'target']};
    });
    const original = JSON.stringify(chatSessionStore.sessions[0].messages);
    const saving = chatSessionStore.replaceEditedMessage(replacement());
    chatSessionStore.resetActiveSession();
    resume();
    await expect(saving).rejects.toThrow(/conversation changed/i);
    expect(JSON.stringify(chatSessionStore.sessions[0].messages)).toBe(
      original,
    );
    expect(chatSessionStore.activeSessionId).toBeNull();
  });

  it('honors a late stop before database commit', async () => {
    (
      chatSessionRepository.replaceMessageAndFollowing as jest.Mock
    ).mockImplementation(async (_sessionId, _messageId, _message, guard) => {
      guard();
    });
    await expect(
      chatSessionStore.replaceEditedMessage(replacement(), {
        sessionId: 'chat-a',
        messageId: 'target',
        revision: 7,
        beforeCommit: () => {
          throw new Error('Stopped');
        },
      }),
    ).rejects.toThrow('Stopped');
    expect(chatSessionStore.sessions[0].messages.map(item => item.id)).toEqual([
      'reply',
      'target',
      'older',
    ]);
    expect(chatSessionStore.isEditMode).toBe(true);
  });

  it('keeps a committed replacement in its original session without clearing a newer selection', async () => {
    let finish!: () => void;
    (
      chatSessionRepository.replaceMessageAndFollowing as jest.Mock
    ).mockImplementation(async (_sessionId, _messageId, _message, guard) => {
      guard();
      await new Promise<void>(resolve => {
        finish = resolve;
      });
      return {message: {id: 'saved-new'}, removedIds: ['reply', 'target']};
    });
    const saving = chatSessionStore.replaceEditedMessage(replacement());
    chatSessionStore.resetActiveSession();
    finish();
    await expect(saving).rejects.toThrow(/saved in its original conversation/);
    expect(chatSessionStore.sessions[0].messages.map(item => item.id)).toEqual([
      'saved-new',
      'older',
    ]);
    expect(chatSessionStore.activeSessionId).toBeNull();
    expect(chatSessionStore.editingMessageId).toBeNull();
  });
});
