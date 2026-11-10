/**
 * Mock PatternStore for jest (wired into the global `../src/store` mock in
 * jest/setup.ts).
 *
 * Mirrors the real store's read surface used by screens/components:
 * `isPro` (mutable via setIsPro, like the real persisted boolean) and
 * `canRun` (same gating rule: free patterns always run, pro patterns
 * require isPro). Everything else is a jest.fn() no-op.
 */
import type {Pattern} from '../../src/store/PatternStore';

class MockPatternStore {
  patterns: Pattern[] = [];
  favoriteIds: string[] = [];
  isPro: boolean = false;
  isRunning: boolean = false;
  runningPatternId: string | null = null;
  lastRunError: string | null = null;

  canRun = jest.fn((pattern: Pattern): boolean => {
    return pattern.isFree || this.isPro;
  });

  setIsPro = jest.fn((value: boolean): void => {
    this.isPro = value;
  });

  getPattern = jest.fn((_id: string): Pattern | undefined => undefined);
  search = jest.fn((_q: string): Pattern[] => []);
  byCategory = jest.fn((_c: string): Pattern[] => []);
  isFavorite = jest.fn((_id: string): boolean => false);
  toggleFavorite = jest.fn((_id: string): void => {});
  runPattern = jest.fn(async () => ({status: 'requires-pro', patternId: ''}));
}

export const mockPatternStore = new MockPatternStore();
