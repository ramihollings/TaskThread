import {LlamaContext} from 'llama.rn';

import {
  mockDefaultCompletionParams,
  mockLlamaContextParams,
  modelsList,
} from '../../../jest/fixtures/models';
import {chatSessionStore, modelStore} from '../../store';
import {routerStore} from '../../store/RouterStore';
import {chatSessionRepository} from '../../repositories/ChatSessionRepository';
import {runPatternTurn} from '../patternRunner';
import type {Pattern} from '../../store/PatternStore';
import type {MessageType} from '../../utils/types';

jest.mock('../../store/ModelStore', () => ({
  modelStore: require('../../store').modelStore,
}));
jest.mock('../../store/ChatSessionStore', () => ({
  chatSessionStore: require('../../store').chatSessionStore,
}));

const testPattern: Pattern = {
  id: 'summarize-pattern',
  name: 'Summarize',
  description: 'Summarizes text',
  category: 'Summarize',
  systemPrompt: 'Summarize concisely.',
  userTemplate: '{{input}}',
  suggestedTalents: [],
  isFree: true,
};

describe('patternRunner — streaming and rollback persistence', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    modelStore.setInferencing(false);
    modelStore.setIsStreaming(false);
    modelStore.models = modelsList as any;
    modelStore.activeModelId = undefined;
    modelStore.context = new LlamaContext(mockLlamaContextParams);
    modelStore.engine = {
      completion: jest.fn((params, onData) =>
        modelStore.context!.completion(params, onData),
      ),
      stopCompletion: jest.fn(async () => {}),
    };
    (chatSessionStore.resolveCompletionSettings as jest.Mock)
      .mockReset()
      .mockResolvedValue(mockDefaultCompletionParams);
    chatSessionStore.sessions = [];
    chatSessionStore.activeSessionId = null;
    chatSessionStore.isGenerating = false;
    chatSessionStore.isPreparing = false;
    chatSessionStore.setNewChatSettingsSource = jest.fn();
    routerStore.setRouterMode(undefined, 'manual');
  });

  it('flushes pending streaming tokens and persists steps + interrupted metadata on mid-step error', async () => {
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const sessionId = 'pattern-session-1';
    const turnId = 'pattern-turn-1';

    (chatSessionStore.createNewSession as jest.Mock).mockImplementationOnce(
      async () => {
        chatSessionStore.sessions = [
          {
            id: sessionId,
            title: 'Summarize',
            date: new Date().toISOString(),
            messages: [],
            completionSettings: mockDefaultCompletionParams,
            settingsSource: 'custom',
          } as any,
        ];
        chatSessionStore.activeSessionId = sessionId;
      },
    );

    (
      chatSessionStore.addMessageToCurrentSession as jest.Mock
    ).mockImplementation(async (msg: any) => {
      if (msg.type === 'assistant_turn') {
        msg.id = turnId;
        chatSessionStore.sessions[0].messages.push(msg);
      } else {
        msg.id = 'user-msg-1';
        chatSessionStore.sessions[0].messages.push(msg);
      }
    });

    (chatSessionStore.pushAgentStep as jest.Mock).mockImplementationOnce(
      async (_id: string, _sid: string, step: any) => {
        const turn = chatSessionStore.sessions[0].messages.find(
          m => m.id === turnId,
        ) as MessageType.AssistantTurn;
        turn.steps.push({...step});
      },
    );

    // Simulate a token buffered in the 30 ms throttle slot that only lands
    // on turn.steps when flushStreamingUpdate() is called.
    let bufferedContent: string | null = null;
    (
      chatSessionStore.updateActiveStepStreaming as jest.Mock
    ).mockImplementation((_id: string, _sid: string, partial: any) => {
      if (partial.content) {
        bufferedContent = partial.content;
      }
    });
    (chatSessionStore.flushStreamingUpdate as jest.Mock).mockImplementation(
      () => {
        if (bufferedContent !== null) {
          const turn = chatSessionStore.sessions[0].messages.find(
            m => m.id === turnId,
          ) as MessageType.AssistantTurn;
          if (turn?.steps?.length) {
            turn.steps[turn.steps.length - 1] = {
              ...turn.steps[turn.steps.length - 1],
              content: bufferedContent,
            };
          }
          bufferedContent = null;
        }
      },
    );

    modelStore.context!.completion = jest
      .fn()
      .mockImplementationOnce(async (_params, onData) => {
        onData?.({content: 'Partial pattern answer'});
        throw new Error('stream aborted');
      });

    const result = await runPatternTurn(testPattern, 'Some input');

    expect(result.status).toBe('error');
    expect(chatSessionStore.flushStreamingUpdate).toHaveBeenCalled();
    expect(chatSessionStore.updateMessage).toHaveBeenCalledWith(
      turnId,
      sessionId,
      {
        steps: [{partial: true, content: 'Partial pattern answer'}],
        metadata: {interrupted: true, copyable: true},
      },
    );

    errSpy.mockRestore();
  });

  it('cancels pending streaming timer before deleting empty turn on failure', async () => {
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const deleteSpy = jest
      .spyOn(chatSessionRepository, 'deleteMessage')
      .mockResolvedValue(undefined as any);
    const sessionId = 'pattern-session-empty';
    const turnId = 'pattern-turn-empty';

    (chatSessionStore.createNewSession as jest.Mock).mockImplementationOnce(
      async () => {
        chatSessionStore.sessions = [
          {
            id: sessionId,
            title: 'Summarize',
            date: new Date().toISOString(),
            messages: [],
            completionSettings: mockDefaultCompletionParams,
            settingsSource: 'custom',
          } as any,
        ];
        chatSessionStore.activeSessionId = sessionId;
      },
    );

    (
      chatSessionStore.addMessageToCurrentSession as jest.Mock
    ).mockImplementation(async (msg: any) => {
      if (msg.type === 'assistant_turn') {
        msg.id = turnId;
        chatSessionStore.sessions[0].messages.push(msg);
      } else {
        msg.id = 'user-msg-empty';
        chatSessionStore.sessions[0].messages.push(msg);
      }
    });

    modelStore.context!.completion = jest
      .fn()
      .mockRejectedValueOnce(new Error('immediate failure'));

    const result = await runPatternTurn(testPattern, 'Some input');

    expect(result.status).toBe('error');
    expect(chatSessionStore.cancelStreamingUpdate).toHaveBeenCalledWith(turnId);
    expect(deleteSpy).toHaveBeenCalledWith(turnId);
    expect(chatSessionStore.updateMessage).not.toHaveBeenCalled();

    deleteSpy.mockRestore();
    errSpy.mockRestore();
  });
});
