/**
 * PatternRunner — executes a curated Pattern through the existing agent
 * pipeline and persists the result as a ChatSession.
 *
 * This mirrors src/hooks/useChatSession.ts's turn pipeline (engine
 * selection, param building, runAgent event loop, message persistence)
 * but is UI-free: no React, no TTS streaming, no chat-input coupling.
 *
 * Engine selection is identical to chat: `modelStore.engine` /
 * `modelStore.contextId`, which ModelStore maintains for both the
 * on-device llama.rn path and the BYOK remote (OpenAI-compatible) path.
 * We deliberately do NOT read ServerStore here — that store is owned by
 * another workstream; ModelStore already abstracts local vs remote.
 *
 * Reused (not reimplemented):
 * - runAgent (+ agentStateReducer, trigger markers) from services/agent
 * - deriveToolSchemas / collectSystemPromptFragments / seedReadUrlAllowlist
 *   / talentRegistry from services/talents
 * - assembleMessages from utils/systemPromptResolver
 * - chatSessionStore + chatSessionRepository for session/message persistence
 */

import mustache from 'mustache';
import {runInAction, toJS} from 'mobx';
import type {JinjaFormattedChatResult} from 'llama.rn';

import {chatSessionRepository} from '../repositories/ChatSessionRepository';
import {
  injectAttachmentIntoInput,
  type DocumentAttachment,
} from './documentIngestion';

import {randId} from '../utils';
import {user, assistant} from '../utils/chat';
import {modelStore} from '../store/ModelStore';
import {chatSessionStore} from '../store/ChatSessionStore';
import {memoryStore} from '../store/MemoryStore';
import {inferenceOwnership} from './inferenceOwnership';
import {resolveReasoningCapability} from '../utils/reasoningCapability';

import {MessageType, ModelOrigin} from '../utils/types';
import {assembleMessages} from '../utils/systemPromptResolver';
import {convertToChatMessages} from '../utils/chat';
import {activateKeepAwake, deactivateKeepAwake} from '../utils/keepAwake';
import {
  toApiCompletionParams,
  type ApiCompletionParams,
  type CompletionParams,
  type CompletionResult,
  type CompletionResultSnapshot,
} from '../utils/completionTypes';
import {
  collectSystemPromptFragments,
  deriveToolSchemas,
  expandTalentNamesForDispatch,
  seedReadUrlAllowlist,
  talentRegistry,
} from './talents';
import type {ToolDefinition} from './talents/types';
import {
  agentStateReducer,
  createTriggerMarkerCache,
  DEFAULT_MAX_TURNS,
  initialAgentUiState,
  runAgent,
  type AgentEvent,
  type AgentUiState,
} from './agent';

import type {Pattern} from '../store/PatternStore';

export type PatternRunResult =
  | {status: 'ok'; sessionId: string}
  | {status: 'no-model'}
  | {status: 'error'; message: string};

export interface RunPatternOptions {
  /** AbortSignal for Stop support; the runner owns engine.stopCompletion. */
  signal?: AbortSignal;
  /**
   * Optional extracted document (M3 ingestion). Its text is prepended to the
   * rendered user message as a delimited block; the block is persisted as
   * part of the message, exactly like chat input.
   */
  attachment?: DocumentAttachment;
}

function deriveSnapshotFromResult(
  result: CompletionResult,
  isRemote: boolean,
): CompletionResultSnapshot {
  const used =
    result.tokens_evaluated === undefined
      ? undefined
      : result.tokens_evaluated + (result.tokens_predicted ?? 0);
  const finishReason =
    isRemote && result.stopped_limit === 1 ? 'length' : undefined;
  const contextFull =
    result.context_full === true ||
    result.truncated === true ||
    finishReason === 'length';
  return {
    content: result.content,
    reasoning_content: result.reasoning_content,
    used,
    contextFull,
    tokensPredicted: result.tokens_predicted,
    finishReason,
    isRemote,
  };
}

async function applyEventToStore(
  event: AgentEvent,
  ctx: {messageId: string; sessionId: string},
): Promise<void> {
  switch (event.type) {
    case 'run_started':
    case 'marker_seen':
    case 'tool_call_started':
      return;
    case 'step_started':
      await chatSessionStore.pushAgentStep(ctx.messageId, ctx.sessionId, {
        partial: true,
      });
      return;
    case 'token': {
      if (!modelStore.isStreaming) {
        modelStore.setIsStreaming(true);
      }
      const partial: Partial<MessageType.AssistantTurn['steps'][number]> = {};
      if (event.delta.content) {
        partial.content = event.delta.content.replace(/^\s+/, '');
      }
      if (event.delta.reasoningContent) {
        partial.reasoningContent = event.delta.reasoningContent;
      }
      if (Object.keys(partial).length > 0) {
        chatSessionStore.updateActiveStepStreaming(
          ctx.messageId,
          ctx.sessionId,
          partial,
        );
      }
      return;
    }
    case 'tool_call_finished':
      await chatSessionStore.appendToolOutcome(
        ctx.messageId,
        ctx.sessionId,
        event.outcome,
      );
      return;
    case 'step_finished':
      if (event.toolCalls && event.toolCalls.length > 0) {
        await chatSessionStore.appendToolCall(
          ctx.messageId,
          ctx.sessionId,
          event.toolCalls,
        );
      }
      await chatSessionStore.finalizeActiveStep(ctx.messageId, ctx.sessionId);
      return;
    case 'run_finished': {
      const finalResult = event.result.finalResult;
      const isRemote = modelStore.activeModel?.origin === ModelOrigin.REMOTE;
      const snapshot = deriveSnapshotFromResult(finalResult, isRemote);
      await chatSessionStore.updateMessage(ctx.messageId, ctx.sessionId, {
        metadata: {
          timings: finalResult.timings ?? {},
          copyable: true,
          completionResult: snapshot,
          ...(event.result.hitMaxTurns ? {hitMaxTurns: true} : {}),
        },
      });
      chatSessionStore.recordCompletionSnapshot(snapshot);
      return;
    }
    case 'run_failed':
      return;
    default: {
      const _exhaustive: never = event;
      return _exhaustive;
    }
  }
}

/**
 * Run a pattern against user input. Creates a new ChatSession titled with
 * the pattern name, persists the rendered user message, streams the agent
 * run into an assistant turn, and saves everything — exactly like a chat
 * turn, minus the chat UI.
 */
export async function runPatternTurn(
  pattern: Pattern,
  input: string,
  opts: RunPatternOptions = {},
): Promise<PatternRunResult> {
  // Reserve before settings/session preparation yields to another task.
  let lease;
  try {
    lease = inferenceOwnership.acquire(
      'pattern',
      () =>
        modelStore.inferencing ||
        chatSessionStore.isGenerating ||
        memoryStore.isConsolidating,
    );
  } catch (error) {
    return {status: 'error', message: (error as Error).message};
  }
  chatSessionStore.setIsPreparing(true);
  let navigationRevision = chatSessionStore.sessionNavigationRevision;
  let selectedSessionId = chatSessionStore.activeSessionId;
  const assertSameSession = () => {
    if (
      chatSessionStore.sessionNavigationRevision !== navigationRevision ||
      chatSessionStore.activeSessionId !== selectedSessionId
    ) {
      throw new Error(
        'The active chat changed. Run the Pattern again from the selected chat.',
      );
    }
  };
  let sessionId: string | undefined;
  let messageId: string | undefined;
  let generationStarted = false;
  let keepAwake = false;
  const checkCancelled = () => {
    if (opts.signal?.aborted) {
      throw new Error('Pattern run cancelled.');
    }
  };
  try {
    checkCancelled();
    // Engine selection mirrors useChatSession.handleSendPress exactly:
    // the active model (local llama.rn or remote BYOK) owns the engine.
    const engine = modelStore.engine;
    const contextId = modelStore.contextId;
    if (!engine || !contextId) {
      return {status: 'no-model'};
    }

    const userText = injectAttachmentIntoInput(
      mustache.render(pattern.userTemplate || '{{input}}', {input}),
      opts.attachment,
    );

    // Resolve base settings the same way a new chat does (system defaults +
    // the user's global new-chat settings), then pin the pattern's talents.
    const baseSettings = await chatSessionStore.resolveCompletionSettings(
      undefined,
      undefined,
    );
    checkCancelled();
    assertSameSession();
    const tools = deriveToolSchemas(pattern.suggestedTalents);
    const runSettings = {
      ...baseSettings,
      ...(tools.length > 0 ? {tools} : {}),
    };

    // Birth the session as 'custom' so follow-up sends in this session keep
    // the pattern's tool set (resolveCompletionSettings returns the session
    // snapshot verbatim for custom sessions). Temporarily detach the user's
    // staged new-chat pal/settings-source so the pattern session isn't bound
    // to them; both are restored afterwards. createNewSession clears the
    // staged pal itself, so restore defensively in `finally`.
    const prevSettingsSource = chatSessionStore.newChatSettingsSource;
    const prevStagedPalId = chatSessionStore.newChatPalId;
    runInAction(() => {
      chatSessionStore.setNewChatSettingsSource('custom');
      chatSessionStore.newChatPalId = undefined;
    });
    try {
      await chatSessionStore.createNewSession(pattern.name, [], runSettings);
    } finally {
      runInAction(() => {
        chatSessionStore.setNewChatSettingsSource(prevSettingsSource);
        chatSessionStore.newChatPalId = prevStagedPalId;
      });
    }

    checkCancelled();
    navigationRevision = chatSessionStore.sessionNavigationRevision;
    selectedSessionId = chatSessionStore.activeSessionId;
    sessionId = chatSessionStore.activeSessionId ?? undefined;
    if (!sessionId) {
      return {status: 'error', message: 'Failed to create chat session'};
    }

    const conversationId = randId();
    const textMessage: MessageType.Text = {
      author: user,
      createdAt: Date.now(),
      id: '',
      text: userText,
      type: 'text',
      metadata: {
        contextId,
        conversationId,
        copyable: true,
      },
    };
    await chatSessionStore.addMessageToCurrentSession(textMessage);
    assertSameSession();

    const currentMessages = toJS(chatSessionStore.currentSessionMessages);

    // Build the turn the same way useChatSession.prepareCompletion does
    // (text-only: patterns have no image input).
    const stopWords = toJS(modelStore.activeModel?.stopWords);
    const chatMessages = convertToChatMessages(
      currentMessages.filter(msg => msg.type !== 'image'),
      false,
    );
    const sessionToolNames = (
      (runSettings.tools as ToolDefinition[]) ?? []
    ).map(tool => tool.function?.name ?? '');
    const systemPromptFragments = collectSystemPromptFragments(
      sessionToolNames,
      {
        now: new Date(),
        maxToolTurns: DEFAULT_MAX_TURNS,
      },
    );
    const messages = assembleMessages(
      [{role: 'system', content: pattern.systemPrompt}],
      systemPromptFragments,
      [...chatMessages, {role: 'user', content: userText}],
    );
    seedReadUrlAllowlist(messages, currentMessages);

    const completionParamsWithAppProps = {
      ...runSettings,
      messages,
      stop: stopWords,
    };

    const cleanCompletionParams = toApiCompletionParams(
      completionParamsWithAppProps as CompletionParams,
    );

    // reasoning_format 'auto' mirrors chat: no-op for non-reasoning models,
    // extracts reasoning_content for reasoning ones. Remote reasoning
    // capability normally comes from ServerStore (another workstream's
    // area); pass an empty map so remote models fall back to 'unknown',
    // which keeps the enable_thinking:false hint behavior identical to
    // chat's for unknown-capability models.
    const isReasoningCapable =
      resolveReasoningCapability(modelStore.activeModel, {}).isReasoning !==
      'no';
    cleanCompletionParams.reasoning_format = 'auto';
    if (isReasoningCapable && !cleanCompletionParams.enable_thinking) {
      cleanCompletionParams.chat_template_kwargs = {
        ...cleanCompletionParams.chat_template_kwargs,
        enable_thinking: false,
      };
    }
    const reasoningEffort = cleanCompletionParams.reasoning?.effort;
    if (reasoningEffort) {
      cleanCompletionParams.chat_template_kwargs = {
        ...cleanCompletionParams.chat_template_kwargs,
        reasoning_effort: reasoningEffort,
      };
    }

    // Empty assistant turn up-front (mirrors prepareCompletion) so the
    // streaming writer has a row from the first token.
    const emptyTurn: MessageType.AssistantTurn = {
      author: assistant,
      createdAt: Date.now(),
      id: '',
      type: 'assistant_turn',
      steps: [],
      metadata: {contextId, conversationId},
    };
    await chatSessionStore.addMessageToCurrentSession(emptyTurn);
    messageId = emptyTurn.id;
    checkCancelled();
    assertSameSession();

    generationStarted = true;
    modelStore.setInferencing(true);
    modelStore.setIsStreaming(false);
    chatSessionStore.setIsGenerating(true);
    try {
      activateKeepAwake();
      keepAwake = true;
    } catch (error) {
      console.error('Failed to activate keep awake during pattern run:', error);
    }

    // Trigger markers only apply to the local path (mirrors chat).
    const markerCache = createTriggerMarkerCache();
    let triggerMarkers: string[] = [];
    const localContext = modelStore.context;
    if (localContext) {
      try {
        triggerMarkers = await markerCache.getMarkers(
          String(localContext.id),
          (cleanCompletionParams.tools as ToolDefinition[] | undefined) ?? [],
          () =>
            localContext.getFormattedChat(
              cleanCompletionParams.messages ?? [],
              undefined,
              {tools: cleanCompletionParams.tools, jinja: true},
            ) as Promise<JinjaFormattedChatResult>,
        );
      } catch (e) {
        console.warn(
          '[pattern] trigger marker compute failed; falling back',
          e,
        );
      }
    }

    let uiState: AgentUiState = initialAgentUiState;

    checkCancelled();
    assertSameSession();
    chatSessionStore.setIsPreparing(false);
    const events = runAgent({
      engine,
      initialParams: cleanCompletionParams as ApiCompletionParams,
      // Expand wildcards (composio → composio_*) so the dispatch gate
      // admits the same tools deriveToolSchemas advertised above.
      allowedTalentNames: expandTalentNamesForDispatch(
        pattern.suggestedTalents,
      ),
      talentLookup: name => talentRegistry.get(name),
      triggerMarkers,
      messageId,
      signal: opts.signal,
    });

    // Same macrotask yield as chat: keeps Stop taps dispatching during
    // long streams.
    let lastYieldTs = performance.now();
    const YIELD_INTERVAL_MS = 100;

    for await (const event of events) {
      if (opts.signal?.aborted && event.type === 'token') {
        continue;
      }
      const nextUiState = agentStateReducer(uiState, event);
      if (nextUiState !== uiState) {
        uiState = nextUiState;
        chatSessionStore.setAgentUiState(nextUiState);
      }
      await applyEventToStore(event, {messageId, sessionId});

      if (performance.now() - lastYieldTs >= YIELD_INTERVAL_MS) {
        await new Promise(resolve => setTimeout(resolve, 0));
        lastYieldTs = performance.now();
      }

      if (event.type === 'run_failed') {
        throw event.error;
      }
    }

    return {status: 'ok', sessionId};
  } catch (error) {
    console.error('Pattern run failed:', error);
    // Rollback: keep partial content tagged as interrupted; delete the
    // empty turn when nothing streamed (mirrors useChatSession).
    if (messageId && sessionId) {
      chatSessionStore.flushStreamingUpdate();
    }
    const session = chatSessionStore.sessions.find(s => s.id === sessionId);
    const currentMsg = session?.messages.find(msg => msg.id === messageId);
    const hasPartialContent =
      currentMsg?.type === 'assistant_turn' &&
      ((currentMsg as MessageType.AssistantTurn).steps ?? []).some(
        s => (s.content?.length ?? 0) > 0 || (s.toolCalls?.length ?? 0) > 0,
      );
    try {
      if (!messageId || !sessionId) {
        // Preparation failed before an assistant turn was created.
      } else if (hasPartialContent) {
        await chatSessionStore.updateMessage(messageId, sessionId, {
          ...(currentMsg?.type === 'assistant_turn'
            ? {steps: (currentMsg as MessageType.AssistantTurn).steps}
            : {}),
          metadata: {interrupted: true, copyable: true},
        });
      } else {
        chatSessionStore.cancelStreamingUpdate(messageId);
        await chatSessionRepository.deleteMessage(messageId);
        if (session) {
          runInAction(() => {
            session.messages = session.messages.filter(
              msg => msg.id !== messageId,
            );
          });
        }
      }
    } catch (cleanupError) {
      console.error('Failed to roll back failed pattern run:', cleanupError);
    }
    return {
      status: 'error',
      message: error instanceof Error ? error.message : String(error),
    };
  } finally {
    lease.release(() => {
      chatSessionStore.setIsPreparing(false);
      if (generationStarted) {
        modelStore.setInferencing(false);
        modelStore.setIsStreaming(false);
        chatSessionStore.setIsGenerating(false);
        chatSessionStore.setAgentUiState(initialAgentUiState);
      }
      if (keepAwake) {
        try {
          deactivateKeepAwake();
        } catch (error) {
          console.error(
            'Failed to deactivate keep awake after pattern run:',
            error,
          );
        }
      }
    });
  }
}
