/**
 * Shared types for the on-device browser tools (`browser_navigate`,
 * `browser_click`, `browser_type`, `browser_extract`).
 *
 * Modeled on the code sandbox (`src/services/sandbox`): a pure protocol
 * module builds the injected JavaScript and validates inbound messages,
 * a runner owns the run lifecycle against a mounted host component, and
 * the talent engines depend only on the `BrowserRunner` interface so
 * their tests can substitute a fake — no real WebView, no network.
 *
 * Unlike the sandbox, the browser WebView is a *persistent session*: it
 * loads real pages and keeps the active page between tool calls, because
 * the tools are defined against "the active browser page" (navigate,
 * then click/type/extract on what is showing).
 */

/** Bounded snapshot of the active page, produced by the extract script. */
export interface BrowserPageSnapshot {
  url: string;
  title: string;
  /** Visible page text (innerText), already capped — see MAX_PAGE_TEXT_CHARS. */
  text: string;
  /** True when the page text was cut to fit the cap. */
  truncated: boolean;
}

export interface BrowserRunResult {
  ok: boolean;
  /**
   * Plain-language label of the element a click/type acted on (its
   * visible text, aria-label, placeholder, or field name). Never the
   * typed value.
   */
  elementLabel?: string;
  /** True when a type target resolved to a password field. */
  passwordField?: boolean;
  /** Fresh page snapshot taken after the action settled. */
  page?: BrowserPageSnapshot;
  /** Present when `ok` is false. */
  error?: string;
}

/**
 * Injectable browser interface. The production implementation is
 * `WebViewBrowserRunner` (persistent hidden WebView + postMessage
 * protocol); engines depend only on this interface.
 */
export interface BrowserRunner {
  navigate(url: string): Promise<BrowserRunResult>;
  click(target: string): Promise<BrowserRunResult>;
  type(target: string, text: string): Promise<BrowserRunResult>;
  extract(selector?: string): Promise<BrowserRunResult>;
  /** URL of the active page, or null when nothing has been loaded yet. */
  getCurrentUrl(): string | null;
}

/** postMessage `type` every browser script result must carry. */
export const BROWSER_MESSAGE_TYPE = 'browser-result';
/** Wall-clock budget for a full page load (navigate). */
export const NAVIGATE_TIMEOUT_MS = 30_000;
/** Wall-clock budget for an injected-script action (click/type/extract). */
export const ACTION_TIMEOUT_MS = 15_000;
/** Pause after click/type before the follow-up snapshot, so SPA updates land. */
export const ACTION_SETTLE_MS = 500;
/** Cap on extracted page text returned to the model, in chars. */
export const MAX_PAGE_TEXT_CHARS = 8_000;
/** Raw postMessage payloads larger than this are rejected unparsed. */
export const MAX_BROWSER_MESSAGE_CHARS = 32_768;
