/**
 * Pure protocol pieces for the browser tools: injected-JavaScript
 * builders and inbound-message validation.
 *
 * Everything in this file is side-effect free and unit-testable without a
 * real WebView. The React Native side (WebViewBrowserRunner +
 * BrowserHost) is a thin shell around these functions — the same split
 * the code sandbox uses (`src/services/sandbox/protocol.ts`).
 *
 * The injected scripts run in the *page's* context (the page is an
 * arbitrary website), so every model-supplied string is embedded via
 * `jsonLiteral` (JSON encoding with `<` escaped, so a payload can never
 * break out of its string), and every result comes back through the
 * single validated `window.ReactNativeWebView.postMessage` channel.
 */

import {
  BROWSER_MESSAGE_TYPE,
  BrowserRunResult,
  MAX_BROWSER_MESSAGE_CHARS,
  MAX_PAGE_TEXT_CHARS,
} from './types';

export type BrowserScriptAction =
  | {kind: 'click'; target: string}
  | {kind: 'type'; target: string; text: string}
  | {kind: 'extract'; selector?: string};

/** In-page cap before the runner-side cap: keeps postMessage payloads small. */
const IN_PAGE_TEXT_CAP = 12_000;
const TRUNCATION_MARKER = '…[truncated]';

/** Embed a value as a JS literal that is safe inside page script. */
function jsonLiteral(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/**
 * In-page helpers shared by every action script. `__bmResolve` finds the
 * element a model-supplied `target` refers to: exact visible-text /
 * aria-label / placeholder match on interactive elements first, then a
 * substring match, then a CSS selector interpretation of the target.
 */
const HELPERS = [
  '  function __bmText(el) {',
  "    return ((el.innerText || el.textContent || '') + '').trim();",
  '  }',
  '  function __bmShort(s) {',
  "    return String(s || '').replace(/\\s+/g, ' ').trim().slice(0, 120);",
  '  }',
  '  function __bmLabel(el) {',
  '    var t = "";',
  '    if (el.getAttribute) {',
  "      t = el.getAttribute('aria-label') || el.getAttribute('title') || '';",
  '    }',
  '    if (!t) t = __bmText(el);',
  "    if (!t && 'value' in el) t = String(el.value || '');",
  '    if (!t && el.getAttribute) {',
  "      t = el.getAttribute('placeholder') || '';",
  '    }',
  '    return __bmShort(t);',
  '  }',
  '  function __bmFieldLabel(el) {',
  '    var t = "";',
  '    if (el.getAttribute) {',
  "      t = el.getAttribute('aria-label') || el.getAttribute('placeholder') ||",
  "          el.getAttribute('name') || el.getAttribute('title') || '';",
  '    }',
  '    if (!t && el.id) {',
  "      var labels = document.getElementsByTagName('label');",
  '      for (var j = 0; j < labels.length; j++) {',
  '        if (labels[j].htmlFor === el.id) { t = __bmText(labels[j]); break; }',
  '      }',
  '    }',
  "    return __bmShort(t) || 'field';",
  '  }',
  '  function __bmResolve(target) {',
  "    var pool = document.querySelectorAll('a, button, input, textarea, select, [role=\"button\"], [role=\"link\"], [onclick], [contenteditable=\"true\"]');",
  '    var needle = String(target).trim().toLowerCase();',
  '    var i, el, label;',
  '    for (i = 0; i < pool.length; i++) {',
  '      el = pool[i];',
  '      label = (__bmLabel(el) || __bmFieldLabel(el)).toLowerCase();',
  '      if (label && label === needle) return el;',
  '    }',
  '    for (i = 0; i < pool.length; i++) {',
  '      el = pool[i];',
  '      label = (__bmLabel(el) || __bmFieldLabel(el)).toLowerCase();',
  '      if (label && label.indexOf(needle) !== -1) return el;',
  '    }',
  '    try {',
  '      el = document.querySelector(target);',
  '      if (el) return el;',
  '    } catch (e) {}',
  '    return null;',
  '  }',
  '  function __bmSnapshot(selector) {',
  '    var root = document.body;',
  '    if (selector) {',
  '      try { root = document.querySelector(selector); } catch (e) { root = null; }',
  '      if (!root) return null;',
  '    }',
  "    var text = '';",
  "    try { text = root ? (root.innerText || root.textContent || '') : ''; } catch (e) {}",
  "    text = String(text).replace(/\\n{3,}/g, '\\n\\n').trim();",
  '    var truncated = false;',
  `    if (text.length > ${IN_PAGE_TEXT_CAP}) {`,
  `      text = text.slice(0, ${IN_PAGE_TEXT_CAP});`,
  '      truncated = true;',
  '    }',
  '    return {',
  '      url: location.href,',
  "      title: document.title || '',",
  '      text: text,',
  '      truncated: truncated,',
  '    };',
  '  }',
].join('\n');

function actionBody(action: BrowserScriptAction): string[] {
  switch (action.kind) {
    case 'click':
      return [
        `    var target = ${jsonLiteral(action.target)};`,
        '    var el = __bmResolve(target);',
        '    if (!el) {',
        "      __bmPost({ok: false, error: 'no element matches target ' + JSON.stringify(target)});",
        '      return;',
        '    }',
        '    var label = __bmLabel(el) || __bmFieldLabel(el);',
        "    try { el.scrollIntoView({block: 'center'}); } catch (e) {}",
        '    el.click();',
        '    __bmPost({ok: true, elementLabel: label});',
      ];
    case 'type':
      return [
        `    var target = ${jsonLiteral(action.target)};`,
        '    var el = __bmResolve(target);',
        '    if (!el) {',
        "      __bmPost({ok: false, error: 'no element matches target ' + JSON.stringify(target)});",
        '      return;',
        '    }',
        "    var isPassword = el.tagName === 'INPUT' &&",
        "      String(el.type || '').toLowerCase() === 'password';",
        '    var fieldLabel = __bmFieldLabel(el);',
        '    el.focus();',
        "    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {",
        '      var proto = el.tagName === \'INPUT\'',
        '        ? window.HTMLInputElement.prototype',
        '        : window.HTMLTextAreaElement.prototype;',
        "      var setter = Object.getOwnPropertyDescriptor(proto, 'value');",
        `      if (setter && setter.set) setter.set.call(el, ${jsonLiteral(action.text)});`,
        `      else el.value = ${jsonLiteral(action.text)};`,
        "      el.dispatchEvent(new Event('input', {bubbles: true}));",
        "      el.dispatchEvent(new Event('change', {bubbles: true}));",
        '    } else if (el.isContentEditable) {',
        `      el.textContent = ${jsonLiteral(action.text)};`,
        "      el.dispatchEvent(new Event('input', {bubbles: true}));",
        '    } else {',
        "      __bmPost({ok: false, error: 'the matched element is not a text field'});",
        '      return;',
        '    }',
        '    __bmPost({ok: true, elementLabel: fieldLabel, passwordField: isPassword});',
      ];
    case 'extract':
      return [
        `    var selector = ${jsonLiteral(action.selector ?? null)};`,
        '    var snap = __bmSnapshot(selector);',
        '    if (!snap) {',
        "      __bmPost({ok: false, error: 'no element matches selector ' + JSON.stringify(selector)});",
        '      return;',
        '    }',
        '    __bmPost({ok: true, page: snap});',
      ];
  }
}

/**
 * Build the self-contained script for one browser action. The script
 * resolves the target, acts, and posts exactly one
 * `{type: 'browser-result', id, ok, ...}` payload back. Pure and
 * deterministic for a given (id, action) pair.
 */
export function buildBrowserScript(
  id: string,
  action: BrowserScriptAction,
): string {
  return [
    '(function () {',
    "  'use strict';",
    `  var __bmId = ${jsonLiteral(id)};`,
    '  function __bmPost(payload) {',
    `    payload.type = ${jsonLiteral(BROWSER_MESSAGE_TYPE)};`,
    '    payload.id = __bmId;',
    '    try {',
    '      window.ReactNativeWebView.postMessage(JSON.stringify(payload));',
    '    } catch (e) {}',
    '  }',
    HELPERS,
    '  try {',
    ...actionBody(action),
    '  } catch (e) {',
    '    __bmPost({ok: false, error: e && e.message ? String(e.message) : String(e)});',
    '  }',
    '})();',
    // injectJavaScript expects a trailing `true;`-style completion in
    // some WebView versions; a harmless no-op expression closes it out.
    'true;',
  ].join('\n');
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

/** Enforce the page-text cap on a settled result. */
export function truncateBrowserResult(
  result: BrowserRunResult,
  maxChars: number = MAX_PAGE_TEXT_CHARS,
): BrowserRunResult {
  if (!result.page) {
    return result;
  }
  const {text} = result.page;
  if (typeof text !== 'string' || text.length <= maxChars) {
    return result;
  }
  return {
    ...result,
    page: {...result.page, text: cutTo(text, maxChars), truncated: true},
  };
}

/**
 * Validate and normalize a raw `postMessage` payload from the browser
 * WebView. Returns `null` for anything that is not a well-formed result
 * for the expected run: non-string input, oversized payloads, malformed
 * JSON, wrong message type, or a mismatched run id.
 */
export function parseBrowserMessage(
  raw: unknown,
  expectedId: string,
  maxChars: number = MAX_PAGE_TEXT_CHARS,
): BrowserRunResult | null {
  if (typeof raw !== 'string' || raw.length === 0) {
    return null;
  }
  if (raw.length > MAX_BROWSER_MESSAGE_CHARS) {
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
  if (parsed.type !== BROWSER_MESSAGE_TYPE || parsed.id !== expectedId) {
    return null;
  }
  if (typeof parsed.ok !== 'boolean') {
    return null;
  }

  const result: BrowserRunResult = {ok: parsed.ok};
  if (typeof parsed.elementLabel === 'string' && parsed.elementLabel) {
    result.elementLabel = parsed.elementLabel.slice(0, 500);
  }
  if (parsed.passwordField === true) {
    result.passwordField = true;
  }
  if (parsed.page && typeof parsed.page === 'object') {
    result.page = {
      url: typeof parsed.page.url === 'string' ? parsed.page.url : '',
      title: typeof parsed.page.title === 'string' ? parsed.page.title : '',
      text: typeof parsed.page.text === 'string' ? parsed.page.text : '',
      truncated: parsed.page.truncated === true,
    };
  }
  if (!parsed.ok) {
    result.error =
      typeof parsed.error === 'string' && parsed.error
        ? parsed.error
        : 'browser action failed';
  }
  return truncateBrowserResult(result, maxChars);
}
