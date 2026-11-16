import {assertContentNetworkAllowed} from '../services/privacy/contentPolicy';
/**
 * Lane A — AutomationBridge: typed wrapper around the NativeAutomation
 * TurboModule spec (`src/specs/NativeAutomation.ts`).
 *
 * Programs against the spec interface only — the Kotlin side is built
 * separately. Every method that touches the accessibility service first
 * checks `isServiceEnabled()` and throws `AutomationUnavailableError` when
 * the user has not enabled TaskThreadAutomationService, so callers never have
 * to remember the check.
 *
 * Known limitations (from bridge-contract.md):
 * - Android 17 Advanced Protection can silently revoke accessibility access
 *   for apps not verified as accessibility tools: `isServiceEnabled()` may
 *   return true while the OS blocks events. Surface a clear message.
 * - Some apps (banking, DRM) block accessibility or overlay; actions may
 *   no-op and report `ok: false`.
 */
import NativeAutomation from '../specs/NativeAutomation';
import type {
  ActionInput,
  ActionResult,
  RecordedEvent,
  ScreenNode,
  ScreenState,
} from './types';

/** Thrown whenever an operation needs the accessibility service and it is
 *  not enabled. Callers should direct the user at the disclosure screen,
 *  then `openAccessibilitySettings()`. */
export class AutomationUnavailableError extends Error {
  constructor(
    message = 'Task Thread automation service is not enabled. Enable it in Accessibility settings to run routines.',
  ) {
    super(message);
    this.name = 'AutomationUnavailableError';
  }
}

/** Thrown when the native side returns a payload that does not match the
 *  bridge contract (unparseable JSON or wrong shape). */
export class AutomationProtocolError extends Error {
  constructor(message: string) {
    super(`Automation bridge protocol error: ${message}`);
    this.name = 'AutomationProtocolError';
  }
}

/**
 * Structural type of the TurboModule spec, so tests can inject a fake
 * without touching TurboModuleRegistry.
 */
export interface NativeAutomationLike {
  isServiceEnabled(): Promise<boolean>;
  openAccessibilitySettings(): void;
  getScreenState(): Promise<string>;
  performAction(actionJson: string): Promise<string>;
  openApp(packageName: string): Promise<boolean>;
  startRecording(): void;
  stopRecording(): Promise<string>;
  takeScreenshot(): Promise<string | null>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJsonObject(raw: string, what: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new AutomationProtocolError(`${what} is not valid JSON`);
  }
  if (!isRecord(parsed)) {
    throw new AutomationProtocolError(`${what} is not a JSON object`);
  }
  return parsed;
}

function parseScreenState(raw: string): ScreenState {
  const obj = parseJsonObject(raw, 'ScreenState');
  if (!Array.isArray(obj.nodes)) {
    throw new AutomationProtocolError('ScreenState.nodes is not an array');
  }
  const nodes: ScreenNode[] = [];
  for (const entry of obj.nodes) {
    if (!isRecord(entry) || typeof entry.id !== 'number') {
      throw new AutomationProtocolError(
        'ScreenState node is missing a numeric id',
      );
    }
    nodes.push({
      id: entry.id,
      className:
        typeof entry.className === 'string' ? entry.className : undefined,
      text:
        typeof entry.text === 'string' || entry.text === null
          ? (entry.text as string | null)
          : undefined,
      contentDesc:
        typeof entry.contentDesc === 'string' || entry.contentDesc === null
          ? (entry.contentDesc as string | null)
          : undefined,
      viewId: typeof entry.viewId === 'string' ? entry.viewId : undefined,
      clickable:
        typeof entry.clickable === 'boolean' ? entry.clickable : undefined,
      scrollable:
        typeof entry.scrollable === 'boolean' ? entry.scrollable : undefined,
      enabled: typeof entry.enabled === 'boolean' ? entry.enabled : undefined,
      password:
        typeof entry.password === 'boolean' ? entry.password : undefined,
      focused: typeof entry.focused === 'boolean' ? entry.focused : undefined,
    });
  }
  return {
    packageName:
      typeof obj.packageName === 'string' ? obj.packageName : undefined,
    activityName:
      typeof obj.activityName === 'string' ? obj.activityName : undefined,
    timestamp: typeof obj.timestamp === 'number' ? obj.timestamp : undefined,
    nodes,
  };
}

function parseActionResult(raw: string): ActionResult {
  const obj = parseJsonObject(raw, 'ActionResult');
  if (obj.ok === true) {
    return {ok: true};
  }
  if (obj.ok === false) {
    return {
      ok: false,
      error: typeof obj.error === 'string' ? obj.error : 'unknown-error',
    };
  }
  throw new AutomationProtocolError('ActionResult.ok is not a boolean');
}

function parseRecordedEvents(raw: string): RecordedEvent[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new AutomationProtocolError('RecordedEvent[] is not valid JSON');
  }
  if (!Array.isArray(parsed)) {
    throw new AutomationProtocolError('RecordedEvent payload is not an array');
  }
  return parsed.map((entry, i) => {
    if (!isRecord(entry) || typeof entry.type !== 'string') {
      throw new AutomationProtocolError(`RecordedEvent[${i}] is malformed`);
    }
    const event: RecordedEvent = {
      t: typeof entry.t === 'number' ? entry.t : 0,
      type: entry.type,
    };
    if (typeof entry.nodeId === 'number') {
      event.nodeId = entry.nodeId;
    }
    if (typeof entry.label === 'string') {
      event.label = entry.label;
    }
    if (typeof entry.text === 'string') {
      event.text = entry.text;
    }
    if (entry.direction === 'forward' || entry.direction === 'backward') {
      event.direction = entry.direction;
    }
    if (typeof entry.packageName === 'string') {
      event.packageName = entry.packageName;
    }
    if (typeof entry.ms === 'number') {
      event.ms = entry.ms;
    }
    return event;
  });
}

export class AutomationBridge {
  constructor(
    private readonly native: NativeAutomationLike = NativeAutomation as unknown as NativeAutomationLike,
  ) {}

  /**
   * True when the user has enabled TaskThreadAutomationService. Never throws —
   * a failing check means "not enabled". (Caveat: on Android 17 with
   * Advanced Protection the OS can report enabled while silently blocking
   * events; treat repeated no-op actions as a hint to re-check settings.)
   */
  async isServiceEnabled(): Promise<boolean> {
    try {
      return await this.native.isServiceEnabled();
    } catch {
      return false;
    }
  }

  /** Opens the system Accessibility settings screen. Fire-and-forget. */
  openAccessibilitySettings(): void {
    this.native.openAccessibilitySettings();
  }

  /** Throws AutomationUnavailableError when the service is not enabled. */
  private async requireEnabled(): Promise<void> {
    const enabled = await this.isServiceEnabled();
    if (!enabled) {
      throw new AutomationUnavailableError();
    }
  }

  /** Serializes the current accessibility node tree; validates the shape. */
  async getScreenState(): Promise<ScreenState> {
    await this.requireEnabled();
    const raw = await this.native.getScreenState();
    return parseScreenState(raw);
  }

  /** Executes one typed action; returns the typed ActionResult. */
  async performAction(action: ActionInput): Promise<ActionResult> {
    assertContentNetworkAllowed('Routines in other apps');
    await this.requireEnabled();
    assertContentNetworkAllowed('Routines in other apps');
    const raw = await this.native.performAction(JSON.stringify(action));
    return parseActionResult(raw);
  }

  /**
   * Launches the given package's main activity. Resolves false when the
   * package is not found (not an error — the runner turns it into one).
   */
  async openApp(packageName: string): Promise<boolean> {
    assertContentNetworkAllowed('Routines in other apps');
    await this.requireEnabled();
    assertContentNetworkAllowed('Routines in other apps');
    return this.native.openApp(packageName);
  }

  /** Begins recording compact UI events into the service's ring buffer. */
  async startRecording(): Promise<void> {
    await this.requireEnabled();
    this.native.startRecording();
  }

  /** Stops recording and returns the captured events, validated. */
  async stopRecording(): Promise<RecordedEvent[]> {
    await this.requireEnabled();
    const raw = await this.native.stopRecording();
    return parseRecordedEvents(raw);
  }

  /** Best-effort screenshot (API 30+); null when unavailable. */
  async takeScreenshot(): Promise<string | null> {
    await this.requireEnabled();
    return this.native.takeScreenshot();
  }
}

/** Shared singleton for UI code; tests inject their own fakes. */
export const automationBridge = new AutomationBridge();
