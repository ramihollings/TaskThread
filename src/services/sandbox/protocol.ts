/**
 * Pure protocol pieces for the WebView sandbox: harness HTML generation,
 * inbound-message validation, output truncation, and a timeout wrapper.
 *
 * Everything in this file is side-effect free and unit-testable without a
 * real WebView. The React Native side (WebViewSandboxRunner + SandboxHost)
 * is a thin shell around these functions.
 */

import {
  DEFAULT_MAX_OUTPUT_CHARS,
  MAX_MESSAGE_CHARS,
  SANDBOX_MESSAGE_TYPE,
  SandboxLanguage,
  SandboxLogEntry,
  SandboxResult,
  SandboxTimeoutError,
} from './types';

const LOG_LEVELS: ReadonlySet<string> = new Set([
  'log',
  'info',
  'warn',
  'error',
]);

const TRUNCATION_MARKER = '…[truncated]';

/**
 * Content-Security-Policy for the harness page. `default-src 'none'` denies
 * every resource type by default; the only relaxation is inline script —
 * the harness itself plus the user code inlined into it — because the whole
 * page is generated on-device and shipped as a single HTML string.
 * `connect-src 'none'` is spelled out (redundant with default-src) so the
 * no-network rule survives a future edit to default-src.
 */
export const SANDBOX_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; connect-src 'none'; " +
  "base-uri 'none'; form-action 'none'";

/**
 * Escape user code for inlining into a `<script>` block. A literal
 * `</script` sequence inside a string/regex/comment in the user code would
 * otherwise terminate the block early. Inserting a backslash before the
 * slash (`<\/script`) is semantics-preserving in JS strings, template
 * literals, and regex literals (all treat `\/` as `/`), and harmless in
 * comments.
 */
function escapeForScriptBlock(code: string): string {
  return code.replace(/<(\/script)/gi, '<\\$1');
}

/**
 * The in-page harness, shared by every language builder. It:
 *  - captures console.log/info/warn/error into an array,
 *  - removes the network entry points (fetch/XHR/WebSocket) as defense in
 *    depth — CSP `connect-src 'none'` on an opaque about:blank origin is
 *    the authoritative block,
 *  - runs the language-specific body (which must call `__sbxOk(value)` or
 *    `__sbxErr(error)` exactly once; double-settle is guarded),
 *  - posts `{type:'sandbox-result', id, ok, value, logs, error?}` back via
 *    `window.ReactNativeWebView.postMessage`.
 *
 * NOTE: the harness source must never contain the literal sequence
 * `</script` except for its own closing tag, and must not reference any
 * external URL.
 */
function buildHarnessHtml(id: string, bodyScript: string): string {
  const idLiteral = JSON.stringify(id).replace(/</g, '\\u003c');
  return [
    '<!DOCTYPE html>',
    '<html>',
    '<head>',
    '<meta charset="utf-8" />',
    `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}" />`,
    '</head>',
    '<body>',
    '<script>',
    '(function () {',
    "  'use strict';",
    `  var __sbxId = ${idLiteral};`,
    '  var __sbxLogs = [];',
    '  var __sbxSettled = false;',
    '  function __sbxCap(s, n) {',
    '    s = String(s);',
    "    return s.length > n ? s.slice(0, n) + '…[truncated]' : s;",
    '  }',
    '  function __sbxStringify(v) {',
    "    if (v === undefined) return 'undefined';",
    "    if (v === null) return 'null';",
    '    var t = typeof v;',
    "    if (t === 'string') return JSON.stringify(v);",
    "    if (t === 'number' || t === 'boolean') return String(v);",
    "    if (t === 'bigint') return String(v) + 'n';",
    "    if (t === 'symbol') return String(v);",
    "    if (t === 'function') return '[function ' + (v.name || 'anonymous') + ']';",
    "    if (v instanceof Error) return v.name + ': ' + v.message;",
    '    try {',
    '      var seen = [];',
    '      var s = JSON.stringify(v, function (k, val) {',
    "        if (typeof val === 'bigint') return String(val) + 'n';",
    "        if (typeof val === 'function') return '[function]';",
    "        if (typeof val === 'undefined') return 'undefined';",
    "        if (val && typeof val === 'object') {",
    "          if (seen.indexOf(val) !== -1) return '[circular]';",
    '          seen.push(val);',
    '        }',
    '        return val;',
    '      });',
    '      return s === undefined ? String(v) : __sbxCap(s, 4000);',
    '    } catch (e) {',
    "      try { return String(v); } catch (e2) { return '[unserializable]'; }",
    '    }',
    '  }',
    '  function __sbxFormat(v) {',
    "    return typeof v === 'string' ? v : __sbxStringify(v);",
    '  }',
    '  function __sbxPush(level, args) {',
    '    if (__sbxLogs.length >= 200) return;',
    '    var parts = [];',
    '    for (var i = 0; i < args.length; i++) parts.push(__sbxFormat(args[i]));',
    "    __sbxLogs.push({level: level, text: __sbxCap(parts.join(' '), 1000)});",
    '  }',
    '  var __sbxConsole = {',
    "    log: function () { __sbxPush('log', arguments); },",
    "    info: function () { __sbxPush('info', arguments); },",
    "    warn: function () { __sbxPush('warn', arguments); },",
    "    error: function () { __sbxPush('error', arguments); },",
    "    debug: function () { __sbxPush('log', arguments); },",
    '  };',
    '  function __sbxPost(payload) {',
    '    if (__sbxSettled) return;',
    '    __sbxSettled = true;',
    '    try {',
    '      var s = JSON.stringify(payload);',
    '      var guard = 0;',
    '      while (s.length > 24000 && payload.logs.length > 0 && guard < 250) {',
    '        payload.logs = payload.logs.slice(0, payload.logs.length - 1);',
    '        payload.truncated = true;',
    '        s = JSON.stringify(payload);',
    '        guard++;',
    '      }',
    '      window.ReactNativeWebView.postMessage(s);',
    '    } catch (e) {}',
    '  }',
    '  function __sbxOk(v) {',
    `    __sbxPost({type: '${SANDBOX_MESSAGE_TYPE}', id: __sbxId, ok: true, value: __sbxStringify(v), logs: __sbxLogs});`,
    '  }',
    '  function __sbxErr(e) {',
    '    var msg;',
    '    if (e && e.message) {',
    "      msg = e.name ? String(e.name) + ': ' + String(e.message) : String(e.message);",
    '    } else {',
    '      msg = String(e);',
    '    }',
    `    __sbxPost({type: '${SANDBOX_MESSAGE_TYPE}', id: __sbxId, ok: false, value: '', logs: __sbxLogs, error: msg});`,
    '  }',
    "  window.addEventListener('unhandledrejection', function (ev) {",
    '    __sbxErr(ev.reason);',
    '  });',
    '  try { window.fetch = undefined; } catch (e) {}',
    '  try { window.XMLHttpRequest = undefined; } catch (e) {}',
    '  try { window.WebSocket = undefined; } catch (e) {}',
    bodyScript,
    '})();',
    '</' + 'script>',
    '</body>',
    '</html>',
  ].join('\n');
}

/**
 * Build the self-contained sandbox page for JavaScript user code.
 *
 * The code is wrapped in an async function so top-level `return` captures
 * the result value and top-level `await` works; the settled value/error is
 * posted back through the harness. Pure and deterministic.
 */
export function buildSandboxHtml(code: string, id: string): string {
  const body = [
    '  (async function () {',
    '    try {',
    '      var __sbxValue = await (async function (console) {',
    escapeForScriptBlock(code),
    '      })(__sbxConsole);',
    '      __sbxOk(__sbxValue);',
    '    } catch (e) {',
    '      __sbxErr(e);',
    '    }',
    '  })();',
  ].join('\n');
  return buildHarnessHtml(id, body);
}

/**
 * Stub harness for Python. The protocol and runner are language-agnostic,
 * but no Python runtime is bundled (Pyodide was evaluated and rejected —
 * see README.md), so a Python run settles immediately with an explanatory
 * error instead of executing. Kept so wiring a future runtime only means
 * replacing this body script.
 */
export function buildPythonSandboxHtml(_code: string, id: string): string {
  const body = [
    '  // TODO(python): load a bundled Python runtime here and evaluate the',
    '  // user code, settling via __sbxOk/__sbxErr like the JavaScript body.',
    "  __sbxErr(new Error('Python is not available in this build: no Python runtime is bundled (see src/services/sandbox/README.md). Use run_javascript instead.'));",
  ].join('\n');
  return buildHarnessHtml(id, body);
}

export function buildSandboxHtmlForLanguage(
  language: SandboxLanguage,
  code: string,
  id: string,
): string {
  return language === 'python'
    ? buildPythonSandboxHtml(code, id)
    : buildSandboxHtml(code, id);
}

function cutTo(text: string, allowed: number): string {
  if (text.length <= allowed) {
    return text;
  }
  if (allowed <= TRUNCATION_MARKER.length) {
    return text.slice(0, Math.max(0, allowed));
  }
  return text.slice(0, allowed - TRUNCATION_MARKER.length) + TRUNCATION_MARKER;
}

/**
 * Enforce the output cap on a settled result. Logs get at least half the
 * budget (more when the value is short); the value gets whatever remains.
 * Entries past the log budget are dropped and `truncated` is set whenever
 * anything is cut or dropped. The combined logs + value length never
 * exceeds `maxChars`.
 */
export function truncateSandboxResult(
  result: SandboxResult,
  maxChars: number = DEFAULT_MAX_OUTPUT_CHARS,
): SandboxResult {
  const cap = Math.max(0, maxChars);
  const value = typeof result.value === 'string' ? result.value : '';
  let truncated = !!result.truncated;

  const logsBudget = Math.min(
    cap,
    Math.max(Math.floor(cap / 2), cap - Math.min(value.length, cap)),
  );
  const keptLogs: SandboxLogEntry[] = [];
  let used = 0;
  for (const entry of result.logs ?? []) {
    const remaining = logsBudget - used;
    if (remaining <= 0) {
      truncated = true;
      break;
    }
    if (entry.text.length > remaining) {
      keptLogs.push({level: entry.level, text: cutTo(entry.text, remaining)});
      used = logsBudget;
      truncated = true;
    } else {
      keptLogs.push(entry);
      used += entry.text.length;
    }
  }

  const valueBudget = cap - used;
  let nextValue = value;
  if (value.length > valueBudget) {
    nextValue = cutTo(value, Math.max(0, valueBudget));
    truncated = true;
  }

  return {...result, value: nextValue, logs: keptLogs, truncated};
}

/**
 * Validate and normalize a raw `postMessage` payload from the sandbox
 * WebView. Returns `null` for anything that is not a well-formed result for
 * the expected run: non-string input, oversized payloads, malformed JSON,
 * wrong message type, or a mismatched run id. Valid results are normalized
 * (log levels coerced to the known set, entry counts/lengths bounded) and
 * passed through the output truncation cap.
 */
export function parseSandboxMessage(
  raw: unknown,
  expectedId: string,
  maxOutputChars: number = DEFAULT_MAX_OUTPUT_CHARS,
): SandboxResult | null {
  if (typeof raw !== 'string' || raw.length === 0) {
    return null;
  }
  if (raw.length > MAX_MESSAGE_CHARS) {
    return null;
  }
  let parsed: any;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') {
    return null;
  }
  if (parsed.type !== SANDBOX_MESSAGE_TYPE || parsed.id !== expectedId) {
    return null;
  }
  if (typeof parsed.ok !== 'boolean') {
    return null;
  }

  const logs: SandboxLogEntry[] = [];
  if (Array.isArray(parsed.logs)) {
    for (const entry of parsed.logs.slice(0, 200)) {
      if (!entry || typeof entry !== 'object') {
        continue;
      }
      const level = LOG_LEVELS.has(entry.level) ? entry.level : 'log';
      const text =
        typeof entry.text === 'string' ? entry.text.slice(0, 2000) : '';
      logs.push({level, text});
    }
  }

  const result: SandboxResult = {
    ok: parsed.ok,
    value: typeof parsed.value === 'string' ? parsed.value : '',
    logs,
    truncated: parsed.truncated === true,
  };
  if (!parsed.ok) {
    result.error =
      typeof parsed.error === 'string' && parsed.error
        ? parsed.error
        : 'sandbox execution failed';
  }
  return truncateSandboxResult(result, maxOutputChars);
}

/**
 * Race a promise against a timeout. Rejects with `SandboxTimeoutError`
 * when the promise has not settled within `timeoutMs`; the timer is always
 * cleared once the race settles.
 */
export function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new SandboxTimeoutError(timeoutMs)),
      timeoutMs,
    );
    promise.then(
      value => {
        clearTimeout(timer);
        resolve(value);
      },
      err => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}
