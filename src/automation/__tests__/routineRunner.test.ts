/**
 * Lane A — routineRunner tests. The bridge is fully mocked; these tests pin
 * the deterministic contract: sequential replay, observe→act→verify per
 * step, abort on mismatch, AbortSignal support, per-step timeout.
 */
import {
  runRoutine,
  resolveSelector,
  RoutineRunError,
  type RoutineRunnerBridge,
} from '../routineRunner';
import type {
  ActionInput,
  ActionResult,
  Routine,
  RoutineStep,
  ScreenState,
} from '../types';

function node(
  id: number,
  text: string | null,
  extra: Record<string, unknown> = {},
): ScreenState['nodes'][number] {
  return {id, className: 'android.widget.Button', text, ...extra};
}

function screen(
  nodes: ScreenState['nodes'],
  packageName = 'com.example.app',
): ScreenState {
  return {packageName, activityName: `${packageName}.Main`, nodes};
}

class FakeBridge implements RoutineRunnerBridge {
  enabled = true;
  state: ScreenState = screen([]);
  actions: ActionInput[] = [];
  /** Called on each action; may mutate state to simulate the UI. */
  onAction: (action: ActionInput) => ActionResult | undefined = () => undefined;
  openAppResult = true;
  hangGetScreenState = false;

  async isServiceEnabled(): Promise<boolean> {
    return this.enabled;
  }
  async getScreenState(): Promise<ScreenState> {
    if (this.hangGetScreenState) {
      return new Promise<ScreenState>(() => {});
    }
    // Return a copy so the runner can't mutate our fixture.
    return JSON.parse(JSON.stringify(this.state)) as ScreenState;
  }
  async performAction(action: ActionInput): Promise<ActionResult> {
    this.actions.push(action);
    return this.onAction(action) ?? {ok: true};
  }
  async openApp(packageName: string): Promise<boolean> {
    this.actions.push({type: 'open_app', packageName});
    return this.openAppResult;
  }
}

function routine(steps: RoutineStep[], name = 'Test routine'): Routine {
  return {id: 'r1', name, steps, createdAt: 1, updatedAt: 1};
}

describe('resolveSelector', () => {
  const state = screen([
    node(0, 'Root', {clickable: false}),
    node(3, 'Search', {viewId: 'com.example.app:id/search'}),
    node(4, 'Search', {viewId: 'com.example.app:id/other'}),
  ]);

  it('matches by exact text', () => {
    expect(resolveSelector(state, {by: 'text', value: 'Search'})?.id).toBe(3);
  });
  it('matches by viewId', () => {
    expect(
      resolveSelector(state, {
        by: 'viewId',
        value: 'com.example.app:id/other',
      })?.id,
    ).toBe(4);
  });
  it('matches by snapshot id', () => {
    expect(resolveSelector(state, {by: 'id', value: '4'})?.id).toBe(4);
  });
  it('returns null when nothing matches', () => {
    expect(resolveSelector(state, {by: 'text', value: 'Nope'})).toBeNull();
  });
});

describe('runRoutine', () => {
  let bridge: FakeBridge;

  beforeEach(() => {
    bridge = new FakeBridge();
  });

  it('happy path: runs openApp → tap → type in order, verifying each step', async () => {
    bridge.state = screen([node(3, 'Search')]);
    bridge.onAction = action => {
      if (action.type === 'tap_node' && action.nodeId === 3) {
        // Tapping Search navigates: node 3 disappears, node 9 appears.
        bridge.state = screen([node(9, '')]);
      }
      if (action.type === 'set_text' && action.nodeId === 9) {
        const target = bridge.state.nodes.find(n => n.id === 9);
        if (target) {
          target.text = action.text;
        }
      }
      return {ok: true};
    };

    const steps: RoutineStep[] = [
      {kind: 'openApp', packageName: 'com.example.app'},
      {kind: 'tap', selector: {by: 'text', value: 'Search'}},
      {kind: 'type', selector: {by: 'id', value: '9'}, text: 'hello'},
    ];

    const phases: string[] = [];
    const result = await runRoutine(routine(steps), bridge, {
      onStep: e => phases.push(`${e.stepIndex}:${e.phase}`),
      verifyPollIntervalMs: 5,
      verifyTimeoutMs: 200,
    });

    expect(result).toEqual({
      routineId: 'r1',
      routineName: 'Test routine',
      completedSteps: 3,
      totalSteps: 3,
    });
    expect(phases).toEqual([
      '0:started',
      '0:verified',
      '1:started',
      '1:verified',
      '2:started',
      '2:verified',
    ]);
    expect(bridge.actions.map(a => a.type)).toEqual([
      'open_app',
      'tap_node',
      'set_text',
    ]);
  });

  it('aborts with selector-not-found when the target node is missing', async () => {
    bridge.state = screen([node(3, 'Other')]);
    const err = await runRoutine(
      routine([{kind: 'tap', selector: {by: 'text', value: 'Search'}}]),
      bridge,
      {verifyPollIntervalMs: 5, verifyTimeoutMs: 100},
    ).catch(e => e);
    expect(err).toBeInstanceOf(RoutineRunError);
    expect((err as RoutineRunError).reason).toBe('selector-not-found');
    expect((err as RoutineRunError).stepIndex).toBe(0);
    expect(bridge.actions).toHaveLength(0); // never acted
  });

  it('uses fallbackXY when the selector matches nothing', async () => {
    const before = screen([node(3, 'Other')]);
    bridge.state = before;
    bridge.onAction = action => {
      if (action.type === 'tap_xy') {
        bridge.state = screen([node(7, 'Changed')]);
      }
      return {ok: true};
    };
    const result = await runRoutine(
      routine([
        {
          kind: 'tap',
          selector: {by: 'text', value: 'Search'},
          fallbackXY: {x: 540, y: 960},
        },
      ]),
      bridge,
      {verifyPollIntervalMs: 5, verifyTimeoutMs: 200},
    );
    expect(result.completedSteps).toBe(1);
    expect(bridge.actions[0]).toEqual({type: 'tap_xy', x: 540, y: 960});
  });

  it('aborts with verification-failed when a tap has no visible effect', async () => {
    bridge.state = screen([node(3, 'Search')]);
    // onAction does nothing: node stays identical.
    const err = await runRoutine(
      routine([{kind: 'tap', selector: {by: 'text', value: 'Search'}}]),
      bridge,
      {verifyPollIntervalMs: 5, verifyTimeoutMs: 100},
    ).catch(e => e);
    expect(err).toBeInstanceOf(RoutineRunError);
    expect((err as RoutineRunError).reason).toBe('verification-failed');
  });

  it('aborts with action-failed when the native action reports ok:false', async () => {
    bridge.state = screen([node(3, 'Search')]);
    bridge.onAction = () => ({ok: false, error: 'node not clickable'});
    const err = await runRoutine(
      routine([{kind: 'tap', selector: {by: 'text', value: 'Search'}}]),
      bridge,
      {verifyPollIntervalMs: 5, verifyTimeoutMs: 100},
    ).catch(e => e);
    expect(err).toBeInstanceOf(RoutineRunError);
    expect((err as RoutineRunError).reason).toBe('action-failed');
    expect((err as Error).message).toContain('node not clickable');
  });

  it('aborts with step-timeout when a step hangs', async () => {
    bridge.hangGetScreenState = true; // tap's initial observe never resolves
    const err = await runRoutine(
      routine([{kind: 'tap', selector: {by: 'text', value: 'Search'}}]),
      bridge,
      {perStepTimeoutMs: 60},
    ).catch(e => e);
    expect(err).toBeInstanceOf(RoutineRunError);
    expect((err as RoutineRunError).reason).toBe('step-timeout');
  });

  it('aborts immediately when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const err = await runRoutine(routine([{kind: 'home'}]), bridge, {
      signal: controller.signal,
    }).catch(e => e);
    expect(err).toBeInstanceOf(RoutineRunError);
    expect((err as RoutineRunError).reason).toBe('aborted');
    expect(bridge.actions).toHaveLength(0);
  });

  it('stops between steps when aborted mid-run', async () => {
    bridge.state = screen([]);
    const controller = new AbortController();
    const err = await runRoutine(
      routine([{kind: 'home'}, {kind: 'back'}, {kind: 'home'}]),
      bridge,
      {
        signal: controller.signal,
        verifyPollIntervalMs: 5,
        verifyTimeoutMs: 50,
        onStep: e => {
          if (e.phase === 'verified' && e.stepIndex === 0) {
            controller.abort();
          }
        },
      },
    ).catch(e => e);
    expect(err).toBeInstanceOf(RoutineRunError);
    expect((err as RoutineRunError).reason).toBe('aborted');
    // Only the first step acted; the rest never ran.
    expect(bridge.actions.map(a => a.type)).toEqual(['home']);
  });

  it('refuses to run when the service is disabled', async () => {
    bridge.enabled = false;
    const err = await runRoutine(routine([{kind: 'home'}]), bridge).catch(
      e => e,
    );
    expect(err).toBeInstanceOf(RoutineRunError);
    expect((err as RoutineRunError).reason).toBe('service-disabled');
    expect((err as RoutineRunError).stepIndex).toBe(-1);
    expect(bridge.actions).toHaveLength(0);
  });

  it('refuses a type step that still has the "***" placeholder', async () => {
    bridge.state = screen([node(5, '')]);
    const err = await runRoutine(
      routine([
        {
          kind: 'type',
          selector: {by: 'id', value: '5'},
          text: '***',
        },
      ]),
      bridge,
    ).catch(e => e);
    expect(err).toBeInstanceOf(RoutineRunError);
    expect((err as RoutineRunError).reason).toBe('invalid-step');
    expect((err as Error).message).toContain('***');
    expect(bridge.actions).toHaveLength(0);
  });

  it('rejects an empty routine', async () => {
    const err = await runRoutine(routine([]), bridge).catch(e => e);
    expect(err).toBeInstanceOf(RoutineRunError);
    expect((err as RoutineRunError).reason).toBe('invalid-step');
  });

  it('openApp verifies the foreground package and aborts otherwise', async () => {
    bridge.openAppResult = true;
    bridge.state = screen([], 'com.other.app'); // never the target
    const err = await runRoutine(
      routine([{kind: 'openApp', packageName: 'com.example.app'}]),
      bridge,
      {verifyPollIntervalMs: 5, verifyTimeoutMs: 100},
    ).catch(e => e);
    expect(err).toBeInstanceOf(RoutineRunError);
    expect((err as RoutineRunError).reason).toBe('verification-failed');
  });

  it('scroll does not abort when nothing changes (end of list)', async () => {
    bridge.state = screen([node(1, 'Item')]);
    const result = await runRoutine(
      routine([{kind: 'scroll', direction: 'forward'}]),
      bridge,
      {
        verifyPollIntervalMs: 5,
        verifyTimeoutMs: 100,
      },
    );
    expect(result.completedSteps).toBe(1);
    expect(bridge.actions[0]).toEqual({type: 'scroll', direction: 'forward'});
  });
});
