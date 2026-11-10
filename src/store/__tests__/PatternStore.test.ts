/**
 * Tests for PatternStore: library loading, browsing, favorites
 * persistence surface, and the Pro entitlement gate.
 *
 * The agent pipeline (patternRunner) is mocked — execution wiring is
 * covered by asserting the store delegates with the right arguments.
 */
import {PatternStore, PATTERN_CATEGORIES} from '../PatternStore';
import {runPatternTurn} from '../../services/patternRunner';

jest.mock('../../services/patternRunner', () => ({
  runPatternTurn: jest.fn(),
}));

const mockRunPatternTurn = runPatternTurn as jest.Mock;

describe('PatternStore', () => {
  let store: PatternStore;

  beforeEach(() => {
    jest.clearAllMocks();
    store = new PatternStore();
  });

  test('loads the curated library from the bundled JSON', () => {
    expect(store.patterns.length).toBeGreaterThanOrEqual(80);
    expect(store.patterns.length).toBeLessThanOrEqual(100);
    for (const p of store.patterns) {
      expect(typeof p.id).toBe('string');
      expect(typeof p.name).toBe('string');
      expect(typeof p.description).toBe('string');
      expect(typeof p.systemPrompt).toBe('string');
      expect(typeof p.userTemplate).toBe('string');
      expect(Array.isArray(p.suggestedTalents)).toBe(true);
      expect(typeof p.isFree).toBe('boolean');
      expect(p.systemPrompt.trim().length).toBeGreaterThan(0);
      expect(p.description.trim().length).toBeGreaterThan(0);
    }
  });

  test('pattern ids are unique and category taxonomy is fixed', () => {
    const ids = store.patterns.map(p => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(store.categories).toEqual([...PATTERN_CATEGORIES]);
    for (const p of store.patterns) {
      expect(PATTERN_CATEGORIES).toContain(p.category);
    }
  });

  test('byCategory and freePatterns filter correctly', () => {
    const summaries = store.byCategory('Summarize');
    expect(summaries.length).toBeGreaterThan(0);
    expect(summaries.every(p => p.category === 'Summarize')).toBe(true);
    expect(store.freePatterns.length).toBeGreaterThanOrEqual(14);
    expect(store.freePatterns.length).toBeLessThanOrEqual(16);
    expect(store.freePatterns.every(p => p.isFree)).toBe(true);
    expect(store.getPattern('summarize')?.isFree).toBe(true);
  });

  test('search matches name, description, id, and category', () => {
    expect(store.search('').length).toBe(store.patterns.length);
    const byName = store.search('flash card');
    expect(byName.some(p => p.id === 'create_flash_cards')).toBe(true);
    const byCategory = store.search('summarize');
    expect(byCategory.length).toBeGreaterThan(0);
    expect(store.search('zzz-no-such-pattern').length).toBe(0);
  });

  test('favorites toggle and lookup', () => {
    expect(store.isFavorite('summarize')).toBe(false);
    store.toggleFavorite('summarize');
    expect(store.isFavorite('summarize')).toBe(true);
    expect(store.favoritePatterns.map(p => p.id)).toContain('summarize');
    store.toggleFavorite('summarize');
    expect(store.isFavorite('summarize')).toBe(false);
    expect(store.favoritePatterns.length).toBe(0);
  });

  describe('entitlement gating', () => {
    test('isPro defaults to false; free patterns can run', () => {
      expect(store.isPro).toBe(false);
      const free = store.getPattern('summarize');
      expect(free).toBeDefined();
      expect(store.canRun(free!)).toBe(true);
    });

    test('pro patterns are gated until setIsPro(true)', () => {
      const pro = store.patterns.find(p => !p.isFree);
      expect(pro).toBeDefined();
      expect(store.canRun(pro!)).toBe(false);
      store.setIsPro(true);
      expect(store.isPro).toBe(true);
      expect(store.canRun(pro!)).toBe(true);
    });

    test('runPattern returns requires-pro without touching the pipeline', async () => {
      const pro = store.patterns.find(p => !p.isFree)!;
      const outcome = await store.runPattern(pro.id, 'some input');
      expect(outcome).toEqual({status: 'requires-pro', patternId: pro.id});
      expect(mockRunPatternTurn).not.toHaveBeenCalled();
      expect(store.isRunning).toBe(false);
    });

    test('runPattern delegates free patterns to runPatternTurn', async () => {
      mockRunPatternTurn.mockResolvedValue({
        status: 'ok',
        sessionId: 'session-1',
      });
      const outcome = await store.runPattern('summarize', 'hello world');
      expect(outcome).toEqual({status: 'ok', sessionId: 'session-1'});
      expect(mockRunPatternTurn).toHaveBeenCalledTimes(1);
      const [pattern, input] = mockRunPatternTurn.mock.calls[0];
      expect(pattern.id).toBe('summarize');
      expect(input).toBe('hello world');
      expect(store.isRunning).toBe(false);
      expect(store.runningPatternId).toBeNull();
    });

    test('runPattern records errors and clears running state', async () => {
      mockRunPatternTurn.mockResolvedValue({
        status: 'error',
        message: 'boom',
      });
      const outcome = await store.runPattern('summarize', 'hi');
      expect(outcome.status).toBe('error');
      expect(store.lastRunError).toBe('boom');
      expect(store.isRunning).toBe(false);
    });

    test('runPattern rejects unknown pattern ids', async () => {
      const outcome = await store.runPattern('nope', 'hi');
      expect(outcome.status).toBe('error');
      expect(mockRunPatternTurn).not.toHaveBeenCalled();
    });
  });
});
