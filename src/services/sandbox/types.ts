/**
 * Shared types for the on-device code sandbox.
 *
 * The sandbox is deliberately language-agnostic: a run request names a
 * `language`, the runner builds a self-contained HTML harness for that
 * language, hosts it in a locked-down WebView, and settles with a
 * `SandboxResult`. JavaScript is the only language with a bundled runtime
 * today; Python was evaluated and rejected for size/loading reasons — see
 * `README.md` in this directory for the measured numbers and the decision.
 */

export type SandboxLanguage = 'javascript' | 'python';

export interface SandboxRunRequest {
  language: SandboxLanguage;
  code: string;
  /** Wall-clock budget for the whole run. Defaults to DEFAULT_TIMEOUT_MS. */
  timeoutMs?: number;
  /** Cap on logs + serialized value, in chars. Defaults to DEFAULT_MAX_OUTPUT_CHARS. */
  maxOutputChars?: number;
}

export interface SandboxLogEntry {
  level: 'log' | 'info' | 'warn' | 'error';
  text: string;
}

export interface SandboxResult {
  ok: boolean;
  /**
   * Serialized completion / `return` value of the user code (e.g. `42`,
   * `"abc"`, `{"a":1}`, `undefined`). Always a string when `ok` is true.
   */
  value: string;
  logs: SandboxLogEntry[];
  /** Present when `ok` is false: the user-code error or a sandbox failure. */
  error?: string;
  /** True when logs/value were cut to fit the output cap. */
  truncated: boolean;
}

/**
 * Injectable runner interface. The production implementation is
 * `WebViewSandboxRunner` (hidden WebView + postMessage protocol); engines
 * depend only on this interface so their tests can substitute a fake.
 */
export interface SandboxRunner {
  run(request: SandboxRunRequest): Promise<SandboxResult>;
}

export const DEFAULT_TIMEOUT_MS = 10_000;
export const DEFAULT_MAX_OUTPUT_CHARS = 8_000;
/** Raw postMessage payloads larger than this are rejected unparsed. */
export const MAX_MESSAGE_CHARS = 32_768;
export const SANDBOX_MESSAGE_TYPE = 'sandbox-result';

export class SandboxTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`sandbox execution timed out after ${timeoutMs}ms`);
    this.name = 'SandboxTimeoutError';
  }
}
