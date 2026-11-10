import {CreateSpaceEngine, type SpacesDeps} from '../SpacesEngine';
import {SpaceStore, inMemorySpaceStorage} from '../../spaces/store';

const deps = (pro = true, connected: string[] = []): SpacesDeps => {
  const store = new SpaceStore(inMemorySpaceStorage());
  return {store, isPro: () => pro, connectedToolkits: () => connected};
};

describe('CreateSpaceEngine', () => {
  it('creates a tracker from "track my workouts"', async () => {
    const d = deps(true, []);
    const engine = new CreateSpaceEngine(d);
    const result = await engine.execute({description: 'track my workouts'});
    expect(result.type).toBe('text');
    expect(result.summary).toMatch(/tracker/i);
    expect(result.summary).toMatch(/pinned it to Spaces/);
    expect(d.store.spaces).toHaveLength(1);
    expect(d.store.spaces[0].kind).toBe('tracker');
    expect(d.store.spaces[0].pinned).toBe(true);
  });

  it('creates a calendar-backed planner from "plan next week\'s meals"', async () => {
    const d = deps(true, ['googlecalendar']);
    const engine = new CreateSpaceEngine(d);
    const result = await engine.execute({
      description: "plan next week's meals",
    });
    expect(result.type).toBe('text');
    const space = d.store.spaces[0];
    expect(space.kind).toBe('planner');
    expect(space.source.toolkitSlug).toBe('googlecalendar');
    expect(space.source.connected).toBe(true);
    expect(result.summary).toMatch(/Google Calendar/);
  });

  it('creates a board from "a board for the house move" and says which app would enrich it', async () => {
    const d = deps(true, []);
    const engine = new CreateSpaceEngine(d);
    const result = await engine.execute({
      description: 'a board for the house move',
    });
    expect(result.type).toBe('text');
    const space = d.store.spaces[0];
    expect(space.kind).toBe('board');
    expect(space.source.connected).toBe(false);
    expect(result.summary).toMatch(/not connected/);
  });

  it('refuses free users (Pro gate) and creates nothing', async () => {
    const d = deps(false, []);
    const engine = new CreateSpaceEngine(d);
    const result = await engine.execute({description: 'track my workouts'});
    expect(result.type).toBe('error');
    expect(result.summary).toContain('Task Thread Pro is required');
    if (result.type === 'error') {
      expect(result.errorMessage).toContain('Task Thread Pro feature');
    }
    expect(d.store.spaces).toHaveLength(0);
  });

  it('requires a description and honours explicit kind/name overrides', async () => {
    const d = deps(true, []);
    const engine = new CreateSpaceEngine(d);
    const missing = await engine.execute({});
    expect(missing.type).toBe('error');
    const result = await engine.execute({
      description: 'track my workouts',
      kind: 'board',
      name: 'Gym Board',
    });
    expect(result.type).toBe('text');
    expect(d.store.spaces[0].kind).toBe('board');
    expect(d.store.spaces[0].name).toBe('Gym Board');
  });

  it('exposes a create_space tool definition and a system-prompt fragment', () => {
    const engine = new CreateSpaceEngine(deps());
    const def = engine.toToolDefinition();
    expect(def.function.name).toBe('create_space');
    expect(def.function.parameters.required).toEqual(['description']);
    expect(
      engine.systemPromptFragment?.({
        now: new Date(),
        maxToolTurns: 5,
        activeTalents: new Set(['create_space']),
      }),
    ).toMatch(/create_space/);
    expect(
      engine.systemPromptFragment?.({
        now: new Date(),
        maxToolTurns: 5,
        activeTalents: new Set(['other']),
      }),
    ).toBeNull();
  });
});
