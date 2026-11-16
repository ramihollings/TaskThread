import {applyContentPolicy} from '../../services/privacy/contentPolicy';
/**
 * Lane A — AutomationBridge tests. The NativeAutomation TurboModule spec is
 * mocked (hoisted), so the real TurboModuleRegistry is never touched.
 */
import {
  AutomationBridge,
  AutomationUnavailableError,
  AutomationProtocolError,
} from '../AutomationBridge';
import type {ScreenState} from '../types';

const mockNative = {
  isServiceEnabled: jest.fn(),
  openAccessibilitySettings: jest.fn(),
  getScreenState: jest.fn(),
  performAction: jest.fn(),
  openApp: jest.fn(),
  startRecording: jest.fn(),
  stopRecording: jest.fn(),
  takeScreenshot: jest.fn(),
};

jest.mock('../../specs/NativeAutomation', () => ({
  __esModule: true,
  default: mockNative,
}));

const VALID_SCREEN_STATE: ScreenState = {
  packageName: 'com.example.app',
  activityName: 'com.example.app.MainActivity',
  timestamp: 1729286400000,
  nodes: [
    {
      id: 0,
      className: 'android.widget.FrameLayout',
      text: null,
      contentDesc: null,
      viewId: null,
      clickable: false,
      password: false,
    },
    {
      id: 12,
      className: 'android.widget.Button',
      text: 'Search',
      viewId: 'com.example.app:id/search',
      clickable: true,
      password: false,
    },
  ],
};

describe('AutomationBridge', () => {
  let bridge: AutomationBridge;

  beforeEach(() => {
    jest.clearAllMocks();
    mockNative.isServiceEnabled.mockResolvedValue(true);
    bridge = new AutomationBridge(mockNative);
  });

  it('isServiceEnabled returns the native value', async () => {
    await expect(bridge.isServiceEnabled()).resolves.toBe(true);
    mockNative.isServiceEnabled.mockResolvedValue(false);
    await expect(bridge.isServiceEnabled()).resolves.toBe(false);
  });

  it('isServiceEnabled never throws — a failing check means disabled', async () => {
    mockNative.isServiceEnabled.mockRejectedValue(new Error('boom'));
    await expect(bridge.isServiceEnabled()).resolves.toBe(false);
  });

  it('getScreenState parses and validates ScreenState JSON', async () => {
    mockNative.getScreenState.mockResolvedValue(
      JSON.stringify(VALID_SCREEN_STATE),
    );
    const state = await bridge.getScreenState();
    expect(state.packageName).toBe('com.example.app');
    expect(state.nodes).toHaveLength(2);
    expect(state.nodes[1].text).toBe('Search');
  });

  it('getScreenState throws AutomationProtocolError on malformed payloads', async () => {
    mockNative.getScreenState.mockResolvedValue('not json');
    await expect(bridge.getScreenState()).rejects.toBeInstanceOf(
      AutomationProtocolError,
    );
    mockNative.getScreenState.mockResolvedValue(
      JSON.stringify({nodes: 'nope'}),
    );
    await expect(bridge.getScreenState()).rejects.toBeInstanceOf(
      AutomationProtocolError,
    );
    mockNative.getScreenState.mockResolvedValue(
      JSON.stringify({nodes: [{text: 'missing id'}]}),
    );
    await expect(bridge.getScreenState()).rejects.toBeInstanceOf(
      AutomationProtocolError,
    );
  });

  it('performAction sends typed JSON and parses the ActionResult', async () => {
    mockNative.performAction.mockResolvedValue(JSON.stringify({ok: true}));
    const result = await bridge.performAction({type: 'tap_node', nodeId: 12});
    expect(mockNative.performAction).toHaveBeenCalledWith(
      JSON.stringify({type: 'tap_node', nodeId: 12}),
    );
    expect(result).toEqual({ok: true});

    mockNative.performAction.mockResolvedValue(
      JSON.stringify({ok: false, error: 'node gone'}),
    );
    await expect(bridge.performAction({type: 'back'})).resolves.toEqual({
      ok: false,
      error: 'node gone',
    });
  });

  it('performAction throws AutomationProtocolError on a bad result payload', async () => {
    mockNative.performAction.mockResolvedValue(JSON.stringify({ok: 'maybe'}));
    await expect(bridge.performAction({type: 'home'})).rejects.toBeInstanceOf(
      AutomationProtocolError,
    );
  });

  it('openApp delegates and returns the native boolean', async () => {
    mockNative.openApp.mockResolvedValue(true);
    await expect(bridge.openApp('com.example.app')).resolves.toBe(true);
    expect(mockNative.openApp).toHaveBeenCalledWith('com.example.app');
  });

  it('stopRecording parses and validates RecordedEvent[]', async () => {
    mockNative.stopRecording.mockResolvedValue(
      JSON.stringify([
        {t: 0, type: 'tap_node', nodeId: 12, label: 'Search'},
        {t: 1200, type: 'set_text', nodeId: 5, text: '***'},
      ]),
    );
    const events = await bridge.stopRecording();
    expect(events).toHaveLength(2);
    expect(events[1].text).toBe('***');
  });

  it('takeScreenshot returns the native value', async () => {
    mockNative.takeScreenshot.mockResolvedValue('base64...');
    await expect(bridge.takeScreenshot()).resolves.toBe('base64...');
    mockNative.takeScreenshot.mockResolvedValue(null);
    await expect(bridge.takeScreenshot()).resolves.toBeNull();
  });

  it('throws AutomationUnavailableError when the service is disabled', async () => {
    mockNative.isServiceEnabled.mockResolvedValue(false);
    await expect(bridge.getScreenState()).rejects.toBeInstanceOf(
      AutomationUnavailableError,
    );
    await expect(bridge.performAction({type: 'home'})).rejects.toBeInstanceOf(
      AutomationUnavailableError,
    );
    await expect(bridge.openApp('com.example.app')).rejects.toBeInstanceOf(
      AutomationUnavailableError,
    );
    await expect(bridge.startRecording()).rejects.toBeInstanceOf(
      AutomationUnavailableError,
    );
    await expect(bridge.stopRecording()).rejects.toBeInstanceOf(
      AutomationUnavailableError,
    );
    await expect(bridge.takeScreenshot()).rejects.toBeInstanceOf(
      AutomationUnavailableError,
    );
    // Nothing reached the native side.
    expect(mockNative.getScreenState).not.toHaveBeenCalled();
    expect(mockNative.performAction).not.toHaveBeenCalled();
  });

  it('openAccessibilitySettings delegates to the native module', () => {
    bridge.openAccessibilitySettings();
    expect(mockNative.openAccessibilitySettings).toHaveBeenCalledTimes(1);
  });
});

it('rechecks local privacy after the native availability await before dispatching a routine action', async () => {
  mockNative.isServiceEnabled.mockImplementation(async () => {
    applyContentPolicy({hydrated: true, localOnly: true});
    return true;
  });
  const bridge = new AutomationBridge(mockNative);
  await expect(
    bridge.performAction({type: 'set_text', nodeId: 1, text: 'private'}),
  ).rejects.toThrow('Stay on this device');
  expect(mockNative.performAction).not.toHaveBeenCalled();
});
