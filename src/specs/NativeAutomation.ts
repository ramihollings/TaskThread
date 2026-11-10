import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

/**
 * Codegen spec for the automation native module.
 *
 * This is the bridge API contract for BOTH automation lanes:
 *  - Lane A (Task Thread Routines, prod-safe): deterministic replay of
 *    human-defined routines through the accessibility service.
 *  - Lane B (autonomous phone agent, sideload-only): observe-act loop.
 *
 * Payloads are JSON strings (see docs in the goal workspace:
 * goals/artemis-automation-in-taskthread/hidden_files/bridge-contract.md):
 *  - getScreenState() -> ScreenState JSON
 *  - performAction(actionJson) -> ActionResult JSON
 *  - stopRecording() -> RecordedEvent[] JSON
 *
 * The Kotlin implementation lives in
 * android/app/src/main/java/com/taskthread/app/automation/.
 */
export interface Spec extends TurboModule {
  /** True when the TaskThreadAutomationService accessibility service is enabled by the user. */
  isServiceEnabled(): Promise<boolean>;
  /** Opens the system Accessibility settings screen so the user can enable the service. */
  openAccessibilitySettings(): void;
  /** Serializes the current accessibility node tree to ScreenState JSON. */
  getScreenState(): Promise<string>;
  /** Executes one action from Action JSON; resolves to ActionResult JSON. */
  performAction(actionJson: string): Promise<string>;
  /** Launches the given package's main activity. Resolves false when not found. */
  openApp(packageName: string): Promise<boolean>;
  /** Begins recording compact UI events into the service's ring buffer. */
  startRecording(): void;
  /** Stops recording and returns the captured RecordedEvent[] as JSON. */
  stopRecording(): Promise<string>;
  /** Best-effort screenshot (API 30+). Resolves to base64 PNG or null when unavailable. */
  takeScreenshot(): Promise<string | null>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('AutomationModule');
