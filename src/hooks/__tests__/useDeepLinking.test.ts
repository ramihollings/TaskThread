import {avatarPresence} from '../../services/avatarPresence';
/** Cold and warm delivery for Android links and iOS shortcut dispatch. */

import {Alert, Linking} from 'react-native';
import {renderHook} from '@testing-library/react-native';

import {useDeepLinking} from '../useDeepLinking';
import {ROUTES} from '../../utils/navigationConstants';
import {deepLinkService} from '../../services/DeepLinkService';
import {chatSessionStore, palStore, uiStore} from '../../store';

// Stable navigate spy that we re-assert across the file. The hook reads
// `useNavigation()` once per render, so capturing the function from a
// module-level mock keeps the spy alive across re-renders.
const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => {
  const actualNav = jest.requireActual('@react-navigation/native');
  return {
    ...actualNav,
    useNavigation: () => ({
      navigate: mockNavigate,
      addListener: jest.fn(() => ({remove: jest.fn()})),
      goBack: jest.fn(),
      setOptions: jest.fn(),
      dispatch: jest.fn(),
    }),
  };
});

// Stub the iOS-only DeepLinkService so the second `useEffect` (chat-deep-link
// path) is a no-op and doesn't mask the cold-launch effect under test.
jest.mock('../../services/DeepLinkService', () => ({
  deepLinkService: {
    initialize: jest.fn(),
    addListener: jest.fn(() => () => {}),
    cleanup: jest.fn(),
  },
}));

describe('useDeepLinking — cold-launch routing', () => {
  let getInitialURLSpy: jest.SpyInstance;
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    getInitialURLSpy = jest.spyOn(Linking, 'getInitialURL');
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    // Default: __E2E__ is true via jest/setup.ts; individual tests flip
    // it to false to assert the gate.
    (global as any).__E2E__ = true;
  });

  afterEach(() => {
    getInitialURLSpy.mockRestore();
    alertSpy.mockRestore();
  });

  it('pulses on notification open without changing screens', async () => {
    const alert = jest
      .spyOn(avatarPresence, 'openedAlert')
      .mockImplementation(() => {});
    try {
      getInitialURLSpy.mockResolvedValue('taskthread://notification/open');
      renderHook(() => useDeepLinking());
      await Promise.resolve();
      expect(alert).toHaveBeenCalledTimes(1);
      expect(mockNavigate).not.toHaveBeenCalled();
    } finally {
      alert.mockRestore();
    }
  });

  it.each([
    ['home', ROUTES.THREAD],
    ['voice', ROUTES.CAPTURE],
    ['chat', ROUTES.CHAT],
    ['task', ROUTES.PROJECTS],
  ])(
    'opens the %s widget destination on cold launch',
    async (action, screen) => {
      (global as any).__E2E__ = false;
      getInitialURLSpy.mockResolvedValue('taskthread://widget/' + action);
      renderHook(() => useDeepLinking());
      await Promise.resolve();
      const params =
        action === 'task' ? [{createTask: true, projectId: null}] : [];
      expect(mockNavigate.mock.calls).toEqual([[screen, ...params]]);
    },
  );

  it.each(['voice?start=1', 'task?title=test', 'unknown', 'chat/extra'])(
    'ignores unexpected widget payload %s',
    async path => {
      getInitialURLSpy.mockResolvedValue('taskthread://widget/' + path);
      renderHook(() => useDeepLinking());
      await Promise.resolve();
      expect(mockNavigate).not.toHaveBeenCalled();
    },
  );

  it('preserves first-run onboarding for widget taps', async () => {
    const previous = uiStore.hasCompletedOnboarding;
    uiStore.hasCompletedOnboarding = false;
    try {
      getInitialURLSpy.mockResolvedValue('taskthread://widget/voice');
      renderHook(() => useDeepLinking());
      await Promise.resolve();
      expect(mockNavigate).not.toHaveBeenCalled();
    } finally {
      uiStore.hasCompletedOnboarding = previous;
    }
  });

  it('handles a warm widget tap once even if the launch URL arrives late', async () => {
    (global as any).__E2E__ = false;
    getInitialURLSpy.mockResolvedValue('taskthread://widget/task');
    const add = jest.spyOn(Linking, 'addEventListener');
    try {
      renderHook(() => useDeepLinking());
      add.mock.calls[0][1]({url: 'taskthread://widget/voice'});
      await Promise.resolve();
      expect(mockNavigate.mock.calls).toEqual([[ROUTES.CAPTURE]]);
    } finally {
      add.mockRestore();
    }
  });

  it.each([
    ['', false],
    ['?autostart=1', true],
  ])(
    'routes cold benchmark URLs with suffix "%s"',
    async (suffix, autostart) => {
      getInitialURLSpy.mockResolvedValue('taskthread://e2e/benchmark' + suffix);
      renderHook(() => useDeepLinking());
      await Promise.resolve();
      expect(getInitialURLSpy).toHaveBeenCalledTimes(1);
      expect(mockNavigate.mock.calls).toEqual([
        [ROUTES.BENCHMARK_RUNNER, {autostart}],
      ]);
    },
  );

  it('does NOT navigate when __E2E__=false (benchmark navigation disabled)', async () => {
    (global as any).__E2E__ = false;
    getInitialURLSpy.mockResolvedValue('taskthread://e2e/benchmark');

    renderHook(() => useDeepLinking());

    await Promise.resolve();
    await Promise.resolve();

    expect(getInitialURLSpy).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('does NOT navigate when getInitialURL returns null (regular launch)', async () => {
    getInitialURLSpy.mockResolvedValue(null);

    renderHook(() => useDeepLinking());

    await Promise.resolve();
    await Promise.resolve();

    expect(getInitialURLSpy).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('does NOT navigate when getInitialURL returns an unrelated URL', async () => {
    getInitialURLSpy.mockResolvedValue('taskthread://chat?palId=foo');

    renderHook(() => useDeepLinking());

    await Promise.resolve();
    await Promise.resolve();

    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('swallows getInitialURL rejections without navigating', async () => {
    getInitialURLSpy.mockRejectedValue(new Error('linking unavailable'));

    expect(() => renderHook(() => useDeepLinking())).not.toThrow();

    await Promise.resolve();
    await Promise.resolve();

    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it.each([
    ['', false],
    ['?autostart=1', true],
    ['?autostart=0', false],
  ])(
    'routes warm benchmark URLs with suffix "%s"',
    async (suffix, autostart) => {
      getInitialURLSpy.mockResolvedValue(null);
      const add = jest.spyOn(Linking, 'addEventListener');
      try {
        renderHook(() => useDeepLinking());
        await Promise.resolve();
        expect(add).toHaveBeenCalledWith('url', expect.any(Function));
        expect(mockNavigate).not.toHaveBeenCalled();
        add.mock.calls[0][1]({url: 'taskthread://e2e/benchmark' + suffix});
        expect(mockNavigate.mock.calls).toEqual([
          [ROUTES.BENCHMARK_RUNNER, {autostart}],
        ]);
      } finally {
        add.mockRestore();
      }
    },
  );

  it('removes the warm-state url listener on unmount', async () => {
    getInitialURLSpy.mockResolvedValue(null);
    const removeSpy = jest.fn();
    const addEventListenerSpy = jest
      .spyOn(Linking, 'addEventListener')
      .mockImplementation(() => ({remove: removeSpy}) as any);

    const {unmount} = renderHook(() => useDeepLinking());
    await Promise.resolve();
    unmount();

    expect(removeSpy).toHaveBeenCalledTimes(1);
    addEventListenerSpy.mockRestore();
  });

  it('still registers the prod hub/run url listener when __E2E__=false', async () => {
    (global as any).__E2E__ = false;
    getInitialURLSpy.mockResolvedValue(null);
    const addEventListenerSpy = jest
      .spyOn(Linking, 'addEventListener')
      .mockImplementation(() => ({remove: jest.fn()}) as any);

    renderHook(() => useDeepLinking());
    await Promise.resolve();

    expect(addEventListenerSpy).toHaveBeenCalledWith(
      'url',
      expect.any(Function),
    );
    expect(addEventListenerSpy).toHaveBeenCalledTimes(1);
    addEventListenerSpy.mockRestore();
  });

  it('contains a synchronous addEventListener throw without breaking the hook lifecycle', async () => {
    getInitialURLSpy.mockResolvedValue(null);
    const addEventListenerSpy = jest
      .spyOn(Linking, 'addEventListener')
      .mockImplementation(() => {
        throw new Error('native-bridge-blew-up');
      });

    // The hook must still mount and unmount without surfacing the throw.
    const {unmount} = renderHook(() => useDeepLinking());
    await Promise.resolve();
    expect(() => unmount()).not.toThrow();

    addEventListenerSpy.mockRestore();
  });
});

describe('useDeepLinking — deep-link routing', () => {
  // The registered deep-link handler, captured from deepLinkService.addListener.
  const getHandler = (): ((params: any) => Promise<void>) => {
    const addListener = deepLinkService.addListener as jest.Mock;
    return addListener.mock.calls[addListener.mock.calls.length - 1][0];
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (global as any).__E2E__ = false;
    jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  });

  // M1: checkout flow removed — the chat host link routes straight to chat.
  it('routes the chat host link to the chat session', async () => {
    (palStore as any).pals = [{id: 'p1'}];
    renderHook(() => useDeepLinking());
    await getHandler()({
      url: 'taskthread://chat?palId=p1',
      scheme: 'taskthread',
      host: 'chat',
      queryParams: {palId: 'p1'},
    });
    expect(chatSessionStore.setActivePal).toHaveBeenCalledWith('p1');
  });
});
