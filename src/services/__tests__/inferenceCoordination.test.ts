import {act, renderHook, waitFor} from '@testing-library/react-native';
import {LlamaContext} from 'llama.rn';

import {textMessage} from '../../../jest/fixtures';
import {sessionFixtures} from '../../../jest/fixtures/chatSessions';
import {
  mockBasicModel,
  mockDefaultCompletionParams,
  mockLlamaContextParams,
  modelsList,
} from '../../../jest/fixtures/models';
import {useChatSession} from '../../hooks/useChatSession';
import {chatSessionStore, modelStore, uiStore} from '../../store';
import {memoryStore} from '../../store/MemoryStore';
import {routerStore} from '../../store/RouterStore';
import {chatSessionRepository} from '../../repositories/ChatSessionRepository';
import {runPatternTurn} from '../patternRunner';
import {defaultMemoryRuntime} from '../memory/runtimeDeps';
import {
  inferenceOwnership,
  MODEL_TASK_BUSY_MESSAGE,
} from '../inferenceOwnership';
import type {Pattern} from '../../store/PatternStore';
import {ModelOrigin} from '../../utils/types';
import * as route from '../router/resolveRoute';
import * as cloudTier from '../router/cloudTier';

// Both entry points and memory runtime use the same stores, as in the app.
jest.mock('../../store/ModelStore', () => ({
  modelStore: require('../../store').modelStore,
}));
jest.mock('../../store/ChatSessionStore', () => ({
  chatSessionStore: require('../../store').chatSessionStore,
}));

const pattern: Pattern = {
  id: 'summary',
  name: 'Summary',
  description: '',
  category: 'Summarize',
  systemPrompt: 'Summarize the input.',
  userTemplate: '{{input}}',
  suggestedTalents: [],
  isFree: true,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {promise, resolve, reject};
}

function chat() {
  return renderHook(() =>
    useChatSession({current: null}, textMessage.author, {id: 'assistant'}),
  ).result;
}

beforeEach(() => {
  jest.clearAllMocks();
  // Preflight can reject before a queued write/settings implementation is used.
  // Reset those queues, not just call counts, so one cancelled send cannot
  // supply a stale persistence callback to the next scenario.
  (chatSessionStore.addMessageToCurrentSession as jest.Mock)
    .mockReset()
    .mockResolvedValue(undefined);
  (chatSessionStore.getCurrentCompletionSettings as jest.Mock)
    .mockReset()
    .mockResolvedValue(mockDefaultCompletionParams);
  (chatSessionStore.resolveCompletionSettings as jest.Mock)
    .mockReset()
    .mockResolvedValue(mockDefaultCompletionParams);
  modelStore.setInferencing(false);
  modelStore.setIsStreaming(false);
  modelStore.models = modelsList as any;
  modelStore.activeModelId = undefined;
  modelStore.context = new LlamaContext(mockLlamaContextParams);
  modelStore.context!.completion = jest
    .fn()
    .mockResolvedValue({text: 'done', content: 'done'});
  modelStore.engine = {
    completion: jest.fn((params, onData) =>
      modelStore.context!.completion(params, onData),
    ),
    stopCompletion: jest.fn(async () => {}),
  };
  chatSessionStore.sessions = JSON.parse(JSON.stringify(sessionFixtures));
  chatSessionStore.activeSessionId = 'session-1';
  chatSessionStore.isGenerating = false;
  chatSessionStore.isPreparing = false;
  chatSessionStore.sessionNavigationRevision = 0;
  chatSessionStore.setNewChatSettingsSource = jest.fn();
  memoryStore.isConsolidating = false;
  routerStore.setRouterMode('session-1', 'manual');
  routerStore.setRouterMode(undefined, 'manual');
});

afterEach(() => {
  expect(inferenceOwnership.currentOwner).toBeNull();
  expect(chatSessionStore.isPreparing).toBe(false);
  jest.restoreAllMocks();
});

it('rejects chat and Pattern during a meeting summary before records or settings change', async () => {
  const lease = inferenceOwnership.acquire('meeting-summary', () => false);
  modelStore.setInferencing(true);
  const hook = chat();
  const before = chatSessionStore.activeSessionId;
  try {
    await hook.current.handleSendPress(textMessage);
    expect(await runPatternTurn(pattern, 'input')).toEqual({
      status: 'error',
      message: MODEL_TASK_BUSY_MESSAGE,
    });
    expect(chatSessionStore.addMessageToCurrentSession).not.toHaveBeenCalled();
    expect(chatSessionStore.createNewSession).not.toHaveBeenCalled();
    expect(chatSessionStore.resolveCompletionSettings).not.toHaveBeenCalled();
    expect(chatSessionStore.setNewChatSettingsSource).not.toHaveBeenCalled();
    expect(chatSessionStore.activeSessionId).toBe(before);
    expect(uiStore.setChatWarning).toHaveBeenCalledWith(
      expect.objectContaining({message: MODEL_TASK_BUSY_MESSAGE}),
    );
    await hook.current.handleStopPress();
    expect(modelStore.engine!.stopCompletion).not.toHaveBeenCalled();
    expect(chatSessionStore.setIsStopping).not.toHaveBeenCalled();
    expect(modelStore.inferencing).toBe(true);
  } finally {
    lease.release(() => modelStore.setInferencing(false));
  }
});

it('rejects chat and Pattern while memory consolidation owns the engine', async () => {
  memoryStore.isConsolidating = true;
  try {
    await chat().current.handleSendPress(textMessage);
    expect(await runPatternTurn(pattern, 'input')).toEqual({
      status: 'error',
      message: MODEL_TASK_BUSY_MESSAGE,
    });
    expect(chatSessionStore.addMessageToCurrentSession).not.toHaveBeenCalled();
    expect(chatSessionStore.createNewSession).not.toHaveBeenCalled();
  } finally {
    memoryStore.isConsolidating = false;
  }
});

it('reserves chat before awaiting user persistence, preventing simultaneous chat and Pattern starts', async () => {
  const pending = deferred<void>();
  (
    chatSessionStore.addMessageToCurrentSession as jest.Mock
  ).mockImplementationOnce(() => pending.promise);
  const first = chat();
  const second = chat();
  const send = first.current.handleSendPress(textMessage);
  try {
    expect(modelStore.inferencing).toBe(false);
    expect(inferenceOwnership.currentOwner).toBe('chat');
    expect(defaultMemoryRuntime.isBusy()).toBe(true);
    await second.current.handleSendPress(textMessage);
    expect(await runPatternTurn(pattern, 'input')).toEqual({
      status: 'error',
      message: MODEL_TASK_BUSY_MESSAGE,
    });
    expect(() =>
      inferenceOwnership.acquire('meeting-summary', () => false),
    ).toThrow(MODEL_TASK_BUSY_MESSAGE);
    // The lease is already held synchronously; persistence follows privacy,
    // settings and native token-budget preflight. Wait for that specific gate.
    await waitFor(() =>
      expect(chatSessionStore.addMessageToCurrentSession).toHaveBeenCalledTimes(
        1,
      ),
    );
    expect(chatSessionStore.createNewSession).not.toHaveBeenCalled();
  } finally {
    pending.resolve();
    await act(async () => {
      await send;
    });
  }
  expect(modelStore.inferencing).toBe(false);
});

it('holds Pattern ownership during settings preparation and releases after cancellation without a session', async () => {
  const pending = deferred<any>();
  (
    chatSessionStore.resolveCompletionSettings as jest.Mock
  ).mockImplementationOnce(() => pending.promise);
  const controller = new AbortController();
  const run = runPatternTurn(pattern, 'input', {signal: controller.signal});
  expect(inferenceOwnership.currentOwner).toBe('pattern');
  expect(modelStore.inferencing).toBe(false);
  expect(defaultMemoryRuntime.isBusy()).toBe(true);
  await chat().current.handleSendPress(textMessage);
  expect(await runPatternTurn(pattern, 'other')).toEqual({
    status: 'error',
    message: MODEL_TASK_BUSY_MESSAGE,
  });
  controller.abort();
  expect(inferenceOwnership.currentOwner).toBe('pattern');
  expect(chatSessionStore.createNewSession).not.toHaveBeenCalled();
  pending.resolve(mockDefaultCompletionParams);
  expect(await run).toEqual({
    status: 'error',
    message: 'Pattern run cancelled.',
  });
  expect(chatSessionStore.addMessageToCurrentSession).not.toHaveBeenCalled();
  expect(modelStore.engine!.completion).not.toHaveBeenCalled();
});

it('releases a failed Pattern preparation so a subsequent chat can run', async () => {
  (
    chatSessionStore.resolveCompletionSettings as jest.Mock
  ).mockRejectedValueOnce(new Error('settings failed'));
  expect(await runPatternTurn(pattern, 'input')).toEqual({
    status: 'error',
    message: 'settings failed',
  });
  expect(chatSessionStore.createNewSession).not.toHaveBeenCalled();
  expect(inferenceOwnership.currentOwner).toBeNull();
  const hook = chat();
  await act(async () => {
    await hook.current.handleSendPress(textMessage);
  });
  expect(modelStore.engine!.completion).toHaveBeenCalledTimes(1);
  expect(modelStore.inferencing).toBe(false);
});

it('cleans chat flags when completion preparation throws, preserving the previous assistant row', async () => {
  (
    chatSessionStore.getCurrentCompletionSettings as jest.Mock
  ).mockRejectedValueOnce(new Error('settings failed'));
  const deleteSpy = jest.spyOn(chatSessionRepository, 'deleteMessage');
  const hook = chat();
  await act(async () => {
    await hook.current.handleSendPress(textMessage);
  });
  expect(modelStore.inferencing).toBe(false);
  expect(chatSessionStore.isGenerating).toBe(false);
  expect(chatSessionStore.setIsGenerating).not.toHaveBeenCalledWith(true);
  expect(chatSessionStore.addMessageToCurrentSession).not.toHaveBeenCalled();
  expect(modelStore.engine!.completion).not.toHaveBeenCalled();
  expect(uiStore.setChatWarning).toHaveBeenCalledWith(
    expect.objectContaining({message: 'settings failed'}),
  );
  expect(deleteSpy).not.toHaveBeenCalled();
  expect(inferenceOwnership.currentOwner).toBeNull();
});

it('keeps ownership after Stop until native completion settles', async () => {
  const pending = deferred<any>();
  (modelStore.engine!.completion as jest.Mock).mockImplementationOnce(
    () => pending.promise,
  );
  const hook = chat();
  const send = hook.current.handleSendPress(textMessage);
  await waitFor(() => expect(modelStore.engine!.completion).toHaveBeenCalled());
  expect(chatSessionStore.isPreparing).toBe(false);
  await hook.current.handleStopPress();
  expect(modelStore.engine!.stopCompletion).toHaveBeenCalled();
  expect(inferenceOwnership.currentOwner).toBe('chat');
  expect(modelStore.inferencing).toBe(true);
  expect(await runPatternTurn(pattern, 'input')).toEqual({
    status: 'error',
    message: MODEL_TASK_BUSY_MESSAGE,
  });
  pending.resolve({text: 'partial', content: 'partial'});
  await act(async () => {
    await send;
  });
  expect(modelStore.inferencing).toBe(false);
  expect(chatSessionStore.setIsStopping).toHaveBeenLastCalledWith(false);
});

it('reserves Auto model selection without setting inferencing, and cancels before persisting input', async () => {
  const pending = deferred<void>();
  const remote = {
    ...mockBasicModel,
    id: 'srv/remote',
    origin: ModelOrigin.REMOTE,
    serverId: 'srv',
    remoteModelId: 'remote',
  };
  const target = {
    serverId: 'srv',
    remoteModelId: 'remote',
    serverName: 'Provider',
    isPlan: false,
    isOpenRouterAuto: false,
  };
  jest.spyOn(route, 'resolveRoute').mockReturnValue({
    tier: 'cloud',
    reasons: [],
    cloudTarget: target,
    score: 1,
    cloudUnavailable: false,
  });
  jest.spyOn(cloudTier, 'resolveCloudTargetFromModels').mockReturnValue(target);
  const previousRemoteModels = modelStore.remoteModels;
  (modelStore as any).remoteModels = [remote];
  routerStore.setRouterMode('session-1', 'auto');
  const select = jest
    .spyOn(modelStore, 'selectModel')
    .mockImplementation(async () => {
      expect(modelStore.inferencing).toBe(false);
      expect(defaultMemoryRuntime.isBusy()).toBe(true);
      await pending.promise;
    });
  const hook = chat();
  const send = hook.current.handleSendPress(textMessage);
  try {
    await waitFor(() => expect(select).toHaveBeenCalledWith(remote));
    expect(inferenceOwnership.currentOwner).toBe('chat');
    expect(chatSessionStore.addMessageToCurrentSession).not.toHaveBeenCalled();
    await chat().current.handleSendPress(textMessage);
    expect(await runPatternTurn(pattern, 'input')).toEqual({
      status: 'error',
      message: MODEL_TASK_BUSY_MESSAGE,
    });
    expect(select).toHaveBeenCalledTimes(1);
    await hook.current.handleStopPress();
    expect(inferenceOwnership.currentOwner).toBe('chat');
    expect(modelStore.engine!.stopCompletion).not.toHaveBeenCalled();
  } finally {
    pending.resolve();
    await act(async () => {
      await send;
    });
    (modelStore as any).remoteModels = previousRemoteModels;
  }
  expect(chatSessionStore.addMessageToCurrentSession).not.toHaveBeenCalled();
  expect(modelStore.engine!.completion).not.toHaveBeenCalled();
  expect(chatSessionStore.setIsStopping).toHaveBeenLastCalledWith(false);
});

it('runs and releases a Pattern normally after completing preparation', async () => {
  expect(await runPatternTurn(pattern, 'input')).toEqual({
    status: 'ok',
    sessionId: 'session-1',
  });
  expect(modelStore.engine!.completion).toHaveBeenCalledTimes(1);
  expect(chatSessionStore.addMessageToCurrentSession).toHaveBeenCalledTimes(2);
  expect(modelStore.inferencing).toBe(false);
  expect(chatSessionStore.setIsGenerating).toHaveBeenLastCalledWith(false);
  expect(inferenceOwnership.currentOwner).toBeNull();
});

it.each(['selection', 'fresh-chat reset'])(
  'does not write the assistant into a new target after %s during settings preparation',
  async change => {
    const pending = deferred<any>();
    (
      chatSessionStore.getCurrentCompletionSettings as jest.Mock
    ).mockImplementationOnce(() => pending.promise);
    const hook = chat();
    const send = hook.current.handleSendPress(textMessage);
    await waitFor(() =>
      expect(chatSessionStore.getCurrentCompletionSettings).toHaveBeenCalled(),
    );
    expect(chatSessionStore.isPreparing).toBe(true);
    if (change === 'selection') {
      chatSessionStore.activeSessionId = 'session-2';
    }
    chatSessionStore.sessionNavigationRevision += 1;
    pending.resolve(mockDefaultCompletionParams);
    await act(async () => {
      await send;
    });
    // Settings are resolved before the user row is admitted. A navigation
    // change at this gate must leave both the source and destination untouched.
    expect(chatSessionStore.addMessageToCurrentSession).not.toHaveBeenCalled();
    expect(chatSessionStore.createNewSession).not.toHaveBeenCalled();
    expect(modelStore.engine!.completion).not.toHaveBeenCalled();
    expect(uiStore.setChatWarning).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('active chat changed'),
      }),
    );
  },
);

it('rejects Pattern preparation after a null-to-null reset before creating a session', async () => {
  chatSessionStore.activeSessionId = null;
  const pending = deferred<any>();
  (
    chatSessionStore.resolveCompletionSettings as jest.Mock
  ).mockImplementationOnce(() => pending.promise);
  const run = runPatternTurn(pattern, 'input');
  expect(chatSessionStore.isPreparing).toBe(true);
  chatSessionStore.sessionNavigationRevision += 1;
  pending.resolve(mockDefaultCompletionParams);
  expect(await run).toEqual({
    status: 'error',
    message: expect.stringContaining('active chat changed'),
  });
  expect(chatSessionStore.createNewSession).not.toHaveBeenCalled();
  expect(chatSessionStore.addMessageToCurrentSession).not.toHaveBeenCalled();
});

it('does not adopt a different session when an older selection commits during user persistence', async () => {
  const pending = deferred<void>();
  (
    chatSessionStore.addMessageToCurrentSession as jest.Mock
  ).mockImplementationOnce(() => pending.promise);
  const hook = chat();
  const send = hook.current.handleSendPress(textMessage);
  await waitFor(() =>
    expect(chatSessionStore.addMessageToCurrentSession).toHaveBeenCalledTimes(
      1,
    ),
  );
  expect(chatSessionStore.isPreparing).toBe(true);
  expect(inferenceOwnership.currentOwner).toBe('chat');
  chatSessionStore.activeSessionId = 'session-2';
  pending.resolve();
  await act(async () => {
    await send;
  });
  expect(chatSessionStore.addMessageToCurrentSession).toHaveBeenCalledTimes(1);
  expect(modelStore.engine!.completion).not.toHaveBeenCalled();
});

it('permits the first user message to create its own session and pin the assistant there', async () => {
  chatSessionStore.activeSessionId = null;
  (
    chatSessionStore.addMessageToCurrentSession as jest.Mock
  ).mockImplementationOnce(async () => {
    chatSessionStore.sessionNavigationRevision += 2;
    chatSessionStore.activeSessionId = 'session-1';
  });
  const hook = chat();
  const accepted = jest.fn();
  await act(async () => {
    expect(await hook.current.handleSendPress(textMessage, accepted)).toBe(
      true,
    );
  });
  expect(accepted).toHaveBeenCalledTimes(1);
  expect(chatSessionStore.activeSessionId).toBe('session-1');
  expect(chatSessionStore.addMessageToCurrentSession).toHaveBeenCalledTimes(2);
  const writes = (chatSessionStore.addMessageToCurrentSession as jest.Mock).mock
    .calls;
  expect(writes[0][0]).toMatchObject({type: 'text', text: textMessage.text});
  expect(writes[1][0]).toMatchObject({
    type: 'assistant_turn',
    metadata: {memoryScope: 'global'},
  });
  expect(modelStore.engine!.completion).toHaveBeenCalledTimes(1);
  expect(uiStore.setChatWarning).not.toHaveBeenCalled();
});
