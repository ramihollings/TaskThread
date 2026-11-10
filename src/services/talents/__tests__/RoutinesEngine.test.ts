/**
 * Lane A — RoutinesEngine tests. Store, bridge, and Pro entitlement are all
 * injected fakes; no native modules, no database.
 */
import {
  ListRoutinesEngine,
  RunRoutineEngine,
  type RoutinesDeps,
} from '../RoutinesEngine';
import {RoutineRunError} from '../../../automation/routineRunner';
import type {Routine} from '../../../automation/types';

const ROUTINE: Routine = {
  id: 'r-1',
  name: 'Morning check',
  steps: [{kind: 'home'}],
  createdAt: 1,
  updatedAt: 2,
};

function makeDeps(overrides: Partial<RoutinesDeps> = {}): RoutinesDeps & {
  fns: {
    listRoutines: jest.Mock;
    getRoutine: jest.Mock;
    isServiceEnabled: jest.Mock;
    runRoutine: jest.Mock;
  };
} {
  const fns = {
    listRoutines: jest.fn().mockResolvedValue([ROUTINE]),
    getRoutine: jest
      .fn()
      .mockImplementation(async (id: string) =>
        id === ROUTINE.id ? ROUTINE : null,
      ),
    isServiceEnabled: jest.fn().mockResolvedValue(true),
    runRoutine: jest.fn(),
  };
  return {
    fns,
    store: {
      listRoutines: fns.listRoutines,
      getRoutine: fns.getRoutine,
    } as unknown as RoutinesDeps['store'],
    bridge: {
      isServiceEnabled: fns.isServiceEnabled,
      getScreenState: jest.fn(),
      performAction: jest.fn(),
      openApp: jest.fn(),
    },
    isPro: () => true,
    ...overrides,
  };
}

// runRoutine is imported by the engine module; mock the module so the engine
// test controls execution without a real bridge.
jest.mock('../../../automation/routineRunner', () => {
  const actual = jest.requireActual('../../../automation/routineRunner');
  return {...actual, runRoutine: jest.fn()};
});
import {runRoutine as mockedRunRoutine} from '../../../automation/routineRunner';

describe('ListRoutinesEngine', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lists routines with ids for run_routine', async () => {
    const deps = makeDeps();
    const engine = new ListRoutinesEngine(deps);
    const result = await engine.execute({});
    expect(result.type).toBe('text');
    expect(result.summary).toContain('Morning check');
    expect(result.summary).toContain('r-1');
  });

  it('says how to create one when there are no routines', async () => {
    const deps = makeDeps();
    deps.fns.listRoutines.mockResolvedValue([]);
    const engine = new ListRoutinesEngine(deps);
    const result = await engine.execute({});
    expect(result.type).toBe('text');
    expect(result.summary).toContain('no routines');
  });

  it('refuses when not on Pro', async () => {
    const deps = makeDeps({isPro: () => false});
    const engine = new ListRoutinesEngine(deps);
    const result = await engine.execute({});
    expect(result.type).toBe('error');
    expect(result.summary).toContain('Pro');
    expect(deps.fns.listRoutines).not.toHaveBeenCalled();
  });

  it('exposes the list_routines tool definition', () => {
    const def = new ListRoutinesEngine(makeDeps()).toToolDefinition();
    expect(def.function.name).toBe('list_routines');
  });
});

describe('RunRoutineEngine', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (mockedRunRoutine as jest.Mock).mockResolvedValue({
      routineId: 'r-1',
      routineName: 'Morning check',
      completedSteps: 1,
      totalSteps: 1,
    });
  });

  it('runs an existing routine by id via the deterministic runner', async () => {
    const deps = makeDeps();
    const engine = new RunRoutineEngine(deps);
    const result = await engine.execute({routine_id: 'r-1'});
    expect(result.type).toBe('text');
    expect(result.summary).toContain('completed 1/1 steps');
    expect(mockedRunRoutine).toHaveBeenCalledWith(ROUTINE, deps.bridge);
  });

  it('requires a routine_id', async () => {
    const engine = new RunRoutineEngine(makeDeps());
    const result = await engine.execute({});
    expect(result.type).toBe('error');
    expect(result.summary).toContain('routine_id');
  });

  it('refuses unknown ids instead of inventing a routine', async () => {
    const engine = new RunRoutineEngine(makeDeps());
    const result = await engine.execute({routine_id: 'made-up'});
    expect(result.type).toBe('error');
    expect(result.summary).toContain('no routine with id');
    expect(mockedRunRoutine).not.toHaveBeenCalled();
  });

  it('refuses when not on Pro', async () => {
    const deps = makeDeps({isPro: () => false});
    const engine = new RunRoutineEngine(deps);
    const result = await engine.execute({routine_id: 'r-1'});
    expect(result.type).toBe('error');
    expect(result.summary).toContain('Pro');
    expect(mockedRunRoutine).not.toHaveBeenCalled();
  });

  it('refuses when the accessibility service is disabled', async () => {
    const deps = makeDeps();
    deps.fns.isServiceEnabled.mockResolvedValue(false);
    const engine = new RunRoutineEngine(deps);
    const result = await engine.execute({routine_id: 'r-1'});
    expect(result.type).toBe('error');
    expect(result.summary).toContain('disabled');
    expect(mockedRunRoutine).not.toHaveBeenCalled();
  });

  it('reports a RoutineRunError as a terminal failure (no replanning)', async () => {
    (mockedRunRoutine as jest.Mock).mockRejectedValue(
      new RoutineRunError(
        'r-1',
        0,
        'selector-not-found',
        'No on-screen element matches text="Search".',
      ),
    );
    const engine = new RunRoutineEngine(makeDeps());
    const result = await engine.execute({routine_id: 'r-1'});
    expect(result.type).toBe('error');
    expect(result.summary).toContain('step 1');
    expect(result.summary).toContain('NOT replanned');
  });

  it('exposes the run_routine tool definition requiring routine_id', () => {
    const def = new RunRoutineEngine(makeDeps()).toToolDefinition();
    expect(def.function.name).toBe('run_routine');
    expect(def.function.parameters.required).toEqual(['routine_id']);
    expect(def.function.description).toContain('cannot create');
  });
});
