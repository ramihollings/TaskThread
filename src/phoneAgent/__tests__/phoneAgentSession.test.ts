/**
 * PhoneAgentSession behavior tests with __PHONE_AGENT__ = true.
 *
 * The session module reads the global at call time (never at import
 * time), so tests opt in by flipping the global — no jest.resetModules
 * needed. The global is restored to false (the Jest/prod default) after
 * each case.
 */
import {
  PhoneAgentSession,
  parseActionJson,
  compactNodes,
  checkActionSafety,
  type PhoneAgentEvent,
  type PhoneAgentResult,
} from '../PhoneAgentSession';
import {
  __resetPhoneAgentBridgeCacheForTests,
  type BridgeAction,
  type PhoneAgentBridgeLike,
  type ScreenNode,
  type ScreenState,
} from '../bridge';
import type {
  CompletionEngine,
  CompletionResult,
} from '../../utils/completionTypes';

function node(partial: Partial<ScreenNode> & {id: number}): ScreenNode {
  return {
    className: 'android.widget.Button',
    text: null,
    contentDesc: null,
    viewId: null,
    bounds: {l: 0, t: 0, r: 100, b: 50},
    clickable: true,
    scrollable: false,
    checkable: false,
    enabled: true,
    password: false,
    focused: false,
    ...partial,
  };
}

function screenState(packageName: string, nodes: ScreenNode[]): ScreenState {
  return {
    packageName,
    activityName: `${packageName}.Main`,
    timestamp: 1,
    nodes,
  };
}

interface ScriptedBridge extends PhoneAgentBridgeLike {
  performedActions: BridgeAction[];
  openAppCalls: string[];
}

/** Fake bridge: serves scripted screen states, records actions. */
function makeBridge(
  states: ScreenState[],
  serviceEnabled = true,
): ScriptedBridge {
  const performedActions: BridgeAction[] = [];
  const openAppCalls: string[] = [];
  let stateIndex = 0;
  return {
    performedActions,
    openAppCalls,
    isServiceEnabled: jest.fn(async () => serviceEnabled),
    getScreenState: jest.fn(
      async () => states[Math.min(stateIndex, states.length - 1)],
    ),
    performAction: jest.fn(async (action: BridgeAction) => {
      performedActions.push(action);
      stateIndex += 1;
      return {ok: true};
    }),
    openApp: jest.fn(async (packageName: string) => {
      openAppCalls.push(packageName);
      return true;
    }),
    takeScreenshot: jest.fn(async () => null),
  };
}

/** Fake engine: returns one scripted action JSON per completion call. */
function makeEngine(actionJsons: string[]): CompletionEngine {
  let i = 0;
  return {
    completion: jest.fn(async () => {
      const content = actionJsons[Math.min(i, actionJsons.length - 1)];
      i += 1;
      return {text: '', content} as CompletionResult;
    }),
    stopCompletion: jest.fn(async () => {}),
  };
}

/** Fake engine that also records the messages of every completion call,
 *  so tests can assert what result line the model was fed back. */
function makeCapturingEngine(actionJsons: string[]): {
  engine: CompletionEngine;
  calls: string[];
} {
  const calls: string[] = [];
  let i = 0;
  const engine: CompletionEngine = {
    completion: jest.fn(async (params: unknown) => {
      calls.push(JSON.stringify((params as {messages: unknown}).messages));
      const content = actionJsons[Math.min(i, actionJsons.length - 1)];
      i += 1;
      return {text: '', content} as CompletionResult;
    }),
    stopCompletion: jest.fn(async () => {}),
  };
  return {engine, calls};
}

/** Poll until the session is paused on a question for `step`. */
async function waitForPendingQuestion(
  session: PhoneAgentSession,
  step: number,
): Promise<void> {
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    if (session.getPendingQuestion()?.step === step) {
      return;
    }
    await new Promise(res => setTimeout(res, 5));
  }
  throw new Error(`timed out waiting for a pending question at step ${step}`);
}

async function runToEnd(session: PhoneAgentSession): Promise<{
  events: PhoneAgentEvent[];
  result: PhoneAgentResult;
}> {
  const events: PhoneAgentEvent[] = [];
  const gen = session.run();
  let next = await gen.next();
  while (!next.done) {
    events.push(next.value);
    next = await gen.next();
  }
  return {events, result: next.value};
}

const SETTINGS_WIFI: ScreenState = screenState('com.android.settings', [
  node({
    id: 0,
    className: 'android.widget.FrameLayout',
    clickable: false,
    text: null,
  }),
  node({id: 1, text: 'Wi-Fi'}),
  node({id: 2, text: 'Bluetooth'}),
]);

const SETTINGS_WIFI_ON: ScreenState = screenState('com.android.settings', [
  node({id: 1, text: 'Wi-Fi', contentDesc: 'On'}),
  node({id: 3, className: 'android.widget.Switch', text: 'On'}),
]);

beforeEach(() => {
  (global as any).__PHONE_AGENT__ = true;
  __resetPhoneAgentBridgeCacheForTests();
});

afterEach(() => {
  (global as any).__PHONE_AGENT__ = false;
});

describe('PhoneAgentSession', () => {
  test('happy path: tap then type then done over 3 steps', async () => {
    const bridge = makeBridge([
      SETTINGS_WIFI,
      SETTINGS_WIFI_ON,
      SETTINGS_WIFI_ON,
    ]);
    const engine = makeEngine([
      '{"action":"tap_index","nodeId":1,"thought":"open wifi"}',
      '{"action":"type","nodeId":3,"text":"hello","thought":"type"}',
      '{"action":"done","thought":"wifi is on"}',
    ]);
    const session = new PhoneAgentSession({
      goal: 'Turn on Wi-Fi',
      engine,
      bridge,
    });

    const {events, result} = await runToEnd(session);

    expect(result.outcome).toBe('done');
    expect(result.stepsTaken).toBe(3);
    expect(bridge.performedActions).toEqual([
      {type: 'tap_node', nodeId: 1},
      {type: 'set_text', nodeId: 3, text: 'hello'},
    ]);
    const actions = events.filter(e => e.type === 'action');
    expect(actions).toHaveLength(3);
    expect(actions[0]).toMatchObject({action: {action: 'tap_index', nodeId: 1}});
    expect(actions[1]).toMatchObject({action: {action: 'type', nodeId: 3}});
    expect(actions[2]).toMatchObject({action: {action: 'done'}});
    expect(events.filter(e => e.type === 'step_started')).toHaveLength(3);
    expect(events[0]).toEqual({type: 'run_started', goal: 'Turn on Wi-Fi'});
    expect(events[events.length - 1].type).toBe('run_finished');
  });

  test('step budget exhaustion ends the run', async () => {
    const bridge = makeBridge([SETTINGS_WIFI]);
    const engine = makeEngine(['{"action":"tap_index","nodeId":1}']);
    const session = new PhoneAgentSession({
      goal: 'Something impossible',
      engine,
      bridge,
      maxSteps: 2,
    });

    const {events, result} = await runToEnd(session);

    expect(result.outcome).toBe('budget_exhausted');
    expect(result.stepsTaken).toBe(2);
    expect(bridge.performedActions).toHaveLength(2);
    const finished = events.find(e => e.type === 'run_finished');
    expect(finished).toMatchObject({outcome: 'budget_exhausted'});
  });

  test('deny-list blocks opening a banking package (two denials end the run)', async () => {
    const bridge = makeBridge([SETTINGS_WIFI]);
    const engine = makeEngine([
      '{"action":"open_app","packageName":"com.chase.sig.android"}',
      '{"action":"open_app","packageName":"com.chase.sig.android"}',
    ]);
    const session = new PhoneAgentSession({
      goal: 'Open my bank',
      engine,
      bridge,
    });

    const {events, result} = await runToEnd(session);

    expect(result.outcome).toBe('denied');
    expect(bridge.openAppCalls).toHaveLength(0);
    const denials = events.filter(e => e.type === 'action_denied');
    expect(denials).toHaveLength(2);
    expect(denials[0]).toMatchObject({
      reason: expect.stringContaining('com.chase.sig.android'),
    });
  });

  test('tap inside a deny-listed foreground package is refused', async () => {
    const bankScreen = screenState('com.paypal.android.p2pmobile', [
      node({id: 1, text: 'Send'}),
    ]);
    const bridge = makeBridge([bankScreen]);
    const engine = makeEngine([
      '{"action":"tap_index","nodeId":1}',
      '{"action":"tap_index","nodeId":1}',
    ]);
    const session = new PhoneAgentSession({
      goal: 'Tap around in the payment app',
      engine,
      bridge,
    });

    const {result} = await runToEnd(session);

    expect(result.outcome).toBe('denied');
    expect(bridge.performedActions).toHaveLength(0);
  });

  test('typing into a password node requires confirmedSensitive', async () => {
    const loginScreen = screenState('com.example.app', [
      node({id: 5, className: 'android.widget.EditText', password: true}),
    ]);

    // Without confirmation: denied, never executed.
    const bridge = makeBridge([loginScreen]);
    const engine = makeEngine([
      '{"action":"type","nodeId":5,"text":"s3cret"}',
      '{"action":"type","nodeId":5,"text":"s3cret"}',
    ]);
    const denied = await runToEnd(
      new PhoneAgentSession({goal: 'Log in', engine, bridge}),
    );
    expect(denied.result.outcome).toBe('denied');
    expect(bridge.performedActions).toHaveLength(0);

    // With explicit confirmation: allowed and executed.
    const bridge2 = makeBridge([loginScreen]);
    const engine2 = makeEngine([
      '{"action":"type","nodeId":5,"text":"s3cret"}',
      '{"action":"done","thought":"logged in"}',
    ]);
    const allowed = await runToEnd(
      new PhoneAgentSession({
        goal: 'Log in',
        engine: engine2,
        bridge: bridge2,
        confirmedSensitive: true,
      }),
    );
    expect(allowed.result.outcome).toBe('done');
    expect(bridge2.performedActions).toEqual([
      {type: 'set_text', nodeId: 5, text: 's3cret'},
    ]);
  });

  test('cancel() aborts the loop', async () => {
    const bridge = makeBridge([SETTINGS_WIFI]);
    // Engine that never resolves until stopCompletion is called.
    let release!: () => void;
    const gate = new Promise<void>(res => {
      release = res;
    });
    const engine: CompletionEngine = {
      completion: jest.fn(async () => {
        await gate;
        return {text: '', content: '{"action":"done"}'} as CompletionResult;
      }),
      stopCompletion: jest.fn(async () => {
        release();
      }),
    };
    const session = new PhoneAgentSession({goal: 'x', engine, bridge});
    const runPromise = runToEnd(session);
    // Let the first step start, then cancel mid-thinking.
    await new Promise(res => setTimeout(res, 20));
    session.cancel();
    const {result} = await runPromise;
    expect(result.outcome).toBe('cancelled');
    expect(engine.stopCompletion).toHaveBeenCalled();
  });

  test('unparseable model output consumes a step and feeds back', async () => {
    const bridge = makeBridge([SETTINGS_WIFI]);
    const engine = makeEngine([
      'I think you should tap the wifi button', // no JSON
      '{"action":"done","thought":"ok"}',
    ]);
    const session = new PhoneAgentSession({goal: 'x', engine, bridge});

    const {events, result} = await runToEnd(session);

    expect(result.outcome).toBe('done');
    const failures = events.filter(e => e.type === 'action_result' && !e.ok);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      error: expect.stringContaining('Could not parse action JSON'),
    });
  });

  test('ask_approval pauses the loop; approving resumes and the answer lands in history', async () => {
    const bridge = makeBridge([SETTINGS_WIFI]);
    const {engine, calls} = makeCapturingEngine([
      '{"action":"ask_approval","question":"Delete this file?"}',
      '{"action":"done","thought":"file deleted"}',
    ]);
    const session = new PhoneAgentSession({
      goal: 'Delete the file if I say so',
      engine,
      bridge,
    });

    const runPromise = runToEnd(session);
    await waitForPendingQuestion(session, 0);
    expect(session.getPendingQuestion()).toEqual({
      step: 0,
      kind: 'approval',
      question: 'Delete this file?',
      options: undefined,
    });
    expect(session.answerQuestion({approved: true})).toBe(true);
    const {events, result} = await runPromise;

    expect(result.outcome).toBe('done');
    // Questions never touch the bridge.
    expect(bridge.performedActions).toHaveLength(0);
    const requested = events.filter(e => e.type === 'question_requested');
    expect(requested).toEqual([
      {
        type: 'question_requested',
        step: 0,
        kind: 'approval',
        question: 'Delete this file?',
        options: undefined,
      },
    ]);
    const answered = events.filter(e => e.type === 'question_answered');
    expect(answered).toHaveLength(1);
    expect(answered[0]).toMatchObject({
      answer: 'User approved: Delete this file?',
    });
    const step0Result = events.find(
      e => e.type === 'action_result' && e.step === 0,
    );
    expect(step0Result).toMatchObject({ok: true});
    // The model sees the approval as the step result on its next turn.
    expect(calls[1]).toContain('User approved: Delete this file?');
    // Nothing pending after the run.
    expect(session.getPendingQuestion()).toBeNull();
    expect(session.answerQuestion({approved: true})).toBe(false);
  });

  test('ask_approval decline: loop continues, model gets the decline, declines are not safety denials', async () => {
    const bridge = makeBridge([SETTINGS_WIFI]);
    const {engine, calls} = makeCapturingEngine([
      '{"action":"ask_approval","question":"Send the message?"}',
      '{"action":"ask_approval","question":"Send the message?"}',
      '{"action":"done","thought":"adapted"}',
    ]);
    const session = new PhoneAgentSession({goal: 'x', engine, bridge});

    const runPromise = runToEnd(session);
    // Two consecutive declines would abort the run if they counted
    // toward MAX_CONSECUTIVE_DENIALS (2) — they must not.
    await waitForPendingQuestion(session, 0);
    expect(session.answerQuestion({approved: false})).toBe(true);
    await waitForPendingQuestion(session, 1);
    expect(session.answerQuestion({approved: false})).toBe(true);
    const {events, result} = await runPromise;

    expect(result.outcome).toBe('done');
    expect(calls[1]).toContain('User declined: Send the message?');
    expect(calls[2]).toContain('User declined: Send the message?');
    const step0Result = events.find(
      e => e.type === 'action_result' && e.step === 0,
    );
    expect(step0Result).toMatchObject({ok: false});
    expect(events.filter(e => e.type === 'action_denied')).toHaveLength(0);
  });

  test('ask_choice: the chosen option lands in the result line', async () => {
    const bridge = makeBridge([SETTINGS_WIFI]);
    const {engine, calls} = makeCapturingEngine([
      '{"action":"ask_choice","question":"Which account?","options":["Personal","Work"]}',
      '{"action":"done","thought":"ok"}',
    ]);
    const session = new PhoneAgentSession({goal: 'x', engine, bridge});

    const runPromise = runToEnd(session);
    await waitForPendingQuestion(session, 0);
    expect(session.getPendingQuestion()).toMatchObject({
      kind: 'choice',
      options: ['Personal', 'Work'],
    });
    expect(session.answerQuestion({choiceIndex: 1})).toBe(true);
    const {events, result} = await runPromise;

    expect(result.outcome).toBe('done');
    // calls are JSON-stringified messages, so embedded quotes are escaped.
    expect(calls[1]).toContain('User chose \\"Work\\": Which account?');
    const answered = events.find(e => e.type === 'question_answered');
    expect(answered).toMatchObject({
      answer: 'User chose "Work": Which account?',
    });
  });

  test('ask_choice also accepts the option text as the answer', async () => {
    const bridge = makeBridge([SETTINGS_WIFI]);
    const {engine, calls} = makeCapturingEngine([
      '{"action":"ask_choice","question":"Pick a color","options":["Red","Blue"]}',
      '{"action":"done"}',
    ]);
    const session = new PhoneAgentSession({goal: 'x', engine, bridge});

    const runPromise = runToEnd(session);
    await waitForPendingQuestion(session, 0);
    expect(session.answerQuestion({choice: 'Red'})).toBe(true);
    const {result} = await runPromise;

    expect(result.outcome).toBe('done');
    expect(calls[1]).toContain('User chose \\"Red\\": Pick a color');
  });

  test('question timeout resolves as a decline noting the timeout', async () => {
    const bridge = makeBridge([SETTINGS_WIFI]);
    const {engine, calls} = makeCapturingEngine([
      '{"action":"ask_approval","question":"Proceed?"}',
      '{"action":"done","thought":"did not proceed"}',
    ]);
    const session = new PhoneAgentSession({
      goal: 'x',
      engine,
      bridge,
      questionTimeoutMs: 40,
    });

    // Nobody answers — the tiny injected timeout must resolve the wait.
    const {events, result} = await runToEnd(session);

    expect(result.outcome).toBe('done');
    expect(calls[1]).toContain('User declined: Proceed?');
    expect(calls[1]).toContain('timed out');
    const answered = events.find(e => e.type === 'question_answered');
    expect(answered).toMatchObject({timedOut: true});
  });

  test('ask_choice timeout declines without picking an option', async () => {
    const bridge = makeBridge([SETTINGS_WIFI]);
    const {engine, calls} = makeCapturingEngine([
      '{"action":"ask_choice","question":"Which one?","options":["A","B"]}',
      '{"action":"done"}',
    ]);
    const session = new PhoneAgentSession({
      goal: 'x',
      engine,
      bridge,
      questionTimeoutMs: 40,
    });

    const {result} = await runToEnd(session);

    expect(result.outcome).toBe('done');
    expect(calls[1]).toContain('User declined: Which one?');
    expect(calls[1]).toContain('timed out');
    expect(calls[1]).not.toContain('User chose');
  });

  test('cancel() while paused on a question ends the run as cancelled', async () => {
    const bridge = makeBridge([SETTINGS_WIFI]);
    const {engine} = makeCapturingEngine([
      '{"action":"ask_approval","question":"Proceed?"}',
      '{"action":"done"}',
    ]);
    const session = new PhoneAgentSession({goal: 'x', engine, bridge});

    const runPromise = runToEnd(session);
    await waitForPendingQuestion(session, 0);
    session.cancel();
    const {events, result} = await runPromise;

    expect(result.outcome).toBe('cancelled');
    const answered = events.find(e => e.type === 'question_answered');
    expect(answered).toMatchObject({cancelled: true});
    expect(events[events.length - 1]).toMatchObject({
      type: 'run_finished',
      outcome: 'cancelled',
    });
  });

  test('answerQuestion with no pending question is a no-op returning false', () => {
    const bridge = makeBridge([SETTINGS_WIFI]);
    const engine = makeEngine(['{"action":"done"}']);
    const session = new PhoneAgentSession({goal: 'x', engine, bridge});
    expect(session.getPendingQuestion()).toBeNull();
    expect(session.answerQuestion({approved: true})).toBe(false);
    expect(session.answerQuestion({choiceIndex: 0})).toBe(false);
  });

  test('run fails clearly when the accessibility service is disabled', async () => {
    const bridge = makeBridge([SETTINGS_WIFI], false);
    const engine = makeEngine(['{"action":"done"}']);
    const session = new PhoneAgentSession({goal: 'x', engine, bridge});

    const {result} = await runToEnd(session);

    expect(result.outcome).toBe('error');
    expect(result.summary).toMatch(/accessibility service is not enabled/i);
  });
});

describe('parseActionJson', () => {
  test('parses a bare JSON action', () => {
    expect(parseActionJson('{"action":"back"}')).toEqual({
      ok: true,
      action: {action: 'back'},
    });
  });

  test('strips code fences and surrounding prose', () => {
    const out = parseActionJson(
      'Sure:\n```json\n{"action":"tap_xy","x":100,"y":200}\n```',
    );
    expect(out).toEqual({
      ok: true,
      action: {action: 'tap_xy', x: 100, y: 200},
    });
  });

  test('rejects unknown actions and missing fields', () => {
    expect(parseActionJson('{"action":"launch_missiles"}').ok).toBe(false);
    expect(parseActionJson('{"action":"tap_xy","x":1}').ok).toBe(false);
    expect(parseActionJson('hello there').ok).toBe(false);
  });

  test('parses ask_approval with a trimmed question', () => {
    expect(
      parseActionJson('{"action":"ask_approval","question":"  Delete it?  "}'),
    ).toEqual({
      ok: true,
      action: {action: 'ask_approval', question: 'Delete it?'},
    });
  });

  test('rejects ask_approval without a non-empty question', () => {
    expect(parseActionJson('{"action":"ask_approval"}').ok).toBe(false);
    expect(parseActionJson('{"action":"ask_approval","question":"  "}').ok).toBe(
      false,
    );
    expect(parseActionJson('{"action":"ask_approval","question":42}').ok).toBe(
      false,
    );
  });

  test('parses ask_choice with 2–6 options', () => {
    expect(
      parseActionJson(
        '{"action":"ask_choice","question":"Which?","options":[" A ","B"]}',
      ),
    ).toEqual({
      ok: true,
      action: {action: 'ask_choice', question: 'Which?', options: ['A', 'B']},
    });
  });

  test('rejects ask_choice with missing question or bad options', () => {
    expect(
      parseActionJson('{"action":"ask_choice","options":["A","B"]}').ok,
    ).toBe(false);
    expect(parseActionJson('{"action":"ask_choice","question":"Q"}').ok).toBe(
      false,
    );
    // Too few / too many options.
    expect(
      parseActionJson(
        '{"action":"ask_choice","question":"Q","options":["Only"]}',
      ).ok,
    ).toBe(false);
    expect(
      parseActionJson(
        '{"action":"ask_choice","question":"Q","options":["1","2","3","4","5","6","7"]}',
      ).ok,
    ).toBe(false);
    // Empty / non-string options.
    expect(
      parseActionJson(
        '{"action":"ask_choice","question":"Q","options":["A","  "]}',
      ).ok,
    ).toBe(false);
    expect(
      parseActionJson(
        '{"action":"ask_choice","question":"Q","options":["A",3]}',
      ).ok,
    ).toBe(false);
  });
});

describe('compactNodes', () => {
  test('renders compact lines and skips pure layout nodes', () => {
    const text = compactNodes([
      node({id: 0, className: 'android.widget.FrameLayout', clickable: false}),
      node({id: 1, text: 'Search'}),
      node({id: 2, className: 'android.widget.EditText', password: true}),
    ]);
    expect(text).toContain('[1] Button "Search" (clickable)');
    expect(text).toContain('[2] EditText (clickable,password)');
    expect(text).not.toContain('[0]');
  });
});

describe('checkActionSafety', () => {
  const state = screenState('com.android.settings', [node({id: 1})]);

  test('allows benign actions', () => {
    expect(
      checkActionSafety({action: 'tap_index', nodeId: 1}, state, false),
    ).toEqual({allowed: true});
    expect(
      checkActionSafety(
        {action: 'open_app', packageName: 'com.android.settings'},
        state,
        false,
      ),
    ).toEqual({allowed: true});
  });

  test('question actions are always allowed (they never touch the bridge)', () => {
    const bankState = screenState('com.paypal.android.p2pmobile', [
      node({id: 1, text: 'Send'}),
    ]);
    expect(
      checkActionSafety(
        {action: 'ask_approval', question: 'Proceed?'},
        bankState,
        false,
      ),
    ).toEqual({allowed: true});
    expect(
      checkActionSafety(
        {action: 'ask_choice', question: 'Which?', options: ['A', 'B']},
        bankState,
        false,
      ),
    ).toEqual({allowed: true});
  });

  test('denies every deny-listed banking package', () => {
    for (const pkg of [
      'com.chase.sig.android',
      'com.bankofamerica.android',
      'com.wellsfargo.mobile',
      'com.citi.citimobile',
      'com.paypal.android.p2pmobile',
    ]) {
      const verdict = checkActionSafety(
        {action: 'open_app', packageName: pkg},
        state,
        false,
      );
      expect(verdict.allowed).toBe(false);
      expect(verdict.reason).toContain(pkg);
    }
  });
});
