// The repo's AsyncStorage Jest mock wrapper circularly imports itself
// (unanchored moduleNameMapper regex), so its default export is
// undefined in Jest. Inline in-memory mock for these tests only (same
// pattern as threadKnot.test.ts).
jest.mock('@react-native-async-storage/async-storage', () => {
  const store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => store[key] ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store[key] = value;
      }),
      removeItem: jest.fn(async (key: string) => {
        delete store[key];
      }),
    },
  };
});

import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  PREVIOUS_STARTUP_STAGE_STORAGE_KEY,
  STARTUP_STAGE_STORAGE_KEY,
  beginStartupRecording,
  getActiveRouteName,
  getLastStartupStage,
  getLastStartupStageSync,
  getPreviousStartupStage,
  recordStartupStage,
} from '../startupDiagnostic';

describe('startupDiagnostic', () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(async () => {
    consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    await AsyncStorage.removeItem(STARTUP_STAGE_STORAGE_KEY);
    await AsyncStorage.removeItem(PREVIOUS_STARTUP_STAGE_STORAGE_KEY);
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('records a stage in memory and in storage', async () => {
    await recordStartupStage('chat-mounted');
    expect(getLastStartupStageSync()).toBe('chat-mounted');
    const stored = await getLastStartupStage();
    expect(stored?.stage).toBe('chat-mounted');
    expect(typeof stored?.at).toBe('number');
  });

  it('returns null for the previous launch when nothing was snapshotted', async () => {
    await expect(getPreviousStartupStage()).resolves.toBeNull();
  });

  it('beginStartupRecording snapshots the previous stage, then records entry', async () => {
    await recordStartupStage('chat-mounted');
    await beginStartupRecording();
    expect(getLastStartupStageSync()).toBe('entry');
    const previous = await getPreviousStartupStage();
    expect(previous?.stage).toBe('chat-mounted');
    const current = await getLastStartupStage();
    expect(current?.stage).toBe('entry');
  });

  it('recordStartupStage never throws when storage fails', async () => {
    (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(
      new Error('storage dead'),
    );
    await expect(recordStartupStage('stores-init')).resolves.toBeUndefined();
    // In-memory copy still updated: the diagnostic degrades, it never dies.
    expect(getLastStartupStageSync()).toBe('stores-init');
  });

  it('getLastStartupStage falls back to the in-memory record when storage fails', async () => {
    await recordStartupStage('navigation-ready');
    (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(
      new Error('storage dead'),
    );
    const stored = await getLastStartupStage();
    expect(stored?.stage).toBe('navigation-ready');
  });

  describe('getActiveRouteName', () => {
    it('reads the active route from a flat navigator state', () => {
      expect(
        getActiveRouteName({
          index: 1,
          routes: [{name: 'Chat'}, {name: 'Onboarding5'}],
        }),
      ).toBe('Onboarding5');
    });

    it('walks nested navigators to the deepest active route', () => {
      expect(
        getActiveRouteName({
          index: 0,
          routes: [
            {
              name: 'Drawer',
              state: {
                index: 0,
                routes: [
                  {
                    name: 'Onboarding',
                    state: {
                      index: 1,
                      routes: [
                        {name: 'OnboardingSplash'},
                        {name: 'Onboarding5'},
                      ],
                    },
                  },
                ],
              },
            },
          ],
        }),
      ).toBe('Onboarding5');
    });

    it('returns undefined when the state is unreadable', () => {
      expect(getActiveRouteName(undefined)).toBeUndefined();
      expect(getActiveRouteName({})).toBeUndefined();
      expect(getActiveRouteName({index: 0, routes: []})).toBeUndefined();
    });
  });
});
