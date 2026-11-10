# On-device browser tools

Powers the `browser_navigate` / `browser_click` / `browser_type` /
`browser_extract` chat talents (engines in
`src/services/talents/BrowserEngines.ts`). The tool schemas port QikBot
v1.0.0's browser tools (the user's own IP); the behavior is implemented
natively here.

## Shape

Deliberately mirrors `src/services/sandbox/` (the code sandbox):

- `types.ts` — `BrowserRunner` interface + result shapes + limits.
  Engines depend only on the interface, so tests substitute a fake.
- `protocol.ts` — pure, unit-tested: `buildBrowserScript` generates the
  injected JavaScript for an action (target resolution → act →
  postMessage), `parseBrowserMessage` validates inbound payloads
  (type + run id + size cap) and caps page text at 8000 chars.
- `WebViewBrowserRunner.ts` — session lifecycle: serialized actions,
  id correlation, timeouts (30s navigate / 15s action), active-page
  tracking. Concurrent calls queue.
- `BrowserHost.tsx` — the persistent hidden WebView. Mount once near
  the chat UI root (App.tsx, next to `<SandboxHost />`).

## How it differs from the sandbox

The sandbox runs one self-contained, network-less page per run and
unmounts it on settle. The browser is the opposite by design: it loads
real pages and keeps the session (cookies, DOM storage, current page)
alive between tool calls, because click/type/extract are defined
against "the active page".

## Safety envelope

- Navigation (initial load, redirects, in-page) is pinned to http(s)
  with no embedded credentials — enforced in `BrowserHost`'s
  `onShouldStartLoadWithRequest` and re-checked by the navigate engine.
- `browser_navigate` may only open URLs from this conversation's
  web_search results or the user's own messages — the same
  `readUrlAllowlist` guard as `read_url` (anti-exfiltration).
- Extracted page text is returned to the model wrapped by
  `wrapUntrusted`, like other web content.
- Typing into a password field never echoes the typed text into tool
  results (the in-page script flags `passwordField`; labels omit it).
- All four tools are Pro-gated in `BrowserEngines.ts` (single
  `checkPro` on the shared base class; the `isPro` dep is wired in
  `src/services/talents/index.ts`).

## Confirmations

The prod agent loop executes tools directly — there is no pre-execution
approval UI in prod (the interactive ask tools are sideload-only). The
plain-language confirmation contract therefore lives in the browser
talents' system-prompt fragment: before `browser_click` or
`browser_type`, the model must tell the user in plain language exactly
what it is about to do (via `browserActionLabel`) and only call the
tool after they agree. Every click/type result also leads with that
plain-language label, so the transcript shows what happened in words,
not raw tool JSON.
