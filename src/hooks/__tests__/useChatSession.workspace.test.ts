import {Alert} from 'react-native';
import {LlamaContext} from 'llama.rn';
import {act, renderHook, waitFor} from '@testing-library/react-native';
import {runInAction} from 'mobx';
import {useChatSession} from '../useChatSession';
import {chatSessionStore, modelStore} from '../../store';
import {privacyStore} from '../../store/PrivacyStore';
import {memoryStore} from '../../store/MemoryStore';
import {routerStore} from '../../store/RouterStore';
import * as preparation from '../../services/workspace/prepareChatContext';
import {ModelOrigin} from '../../utils/types';
import {textMessage} from '../../../jest/fixtures';
import {sessionFixtures} from '../../../jest/fixtures/chatSessions';
import {
  mockBasicModel,
  mockLlamaContextParams,
} from '../../../jest/fixtures/models';

const prepared = () => ({
  text: 'A question',
  documentIds: ['doc'],
  systemMessages: [],
  snapshot: {documents: [], memories: []},
});

describe('workspace send acceptance and provider consent', () => {
  let prepare: jest.SpyInstance;
  let alert: jest.SpyInstance;
  let completion: jest.Mock;
  beforeEach(async () => {
    jest.clearAllMocks();
    await privacyStore.setLocalOnly(false);
    runInAction(() => {
      modelStore.models = [
        {...mockBasicModel, id: 'provider-a/model', origin: ModelOrigin.REMOTE},
      ] as any;
      modelStore.activeModelId = 'provider-a/model';
      modelStore.setInferencing(false);
      chatSessionStore.sessions = sessionFixtures as any;
      chatSessionStore.activeSessionId = 'session-1';
      chatSessionStore.setIsPreparing(false);
      chatSessionStore.setIsGenerating(false);
      memoryStore.cloudChatMemoryEnabled = false;
    });
    completion = jest.fn();
    modelStore.context = new LlamaContext(mockLlamaContextParams);
    modelStore.engine = {completion, stopCompletion: jest.fn(async () => {})};
    jest.spyOn(routerStore, 'routerModeFor').mockReturnValue('manual');
    prepare = jest
      .spyOn(preparation, 'prepareWorkspaceContext')
      .mockResolvedValue(prepared());
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });
  afterEach(() => {
    prepare.mockRestore();
    alert.mockRestore();
    jest.restoreAllMocks();
  });

  it('cancelling document disclosure does not accept or persist the draft', async () => {
    const accepted = jest.fn();
    const hook = renderHook(() =>
      useChatSession({current: null}, textMessage.author, {id: 'assistant'}),
    );
    let pending!: Promise<boolean>;
    act(() => {
      pending = hook.result.current.handleSendPress(textMessage, accepted);
    });
    await waitFor(() => expect(alert).toHaveBeenCalled());
    await act(async () => {
      alert.mock.calls[0][2][0].onPress();
      expect(await pending).toBe(false);
    });
    expect(accepted).not.toHaveBeenCalled();
    expect(chatSessionStore.addMessageToCurrentSession).not.toHaveBeenCalled();
    expect(completion).not.toHaveBeenCalled();
  });

  it('refuses a changed engine while gathering context before disclosure', async () => {
    let finish!: (value: ReturnType<typeof prepared>) => void;
    prepare.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve;
        }),
    );
    const hook = renderHook(() =>
      useChatSession({current: null}, textMessage.author, {id: 'assistant'}),
    );
    let pending!: Promise<boolean>;
    act(() => {
      pending = hook.result.current.handleSendPress(textMessage);
    });
    await waitFor(() => expect(prepare).toHaveBeenCalled());
    await act(async () => {
      modelStore.engine = {
        completion: jest.fn(),
        stopCompletion: jest.fn(async () => {}),
      };
      finish(prepared());
      expect(await pending).toBe(false);
    });
    expect(alert).not.toHaveBeenCalled();
    expect(completion).not.toHaveBeenCalled();
    expect(chatSessionStore.addMessageToCurrentSession).not.toHaveBeenCalled();
  });

  it('revoking cloud memory while disclosure is open cancels before sending', async () => {
    runInAction(() => {
      memoryStore.cloudChatMemoryEnabled = true;
    });
    prepare.mockResolvedValue({
      ...prepared(),
      snapshot: {
        documents: [],
        memories: [
          {
            id: 'private',
            title: 'Private memory',
            text: 'Saved detail',
            reason: 'pinned',
          },
        ],
      },
    });
    const hook = renderHook(() =>
      useChatSession({current: null}, textMessage.author, {id: 'assistant'}),
    );
    let pending!: Promise<boolean>;
    act(() => {
      pending = hook.result.current.handleSendPress(textMessage);
    });
    await waitFor(() => expect(alert).toHaveBeenCalled());
    await act(async () => {
      runInAction(() => {
        memoryStore.cloudChatMemoryEnabled = false;
      });
      expect(await pending).toBe(false);
    });
    expect(completion).not.toHaveBeenCalled();
    expect(chatSessionStore.addMessageToCurrentSession).not.toHaveBeenCalled();
  });
});
