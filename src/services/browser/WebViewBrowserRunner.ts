import {
  assertContentNetworkAllowed,
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../privacy/contentPolicy';
/**
 * RN-side browser controller.
 *
 * `WebViewBrowserRunner` owns the browser session lifecycle: it drives
 * the mounted `BrowserHost` (a persistent, hidden WebView), correlates
 * inbound `postMessage` payloads by run id through `parseBrowserMessage`,
 * enforces per-action timeouts, and tracks the active page (URL/title)
 * from the host's navigation callbacks.
 *
 * Sessions persist between tool calls — `browser_click`, `browser_type`,
 * and `browser_extract` act on whatever page the last `browser_navigate`
 * (or a click-triggered navigation) left showing. Actions are
 * serialized: one runs at a time and concurrent calls queue.
 *
 * If no host is mounted, calls resolve immediately with an error result —
 * mounting `<BrowserHost />` once near the chat UI root is the only
 * integration step (see README.md).
 */

import {withTimeout} from '../sandbox/protocol';
import {buildBrowserScript, parseBrowserMessage} from './protocol';
import {
  ACTION_SETTLE_MS,
  ACTION_TIMEOUT_MS,
  BrowserRunResult,
  BrowserRunner,
  NAVIGATE_TIMEOUT_MS,
} from './types';

/**
 * Handle the runner uses to drive the mounted host component.
 * Implemented by `BrowserHost`; tests can register a fake.
 */
export interface BrowserHostHandle {
  /** Point the session WebView at a URL (remounts the page). */
  loadUrl(url: string): void;
  /** Inject a script into the active page. */
  injectJavaScript(script: string): void;
}

const errorResult = (error: string): BrowserRunResult => ({ok: false, error});

const NO_HOST_ERROR =
  'browser host is not mounted: <BrowserHost /> must be rendered by the chat UI before the browser tools can run';
const NO_PAGE_ERROR =
  'no page is loaded in the browser yet — call browser_navigate first';

interface PendingScript {
  id: string;
  resolve: (result: BrowserRunResult) => void;
}

interface PendingLoad {
  resolve: (error?: string) => void;
}

export class WebViewBrowserRunner implements BrowserRunner {
  private host: BrowserHostHandle | null = null;
  private counter = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private pendingScript: PendingScript | null = null;
  private pendingLoad: PendingLoad | null = null;
  private hasPage = false;
  private currentUrl: string | null = null;
  private currentTitle = '';

  /** Called by `BrowserHost` on mount; returns an unregister function. */
  registerHost(handle: BrowserHostHandle): () => void {
    this.host = handle;
    const disposePolicy = subscribeContentPolicy(() => {
      if (!isContentNetworkAllowed()) {
        this.pendingLoad?.resolve('Browser paused by Stay on this device.');
        this.pendingLoad = null;
        this.pendingScript?.resolve(
          errorResult('Browser paused by Stay on this device.'),
        );
        this.pendingScript = null;
        this.hasPage = false;
        this.currentUrl = null;
        this.currentTitle = '';
      }
    });
    return () => {
      disposePolicy();
      if (this.host === handle) {
        this.host = null;
      }
    };
  }

  hasHost(): boolean {
    return this.host !== null;
  }

  getCurrentUrl(): string | null {
    return this.currentUrl;
  }

  // -- Host callbacks (invoked by BrowserHost) ---------------------------

  /** Route a raw WebView postMessage payload to the pending script run. */
  handleMessage(raw: string): void {
    const pending = this.pendingScript;
    if (!pending) {
      return;
    }
    const parsed = parseBrowserMessage(raw, pending.id);
    if (parsed) {
      this.pendingScript = null;
      pending.resolve(parsed);
    }
    // Anything else (wrong id/type, malformed, oversized) is ignored:
    // the run stays open until its own result or timeout.
  }

  /** The host finished loading the current page (or a navigation). */
  notifyLoadEnd(): void {
    const pending = this.pendingLoad;
    if (pending) {
      this.pendingLoad = null;
      pending.resolve(undefined);
    }
  }

  /** The host failed to load the current page. */
  notifyLoadError(error: Error): void {
    const pending = this.pendingLoad;
    if (pending) {
      this.pendingLoad = null;
      pending.resolve(error.message);
    }
  }

  /** Keep the session's notion of the active page current. */
  notifyNavigation(url: string, title: string): void {
    if (url) {
      this.currentUrl = url;
    }
    if (typeof title === 'string') {
      this.currentTitle = title;
    }
  }

  // -- BrowserRunner ------------------------------------------------------

  navigate(url: string): Promise<BrowserRunResult> {
    return this.enqueue(() => this.navigateExclusive(url));
  }

  click(target: string): Promise<BrowserRunResult> {
    return this.enqueue(async () => {
      const refused = this.requirePage();
      if (refused) {
        return refused;
      }
      const result = await this.runScript({kind: 'click', target});
      return result.ok ? this.withSnapshot(result) : result;
    });
  }

  type(target: string, text: string): Promise<BrowserRunResult> {
    return this.enqueue(async () => {
      const refused = this.requirePage();
      if (refused) {
        return refused;
      }
      const result = await this.runScript({kind: 'type', target, text});
      return result.ok ? this.withSnapshot(result) : result;
    });
  }

  extract(selector?: string): Promise<BrowserRunResult> {
    return this.enqueue(async () => {
      const refused = this.requirePage();
      if (refused) {
        return refused;
      }
      return this.runScript({kind: 'extract', selector});
    });
  }

  // -- Internals ----------------------------------------------------------

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(() => {
      assertContentNetworkAllowed('Browser tools');
      return task();
    });
    // Keep the queue alive regardless of individual outcomes.
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private requirePage(): BrowserRunResult | null {
    if (!this.host) {
      return errorResult(NO_HOST_ERROR);
    }
    if (!this.hasPage) {
      return errorResult(NO_PAGE_ERROR);
    }
    return null;
  }

  private async navigateExclusive(url: string): Promise<BrowserRunResult> {
    const host = this.host;
    if (!host) {
      return errorResult(NO_HOST_ERROR);
    }
    const loadError = await this.waitForLoad(() => host.loadUrl(url));
    if (loadError) {
      this.hasPage = false;
      return errorResult(`could not load ${url}: ${loadError}`);
    }
    this.hasPage = true;
    this.currentUrl = url;
    const snapshot = await this.runScript({kind: 'extract'});
    if (!snapshot.ok) {
      return errorResult(
        `page loaded but its content could not be read: ${snapshot.error ?? 'unknown error'}`,
      );
    }
    // Prefer the page's own URL — it reflects any redirects that ran.
    if (snapshot.page?.url) {
      this.currentUrl = snapshot.page.url;
    }
    return snapshot;
  }

  /** After a successful click/type, settle briefly, then snapshot the page. */
  private async withSnapshot(
    result: BrowserRunResult,
  ): Promise<BrowserRunResult> {
    await new Promise(resolve => setTimeout(resolve, ACTION_SETTLE_MS));
    const snapshot = await this.runScript({kind: 'extract'});
    if (snapshot.ok && snapshot.page) {
      return {...result, page: snapshot.page};
    }
    // The action itself succeeded; a failed follow-up snapshot (e.g. the
    // click navigated and the new page is still loading) is not fatal —
    // report where the browser is from the navigation state instead.
    if (this.currentUrl) {
      return {
        ...result,
        page: {
          url: this.currentUrl,
          title: this.currentTitle,
          text: '',
          truncated: false,
        },
      };
    }
    return result;
  }

  private waitForLoad(trigger: () => void): Promise<string | undefined> {
    const settled = new Promise<string | undefined>(resolve => {
      this.pendingLoad = {resolve};
      try {
        trigger();
      } catch (e) {
        this.pendingLoad = null;
        resolve(e instanceof Error ? e.message : String(e));
      }
    });
    return withTimeout(settled, NAVIGATE_TIMEOUT_MS).catch(err => {
      this.pendingLoad = null;
      return err instanceof Error && err.name === 'SandboxTimeoutError'
        ? `page load timed out after ${NAVIGATE_TIMEOUT_MS}ms`
        : err instanceof Error
          ? err.message
          : String(err);
    });
  }

  private runScript(
    action: Parameters<typeof buildBrowserScript>[1],
  ): Promise<BrowserRunResult> {
    if (!isContentNetworkAllowed()) {
      return Promise.resolve(
        errorResult('Browser paused by Stay on this device.'),
      );
    }
    const host = this.host;
    if (!host) {
      return Promise.resolve(errorResult(NO_HOST_ERROR));
    }
    const id = `bm-${Date.now().toString(36)}-${++this.counter}-${Math.floor(
      Math.random() * 1e9,
    ).toString(36)}`;
    const script = buildBrowserScript(id, action);

    const settled = new Promise<BrowserRunResult>(resolve => {
      this.pendingScript = {id, resolve};
      try {
        host.injectJavaScript(script);
      } catch (e) {
        this.pendingScript = null;
        resolve(
          errorResult(
            `could not inject browser script: ${e instanceof Error ? e.message : String(e)}`,
          ),
        );
      }
    });

    return withTimeout(settled, ACTION_TIMEOUT_MS).catch(err => {
      this.pendingScript = null;
      return err instanceof Error && err.name === 'SandboxTimeoutError'
        ? errorResult(`browser action timed out after ${ACTION_TIMEOUT_MS}ms`)
        : errorResult(err instanceof Error ? err.message : String(err));
    });
  }
}

let defaultRunner: WebViewBrowserRunner | null = null;

/** Process-wide runner the talent engines use by default. */
export function getDefaultBrowserRunner(): WebViewBrowserRunner {
  if (!defaultRunner) {
    defaultRunner = new WebViewBrowserRunner();
  }
  return defaultRunner;
}

/** Test helper: drop the singleton so the next lookup creates a fresh one. */
export function resetDefaultBrowserRunner(): void {
  defaultRunner = null;
}
