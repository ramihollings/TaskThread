jest.unmock('../ChatSessionStore');

import {chatSessionStore, defaultCompletionSettings} from '../ChatSessionStore';
import {chatSessionRepository} from '../../repositories/ChatSessionRepository';
import {AgentStep, AgentToolOutcome, MessageType} from '../../utils/types';
import {initialAgentUiState} from '../../services/agent';

jest.spyOn(chatSessionRepository, 'updateMessage');
jest.spyOn(chatSessionRepository, 'updateSessionTitle');

const author = {id: 'assistant'};

function makeAssistantTurn(
  steps: AgentStep[] = [],
  overrides: Partial<MessageType.AssistantTurn> = {},
): MessageType.AssistantTurn {
  return {
    id: 'turn-1',
    type: 'assistant_turn',
    author,
    createdAt: 1700000000000,
    steps,
    metadata: {copyable: true},
    ...overrides,
  };
}

describe('ChatSessionStore — AssistantTurn extensions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    chatSessionStore.sessions = [];
    chatSessionStore.activeSessionId = null;
    chatSessionStore.agentUiState = {...initialAgentUiState};
    (chatSessionRepository.updateMessage as jest.Mock).mockResolvedValue(true);
    (chatSessionRepository.updateSessionTitle as jest.Mock).mockResolvedValue(
      undefined,
    );
  });

  // ---------- agentUiState + isGeneratingToolCall computed ----------

  describe('agentUiState + isGeneratingToolCall (@computed)', () => {
    it('isGeneratingToolCall is computed from agentUiState.status', () => {
      chatSessionStore.setAgentUiState({
        status: 'generating_tool_call',
        pendingTalentNames: ['calculate'],
        hitMaxTurns: false,
      });
      expect(chatSessionStore.isGeneratingToolCall).toBe(true);

      chatSessionStore.setAgentUiState({
        status: 'streaming_text',
        pendingTalentNames: [],
        hitMaxTurns: false,
      });
      expect(chatSessionStore.isGeneratingToolCall).toBe(false);
    });

    it('setAgentUiState replaces the whole state object', () => {
      const next = {
        status: 'executing_tool' as const,
        pendingTalentNames: ['render_html'],
        hitMaxTurns: false,
      };
      chatSessionStore.setAgentUiState(next);
      expect(chatSessionStore.agentUiState).toEqual(next);
    });
  });

  // ---------- pushAgentStep / appendToolOutcome / finalizeActiveStep ----------

  describe('pushAgentStep', () => {
    it('appends a new step to an assistant_turn message and persists steps wholesale', async () => {
      const turn = makeAssistantTurn([{content: 'first'}]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: 'Session',
          date: new Date().toISOString(),
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      const newStep: AgentStep = {partial: true};
      await chatSessionStore.pushAgentStep(turn.id, 'session1', newStep);

      const updated = chatSessionStore.sessions[0]
        .messages[0] as MessageType.AssistantTurn;
      expect(updated.steps).toHaveLength(2);
      expect(updated.steps[1]).toEqual(newStep);

      expect(chatSessionRepository.updateMessage).toHaveBeenCalledWith(
        turn.id,
        {steps: updated.steps},
      );
    });

    it('is a no-op when the message is not an assistant_turn', async () => {
      const textMsg: MessageType.Text = {
        id: 'm1',
        type: 'text',
        text: 'hi',
        author,
        createdAt: 1,
      };
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: 'Session',
          date: '',
          messages: [textMsg],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      await chatSessionStore.pushAgentStep('m1', 'session1', {partial: true});
      expect(chatSessionRepository.updateMessage).not.toHaveBeenCalled();
    });

    it('flushes any pending streaming update onto the OLD lastIdx before adding the new step (regression: stale throttle leaked step-0 content into step-1)', async () => {
      // Simulates: final token for step 0 schedules a throttled write,
      // step_finished + tool events run synchronously, step_started(1)
      // pushes a new step. Without the flush, the timer fires later
      // and applies step 0's pending content to step 1 (which is now
      // lastIdx) — producing the duplicate-text-after-preview regression.
      jest.useFakeTimers();
      const dateNowSpy = jest.spyOn(Date, 'now').mockReturnValue(2_000_000);
      try {
        // Force the throttle to schedule a setTimeout (rather than
        // applying inline) by setting lastStreamingUpdateTime to "just
        // now" — so the first updateActiveStepStreaming call goes
        // through the timer path.
        (chatSessionStore as any).lastStreamingUpdateTime = 2_000_000;
        (chatSessionStore as any).pendingStreamingUpdate = null;
        if ((chatSessionStore as any).streamingThrottleTimer) {
          clearTimeout((chatSessionStore as any).streamingThrottleTimer);
          (chatSessionStore as any).streamingThrottleTimer = null;
        }

        const turn = makeAssistantTurn([
          {content: "I'll generate the page", partial: true},
        ]);
        chatSessionStore.sessions = [
          {
            id: 'session1',
            title: '',
            date: '',
            messages: [turn],
            completionSettings: defaultCompletionSettings,
            settingsSource: 'pal',
          },
        ];
        chatSessionStore.activeSessionId = 'session1';

        // Schedule a pending streaming update for step 0.
        chatSessionStore.updateActiveStepStreaming(turn.id, 'session1', {
          content: "I'll generate the page",
        });
        expect((chatSessionStore as any).pendingStreamingUpdate).not.toBeNull();
        expect((chatSessionStore as any).streamingThrottleTimer).not.toBeNull();

        // Now push step 1 BEFORE the throttle fires. The flush must
        // drain the pending write onto step 0 first.
        await chatSessionStore.pushAgentStep(turn.id, 'session1', {
          partial: true,
        });

        const updated = chatSessionStore.sessions[0]
          .messages[0] as MessageType.AssistantTurn;
        expect(updated.steps).toHaveLength(2);
        // Step 0 keeps its content (flushed onto the right step).
        expect(updated.steps[0].content).toBe("I'll generate the page");
        // Step 1 is empty (NOT polluted with step 0's content).
        expect(updated.steps[1].content).toBeUndefined();
        // Pending slot drained.
        expect((chatSessionStore as any).pendingStreamingUpdate).toBeNull();
        expect((chatSessionStore as any).streamingThrottleTimer).toBeNull();
      } finally {
        dateNowSpy.mockRestore();
        jest.useRealTimers();
      }
    });
  });

  describe('appendToolOutcome', () => {
    it('#6 appends outcome onto the active (last) step of an assistant_turn', async () => {
      const initialStep: AgentStep = {
        content: 'thinking',
        toolCalls: [{id: 'c0', function: {name: 'calculate', arguments: '{}'}}],
      };
      const turn = makeAssistantTurn([{content: 'preamble'}, initialStep]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: 'Session',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      const outcome: AgentToolOutcome = {
        callId: 'c0',
        toolName: 'calculate',
        result: {type: 'text', summary: '42'},
        responseContent: '42',
      };
      await chatSessionStore.appendToolOutcome(turn.id, 'session1', outcome);

      const updated = chatSessionStore.sessions[0]
        .messages[0] as MessageType.AssistantTurn;
      // Earlier step untouched.
      expect(updated.steps[0]).toEqual({content: 'preamble'});
      // Last step gets the outcome appended.
      expect(updated.steps[1].toolOutcomes).toEqual([outcome]);
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledWith(
        turn.id,
        {steps: updated.steps},
      );
    });

    it('returns silently when there are no steps yet', async () => {
      const turn = makeAssistantTurn([]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: '',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      await chatSessionStore.appendToolOutcome(turn.id, 'session1', {
        callId: 'c0',
        toolName: 'calculate',
        result: {type: 'text', summary: '0'},
        responseContent: '0',
      });
      expect(chatSessionRepository.updateMessage).not.toHaveBeenCalled();
    });
  });

  describe('appendToolCall', () => {
    it('writes step.toolCalls with ids that match outcomes appended afterwards', async () => {
      const turn = makeAssistantTurn([
        {content: 'preamble'},
        {content: 'thinking', partial: true},
      ]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: 'Session',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      // Runner-normalized calls (synthetic ids reconciled).
      const calls = [
        {
          id: 'call_seed_0',
          type: 'function' as const,
          function: {name: 'calculate', arguments: '{}'},
        },
      ];
      await chatSessionStore.appendToolCall(turn.id, 'session1', calls);

      // Outcome arrives with the same id (runner uses the same
      // normalized id for both events).
      const outcome: AgentToolOutcome = {
        callId: 'call_seed_0',
        toolName: 'calculate',
        result: {type: 'text', summary: '42'},
        responseContent: '42',
      };
      await chatSessionStore.appendToolOutcome(turn.id, 'session1', outcome);

      const updated = chatSessionStore.sessions[0]
        .messages[0] as MessageType.AssistantTurn;
      // Earlier step untouched.
      expect(updated.steps[0]).toEqual({content: 'preamble'});
      // Last step has both toolCalls and the outcome with matching id.
      const lastStep = updated.steps[1];
      expect(lastStep.toolCalls).toEqual(calls);
      expect(lastStep.toolOutcomes).toEqual([outcome]);
      // Single-writer invariant: ids match by construction.
      expect(lastStep.toolCalls?.[0].id).toBe(
        lastStep.toolOutcomes?.[0].callId,
      );
    });

    it('replaces (does not merge) the active step toolCalls', async () => {
      // Even if a stale toolCalls array somehow exists on the active
      // step, appendToolCall replaces it wholesale with the runner's
      // authoritative list.
      const stale = [
        {
          id: 'stale',
          type: 'function' as const,
          function: {name: 'old', arguments: '{}'},
        },
      ];
      const turn = makeAssistantTurn([
        {content: 'thinking', partial: true, toolCalls: stale},
      ]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: '',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      const fresh = [
        {
          id: 'call_fresh_0',
          type: 'function' as const,
          function: {name: 'calculate', arguments: '{}'},
        },
      ];
      await chatSessionStore.appendToolCall(turn.id, 'session1', fresh);

      const updated = chatSessionStore.sessions[0]
        .messages[0] as MessageType.AssistantTurn;
      expect(updated.steps[0].toolCalls).toEqual(fresh);
    });

    it('returns silently when there are no steps yet', async () => {
      const turn = makeAssistantTurn([]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: '',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      await chatSessionStore.appendToolCall(turn.id, 'session1', [
        {
          id: 'c0',
          type: 'function',
          function: {name: 'calculate', arguments: '{}'},
        },
      ]);
      expect(chatSessionRepository.updateMessage).not.toHaveBeenCalled();
    });
  });

  describe('finalizeActiveStep', () => {
    it('marks the last step as partial=false and persists wholesale', async () => {
      const turn = makeAssistantTurn([
        {content: 'preamble'},
        {content: 'final', partial: true},
      ]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: '',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      await chatSessionStore.finalizeActiveStep(turn.id, 'session1');

      const updated = chatSessionStore.sessions[0]
        .messages[0] as MessageType.AssistantTurn;
      expect(updated.steps[0]).toEqual({content: 'preamble'});
      expect(updated.steps[1].partial).toBe(false);
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledWith(
        turn.id,
        {steps: updated.steps},
      );
    });
  });

  // ---------- updateActiveStepStreaming + throttle-share ----------

  describe('updateActiveStepStreaming', () => {
    let mockTime: number;
    let dateNowSpy: jest.SpyInstance;

    beforeEach(() => {
      mockTime = 2000000;
      dateNowSpy = jest.spyOn(Date, 'now').mockImplementation(() => mockTime);
      jest.useFakeTimers();
      (chatSessionStore as any).lastStreamingUpdateTime = 0;
      (chatSessionStore as any).pendingStreamingUpdate = null;
      if ((chatSessionStore as any).streamingThrottleTimer) {
        clearTimeout((chatSessionStore as any).streamingThrottleTimer);
        (chatSessionStore as any).streamingThrottleTimer = null;
      }
    });

    afterEach(() => {
      jest.useRealTimers();
      dateNowSpy.mockRestore();
    });

    it('#5 merges into steps[steps.length - 1] only; earlier steps untouched', () => {
      const turn = makeAssistantTurn([
        {content: 'first', partial: false},
        {content: '', partial: true},
      ]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: '',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      chatSessionStore.updateActiveStepStreaming(turn.id, 'session1', {
        content: 'streaming text',
      });
      const updated = chatSessionStore.sessions[0]
        .messages[0] as MessageType.AssistantTurn;
      // Earlier step untouched.
      expect(updated.steps[0]).toEqual({content: 'first', partial: false});
      // Active step has streaming content.
      expect(updated.steps[1].content).toBe('streaming text');
      expect(updated.steps[1].partial).toBe(true);
    });

    it('#7 reuses the same throttle slot as updateMessageStreaming (per-token writes coalesce, not stack)', () => {
      const turn = makeAssistantTurn([{content: '', partial: true}]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: '',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      // First call: applies immediately (no throttle active).
      chatSessionStore.updateActiveStepStreaming(turn.id, 'session1', {
        content: 'a',
      });
      expect(
        (chatSessionStore.sessions[0].messages[0] as MessageType.AssistantTurn)
          .steps[0].content,
      ).toBe('a');

      // Subsequent calls within the throttle window: coalesce into the
      // single slot. The pendingStreamingUpdate is overwritten — never
      // appended to a queue.
      chatSessionStore.updateActiveStepStreaming(turn.id, 'session1', {
        content: 'a-b',
      });
      chatSessionStore.updateActiveStepStreaming(turn.id, 'session1', {
        content: 'a-b-c',
      });
      expect((chatSessionStore as any).pendingStreamingUpdate).toEqual({
        kind: 'step',
        id: turn.id,
        sessionId: 'session1',
        partial: {content: 'a-b-c'},
      });

      // Mixing in a legacy text update overwrites the same slot — confirms
      // the throttle slot is shared across paths, not per-shape.
      chatSessionStore.updateMessageStreaming(turn.id, 'session1', {
        text: 'legacy',
      });
      expect((chatSessionStore as any).pendingStreamingUpdate.kind).toBe(
        'text',
      );
    });

    it('regression: repeated updateActiveStepStreaming calls over 1s of fake timers invoke chatSessionRepository.updateMessage zero times', () => {
      const turn = makeAssistantTurn([{content: '', partial: true}]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: '',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      let acc = '';
      for (let i = 0; i < 100; i++) {
        acc += `t${i} `;
        chatSessionStore.updateActiveStepStreaming(turn.id, 'session1', {
          content: acc,
        });
        mockTime += 10;
        jest.advanceTimersByTime(10);
      }
      // Advance past any trailing throttle window.
      mockTime += 50;
      jest.advanceTimersByTime(50);

      const updated = chatSessionStore.sessions[0]
        .messages[0] as MessageType.AssistantTurn;
      expect(updated.steps[0].content).toBe(acc);
      expect(chatSessionRepository.updateMessage).not.toHaveBeenCalled();
    });

    it('500-token multi-step turn triggers zero DB writes during streaming and exactly one write per lifecycle boundary', async () => {
      const turn = makeAssistantTurn([]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: '',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      // Step 1: step_started (1 write)
      await chatSessionStore.pushAgentStep(turn.id, 'session1', {
        partial: true,
      });
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledTimes(1);

      // 250 streamed tokens (0 writes)
      let acc = '';
      for (let i = 0; i < 250; i++) {
        acc += `tok${i} `;
        chatSessionStore.updateActiveStepStreaming(turn.id, 'session1', {
          content: acc,
        });
        mockTime += 30;
        jest.advanceTimersByTime(30);
      }
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledTimes(1);

      // tool_call (1 write), step_finished (1 write), tool_outcome (1 write)
      await chatSessionStore.appendToolCall(turn.id, 'session1', [
        {
          id: 'call_1',
          type: 'function',
          function: {name: 'calculate', arguments: '{"x":1}'},
        },
      ]);
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledTimes(2);

      await chatSessionStore.finalizeActiveStep(turn.id, 'session1');
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledTimes(3);

      await chatSessionStore.appendToolOutcome(turn.id, 'session1', {
        callId: 'call_1',
        toolName: 'calculate',
        result: {type: 'text', summary: '2'},
        responseContent: '2',
      });
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledTimes(4);

      // Step 2: step_started (1 write)
      await chatSessionStore.pushAgentStep(turn.id, 'session1', {
        partial: true,
      });
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledTimes(5);

      // 250 streamed tokens (0 writes)
      acc = '';
      for (let i = 0; i < 250; i++) {
        acc += `ans${i} `;
        chatSessionStore.updateActiveStepStreaming(turn.id, 'session1', {
          content: acc,
        });
        mockTime += 30;
        jest.advanceTimersByTime(30);
      }
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledTimes(5);

      // step_finished (1 write) + run_finished (1 write)
      await chatSessionStore.finalizeActiveStep(turn.id, 'session1');
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledTimes(6);

      await chatSessionStore.updateMessage(turn.id, 'session1', {
        metadata: {copyable: true, timings: {predicted_per_second: 50}},
      });
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledTimes(7);
    });

    it('appendToolCall drains pending buffered streaming tokens before persisting toolCalls', async () => {
      const turn = makeAssistantTurn([{content: 'initial', partial: true}]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: '',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      // Force throttle timer path
      (chatSessionStore as any).lastStreamingUpdateTime = Date.now();
      chatSessionStore.updateActiveStepStreaming(turn.id, 'session1', {
        content: 'buffered final token',
      });
      expect((chatSessionStore as any).pendingStreamingUpdate).not.toBeNull();

      await chatSessionStore.appendToolCall(turn.id, 'session1', [
        {
          id: 'call_0',
          type: 'function',
          function: {name: 'calculate', arguments: '{}'},
        },
      ]);

      const updated = chatSessionStore.sessions[0]
        .messages[0] as MessageType.AssistantTurn;
      expect(updated.steps[0].content).toBe('buffered final token');
      expect(updated.steps[0].toolCalls).toHaveLength(1);
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledWith(
        turn.id,
        {
          steps: [
            expect.objectContaining({
              content: 'buffered final token',
              toolCalls: expect.arrayContaining([
                expect.objectContaining({id: 'call_0'}),
              ]),
            }),
          ],
        },
      );
    });

    it('AppState transition to background flushes and persists active streaming steps once', async () => {
      const turn = makeAssistantTurn([{content: '', partial: true}]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: '',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      // First token applies inline; second token stays in throttle buffer
      chatSessionStore.updateActiveStepStreaming(turn.id, 'session1', {
        content: 'Hello',
      });
      chatSessionStore.updateActiveStepStreaming(turn.id, 'session1', {
        content: 'Hello background',
      });
      expect(chatSessionRepository.updateMessage).not.toHaveBeenCalled();

      // Transition active -> inactive -> background (iOS pattern): persists once
      chatSessionStore.handleAppStateChange('inactive');
      chatSessionStore.handleAppStateChange('background');
      await Promise.resolve();

      expect(chatSessionRepository.updateMessage).toHaveBeenCalledTimes(1);
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledWith(
        turn.id,
        {
          steps: [{content: 'Hello background', partial: true}],
        },
      );

      // Transitioning to active or background again with no new tokens does not write
      chatSessionStore.handleAppStateChange('active');
      chatSessionStore.handleAppStateChange('background');
      await Promise.resolve();
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledTimes(1);
    });

    it('cancelStreamingUpdate clears pending throttle timer and prevents late mutation', () => {
      const turn = makeAssistantTurn([{content: '', partial: true}]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: '',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      (chatSessionStore as any).lastStreamingUpdateTime = Date.now();
      chatSessionStore.updateActiveStepStreaming(turn.id, 'session1', {
        content: 'should never apply',
      });
      expect((chatSessionStore as any).streamingThrottleTimer).not.toBeNull();

      chatSessionStore.cancelStreamingUpdate(turn.id);
      expect((chatSessionStore as any).streamingThrottleTimer).toBeNull();
      expect((chatSessionStore as any).pendingStreamingUpdate).toBeNull();

      mockTime += 100;
      jest.advanceTimersByTime(100);
      expect(
        (chatSessionStore.sessions[0].messages[0] as MessageType.AssistantTurn)
          .steps[0].content,
      ).toBe('');

      // Backgrounding after cancel does not persist
      chatSessionStore.handleAppStateChange('background');
      expect(chatSessionRepository.updateMessage).not.toHaveBeenCalled();
    });
  });

  // ---------- updateMessage on assistant_turn ----------

  describe('updateMessage on assistant_turn (#8)', () => {
    it('writes {metadata: {interrupted: true}} without losing steps (regression guard for error rollback)', async () => {
      const steps: AgentStep[] = [
        {content: 'preamble', partial: false},
        {
          content: 'partial answer',
          partial: false,
          toolCalls: [
            {id: 'c0', function: {name: 'calculate', arguments: '{}'}},
          ],
        },
      ];
      const turn = makeAssistantTurn(steps, {
        metadata: {copyable: true, contextId: 'ctx-1'},
      });
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: '',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      await chatSessionStore.updateMessage(turn.id, 'session1', {
        metadata: {interrupted: true, copyable: true},
      });

      const updated = chatSessionStore.sessions[0]
        .messages[0] as MessageType.AssistantTurn;
      // Type unchanged.
      expect(updated.type).toBe('assistant_turn');
      // Steps preserved (unaffected by the metadata-only update).
      expect(updated.steps).toEqual(steps);
      // metadata merged with existing fields.
      expect(updated.metadata?.contextId).toBe('ctx-1');
      expect(updated.metadata?.copyable).toBe(true);
      expect(updated.metadata?.interrupted).toBe(true);
      // Repository called with the metadata-only update.
      expect(chatSessionRepository.updateMessage).toHaveBeenCalledWith(
        turn.id,
        {metadata: {interrupted: true, copyable: true}},
      );
    });

    it('updates assistant_turn steps top-level via updateMessage', async () => {
      const turn = makeAssistantTurn([{content: 'old'}]);
      chatSessionStore.sessions = [
        {
          id: 'session1',
          title: '',
          date: '',
          messages: [turn],
          completionSettings: defaultCompletionSettings,
          settingsSource: 'pal',
        },
      ];
      chatSessionStore.activeSessionId = 'session1';

      const newSteps: AgentStep[] = [{content: 'new', partial: false}];
      await chatSessionStore.updateMessage(turn.id, 'session1', {
        steps: newSteps,
      });

      const updated = chatSessionStore.sessions[0]
        .messages[0] as MessageType.AssistantTurn;
      expect(updated.steps).toEqual(newSteps);
    });
  });

  // ---------- updateSessionTitle on a session ending in assistant_turn (#9) ----------

  describe('updateSessionTitle on assistant_turn-ending sessions (#9)', () => {
    it('derives title from derivedText(message), not empty, when last message is assistant_turn', async () => {
      const turn = makeAssistantTurn([{content: 'Hello there, friend'}]);
      const session = {
        id: 'session1',
        title: 'New Session',
        date: new Date().toISOString(),
        messages: [turn],
        completionSettings: defaultCompletionSettings,
        settingsSource: 'pal' as const,
      };

      await chatSessionStore.updateSessionTitle(session);
      expect(chatSessionRepository.updateSessionTitle).toHaveBeenCalledWith(
        session.id,
        'Hello there, friend',
      );
      expect(session.title).toBe('Hello there, friend');
    });

    it('multi-step turn: title joins step.content with blank line, then truncates if needed', async () => {
      const turn = makeAssistantTurn([
        {content: 'Let me look that up'},
        {content: 'The answer is 42'},
      ]);
      const session = {
        id: 'session1',
        title: 'New Session',
        date: '',
        messages: [turn],
        completionSettings: defaultCompletionSettings,
        settingsSource: 'pal' as const,
      };
      await chatSessionStore.updateSessionTitle(session);
      // 'Let me look that up\n\nThe answer is 42' is 39 chars — under 40, so
      // no truncation.
      expect(session.title).toBe('Let me look that up\n\nThe answer is 42');
    });

    it('skips when steps yield no derived text', async () => {
      const turn = makeAssistantTurn([
        {
          toolCalls: [
            {id: 'c0', function: {name: 'calculate', arguments: '{}'}},
          ],
        },
      ]);
      const session = {
        id: 'session1',
        title: 'New Session',
        date: '',
        messages: [turn],
        completionSettings: defaultCompletionSettings,
        settingsSource: 'pal' as const,
      };
      await chatSessionStore.updateSessionTitle(session);
      expect(chatSessionRepository.updateSessionTitle).not.toHaveBeenCalled();
      expect(session.title).toBe('New Session');
    });
  });
});
