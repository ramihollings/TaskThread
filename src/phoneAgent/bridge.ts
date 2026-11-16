import {assertContentNetworkAllowed} from '../services/privacy/contentPolicy';
import {TurboModuleRegistry} from 'react-native';
import type {Spec as AutomationSpec} from '../specs/NativeAutomation';

/**
 * Lane B bridge wrapper around the AutomationModule TurboModule spec
 * (`src/specs/NativeAutomation.ts`; JSON contract in
 * goals/artemis-automation-in-taskthread/hidden_files/bridge-contract.md).
 *
 * SIDELOAD-ONLY: every public method throws when `__PHONE_AGENT__` is
 * false. Nothing in the prod entry's import graph may import this module.
 */

// CI bundle-grep marker: a literal runtime string (Hermes can DCE
// pure-comment literals). If `phoneAgent/` appears in a prod Play APK's
// index.android.bundle, the __PHONE_AGENT__ gate has been violated.
export const PHONE_AGENT_BRIDGE_MARKER = 'phoneAgent/bridge';

/** One accessibility node from the ScreenState JSON contract. */
export interface ScreenNode {
  id: number;
  className: string;
  text: string | null;
  contentDesc: string | null;
  viewId: string | null;
  bounds: {l: number; t: number; r: number; b: number};
  clickable: boolean;
  scrollable: boolean;
  checkable: boolean;
  enabled: boolean;
  password: boolean;
  focused: boolean;
}

/** Parsed ScreenState JSON from getScreenState(). */
export interface ScreenState {
  packageName: string;
  activityName: string;
  timestamp: number;
  nodes: ScreenNode[];
}

/** Actions the bridge accepts (Action JSON input union). */
export type BridgeAction =
  | {type: 'tap_node'; nodeId: number}
  | {type: 'tap_xy'; x: number; y: number}
  | {type: 'set_text'; nodeId: number; text: string}
  | {type: 'scroll'; nodeId?: number; direction: 'forward' | 'backward'}
  | {type: 'back'}
  | {type: 'home'}
  | {type: 'recents'}
  | {type: 'wait'; ms: number}
  | {type: 'open_app'; packageName: string};

/** Parsed ActionResult JSON from performAction(). */
export interface ActionResult {
  ok: boolean;
  error?: string;
}

/**
 * Structural subset of the codegen Spec we actually call. Kept as an
 * interface (rather than importing the spec's runtime default) so tests
 * can inject a fake without touching TurboModuleRegistry.
 */
export interface NativeAutomationLike {
  isServiceEnabled(): Promise<boolean>;
  getScreenState(): Promise<string>;
  performAction(actionJson: string): Promise<string>;
  openApp(packageName: string): Promise<boolean>;
  takeScreenshot(): Promise<string | null>;
}

let cachedModule: NativeAutomationLike | null | undefined;

function resolveNativeModule(): NativeAutomationLike {
  if (cachedModule !== undefined) {
    if (cachedModule === null) {
      throw new Error(
        'AutomationModule native module is not available on this device.',
      );
    }
    return cachedModule;
  }
  const mod = TurboModuleRegistry.get<AutomationSpec>('AutomationModule');
  cachedModule = (mod ?? null) as NativeAutomationLike | null;
  if (cachedModule === null) {
    throw new Error(
      'AutomationModule native module is not available on this device.',
    );
  }
  return cachedModule;
}

/** For tests: clear the cached TurboModule lookup between cases. */
export function __resetPhoneAgentBridgeCacheForTests(): void {
  cachedModule = undefined;
}

function assertPhoneAgentBuild(): void {
  if (!__PHONE_AGENT__) {
    throw new Error(
      'Phone agent bridge is sideload-only: __PHONE_AGENT__ is false in this build.',
    );
  }
}

/**
 * Structural bridge interface. The session programs against this (not
 * the concrete class) so tests can inject fakes without subclassing.
 */
export interface PhoneAgentBridgeLike {
  isServiceEnabled(): Promise<boolean>;
  getScreenState(): Promise<ScreenState>;
  performAction(action: BridgeAction): Promise<ActionResult>;
  openApp(packageName: string): Promise<boolean>;
  takeScreenshot(): Promise<string | null>;
}

/**
 * Thin, typed wrapper over the AutomationModule native module. Construct
 * with an explicit `native` fake in tests; in production the TurboModule
 * is resolved lazily on first use.
 */
export class PhoneAgentBridge implements PhoneAgentBridgeLike {
  private native: NativeAutomationLike | null;

  constructor(native?: NativeAutomationLike) {
    assertPhoneAgentBuild();
    this.native = native ?? null;
  }

  private impl(): NativeAutomationLike {
    return this.native ?? resolveNativeModule();
  }

  /** True when the TaskThreadAutomationService accessibility service is enabled. */
  async isServiceEnabled(): Promise<boolean> {
    assertPhoneAgentBuild();
    return this.impl().isServiceEnabled();
  }

  /** Serializes the current accessibility node tree; parsed to ScreenState. */
  async getScreenState(): Promise<ScreenState> {
    assertPhoneAgentBuild();
    const json = await this.impl().getScreenState();
    return JSON.parse(json) as ScreenState;
  }

  /** Executes one bridge action; resolves to the parsed ActionResult. */
  async performAction(action: BridgeAction): Promise<ActionResult> {
    assertContentNetworkAllowed('Phone actions in other apps');
    assertPhoneAgentBuild();
    const json = await this.impl().performAction(JSON.stringify(action));
    return JSON.parse(json) as ActionResult;
  }

  /** Launches the given package's main activity. False when not found. */
  async openApp(packageName: string): Promise<boolean> {
    assertContentNetworkAllowed('Phone actions in other apps');
    assertPhoneAgentBuild();
    return this.impl().openApp(packageName);
  }

  /** Best-effort screenshot; base64 PNG or null when unavailable. */
  async takeScreenshot(): Promise<string | null> {
    assertPhoneAgentBuild();
    return this.impl().takeScreenshot();
  }
}
