/**
 * RN-side sandbox controller.
 *
 * `WebViewSandboxRunner` owns run lifecycle: it assigns each run an id,
 * builds the harness HTML via the pure protocol module, hands it to the
 * mounted `SandboxHost` (which renders the hidden, locked-down WebView),
 * correlates inbound `postMessage` payloads by id through
 * `parseSandboxMessage`, enforces the timeout, and unmounts the WebView
 * (host `stop`) as soon as the run settles.
 *
 * Runs are serialized: a single hidden WebView serves one run at a time,
 * and concurrent `run()` calls queue behind the in-flight run.
 *
 * If no host is mounted, runs resolve immediately with an error result —
 * mounting `<SandboxHost />` once near the chat UI root is the only
 * integration step (see README.md).
 */

import {
  buildSandboxHtmlForLanguage,
  parseSandboxMessage,
  truncateSandboxResult,
  withTimeout,
} from './protocol';
import {
  DEFAULT_MAX_OUTPUT_CHARS,
  DEFAULT_TIMEOUT_MS,
  SandboxResult,
  SandboxRunRequest,
  SandboxRunner,
} from './types';

export interface SandboxHostRun {
  id: string;
  html: string;
  onMessage: (raw: string) => void;
  onError: (error: Error) => void;
}

/**
 * Handle the runner uses to drive the mounted host component. Implemented
 * by `SandboxHost`; tests can register a fake.
 */
export interface SandboxHostHandle {
  start(run: SandboxHostRun): void;
  stop(id: string): void;
}

const errorResult = (error: string): SandboxResult => ({
  ok: false,
  value: '',
  logs: [],
  error,
  truncated: false,
});

export class WebViewSandboxRunner implements SandboxRunner {
  private host: SandboxHostHandle | null = null;
  private counter = 0;
  private queue: Promise<unknown> = Promise.resolve();

  /** Called by `SandboxHost` on mount; returns an unregister function. */
  registerHost(handle: SandboxHostHandle): () => void {
    this.host = handle;
    return () => {
      if (this.host === handle) {
        this.host = null;
      }
    };
  }

  hasHost(): boolean {
    return this.host !== null;
  }

  run(request: SandboxRunRequest): Promise<SandboxResult> {
    const task = this.queue.then(() => this.runExclusive(request));
    // Keep the queue alive regardless of individual run outcomes.
    this.queue = task.then(
      () => undefined,
      () => undefined,
    );
    return task;
  }

  private runExclusive(request: SandboxRunRequest): Promise<SandboxResult> {
    const host = this.host;
    if (!host) {
      return Promise.resolve(
        errorResult(
          'sandbox host is not mounted: <SandboxHost /> must be rendered by the chat UI before run_javascript can execute',
        ),
      );
    }

    const timeoutMs = request.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const maxOutputChars =
      request.maxOutputChars ?? DEFAULT_MAX_OUTPUT_CHARS;
    const id = `sbx-${Date.now().toString(36)}-${++this.counter}-${Math.floor(
      Math.random() * 1e9,
    ).toString(36)}`;
    const html = buildSandboxHtmlForLanguage(request.language, request.code, id);

    const settled = new Promise<SandboxResult>(resolve => {
      let done = false;
      const finish = (result: SandboxResult) => {
        if (done) {
          return;
        }
        done = true;
        host.stop(id);
        resolve(truncateSandboxResult(result, maxOutputChars));
      };
      host.start({
        id,
        html,
        onMessage: raw => {
          const parsed = parseSandboxMessage(raw, id, maxOutputChars);
          if (parsed) {
            finish(parsed);
          }
          // Anything else (wrong id/type, malformed, oversized) is
          // ignored: the run stays open until its own result or timeout.
        },
        onError: err => finish(errorResult(`sandbox WebView error: ${err.message}`)),
      });
    });

    return withTimeout(settled, timeoutMs).catch(err => {
      // On timeout the settled promise never fires, so unmount the WebView
      // here — this is also what kills runaway user code (e.g. while(true)).
      host.stop(id);
      return err instanceof Error && err.name === 'SandboxTimeoutError'
        ? errorResult(err.message)
        : errorResult(err instanceof Error ? err.message : String(err));
    });
  }
}

let defaultRunner: WebViewSandboxRunner | null = null;

/** Process-wide runner the talent engines use by default. */
export function getDefaultSandboxRunner(): WebViewSandboxRunner {
  if (!defaultRunner) {
    defaultRunner = new WebViewSandboxRunner();
  }
  return defaultRunner;
}

/** Test helper: drop the singleton so the next lookup creates a fresh one. */
export function resetDefaultSandboxRunner(): void {
  defaultRunner = null;
}
