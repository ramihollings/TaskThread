# On-device code sandbox

Executes model- or user-supplied code on-device for the chat agent's
`run_javascript` talent. Pure computation only: no network, no filesystem,
no DOM storage, no native/device APIs.

## Design

```
RunJavascriptEngine (src/services/talents)
        │  SandboxRunner.run({language, code, timeoutMs?, maxOutputChars?})
        ▼
WebViewSandboxRunner ── builds harness HTML via protocol.ts (pure)
        │  host.start({id, html, onMessage, onError})
        ▼
SandboxHost (mounted once near the chat UI root)
        │  renders ONE hidden 1x1 WebView for the active run only
        ▼
Harness page (self-contained HTML, about:blank opaque origin)
        │  window.ReactNativeWebView.postMessage(JSON result)
        ▼
parseSandboxMessage (validate type + id + size, normalize, truncate)
        ▼
SandboxResult {ok, value, logs, error?, truncated}
```

Files:

| File | Role |
| --- | --- |
| `types.ts` | `SandboxRunner` interface, run request/result types, limits. Language-agnostic: a run names a `language`. |
| `protocol.ts` | Pure, unit-tested pieces: `buildSandboxHtml`, `buildPythonSandboxHtml` (stub), `parseSandboxMessage`, `truncateSandboxResult`, `withTimeout`, `SANDBOX_CSP`. |
| `WebViewSandboxRunner.ts` | RN-side controller: run ids, queueing (one run at a time), host registration, timeout, cleanup. Owns the default singleton (`getDefaultSandboxRunner`). |
| `SandboxHost.tsx` | The hidden WebView component. Registers itself with the default runner on mount, unmounts the WebView the moment a run settles. |
| `index.ts` | Public exports. |

**Integration step (outside this module):** mount `<SandboxHost />` once
near the chat UI root. Until then, runs resolve with a
"sandbox host is not mounted" error result instead of hanging.

## Protocol

One message per run, WebView → RN, via
`window.ReactNativeWebView.postMessage(JSON.stringify(payload))`:

```json
{
  "type": "sandbox-result",
  "id": "<run id assigned by the runner>",
  "ok": true,
  "value": "<serialized completion/return value>",
  "logs": [{"level": "log|info|warn|error", "text": "..."}],
  "error": "<only when ok is false>",
  "truncated": false
}
```

- The harness wraps user code in an async function, so top-level `return`
  captures the result and top-level `await` works; the settled value (or
  thrown/rejected error) is posted exactly once (double-settle is guarded
  in-page, and late messages are ignored RN-side because the run is gone).
- `console.log/info/warn/error` (and `debug`, mapped to `log`) are captured
  in-page: at most 200 entries, each capped at 1000 chars; the serialized
  value is capped at 4000 chars in-page. Before posting, the harness drops
  trailing log entries until the payload is under 24 KB.
- RN-side validation (`parseSandboxMessage`) rejects: non-string input,
  payloads over `MAX_MESSAGE_CHARS` (32,768), malformed JSON, wrong
  `type`, mismatched `id`, and non-boolean `ok`. Log levels are coerced to
  the known set. Anything rejected is ignored — the run stays open until
  its own result arrives or it times out.

## Limits

| Limit | Value | Enforced by |
| --- | --- | --- |
| Execution timeout | 10 s (`DEFAULT_TIMEOUT_MS`) | `withTimeout` in the runner; on timeout the WebView is unmounted, which kills runaway code (e.g. `while (true)`) |
| Output cap | 8,000 chars combined logs + value (`DEFAULT_MAX_OUTPUT_CHARS`) | `truncateSandboxResult` (also applied inside `parseSandboxMessage`); `truncated: true` notes the cut |
| Raw message cap | 32,768 chars | `parseSandboxMessage` |
| Model-supplied code cap | 20,000 chars | `RunJavascriptEngine` |
| Concurrency | 1 run at a time; further runs queue | `WebViewSandboxRunner` |

## Security model

The claim "no network" is enforced by three independent layers; the first
two also cover code that tries to escape the harness's API removal:

1. **CSP (page layer).** The harness page carries
   `default-src 'none'; script-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'`.
   `default-src 'none'` denies every resource type (fetch, XHR, WebSocket,
   images, forms, navigations) by default; `script-src 'unsafe-inline'`
   exists only so the on-device-generated harness + inlined user code can
   run. There is deliberately **no `'unsafe-eval'`** — user code is inlined
   as source, not `eval`'d, so `eval`/`new Function` string compilation is
   blocked by CSP as well.
2. **WebView configuration (native layer).** `SandboxHost` loads the page
   with `source={{html, baseUrl: 'about:blank'}}` (opaque origin — even a
   CSP bypass has no origin to send data from and no base URL to resolve
   against), `originWhitelist: ['about:blank']`, and
   `onShouldStartLoadWithRequest` pinned to `about:blank`.
   `domStorageEnabled={false}` (no local/session storage),
   `allowFileAccess={false}` and `allowUniversalAccessFromFileURLs={false}`
   (no filesystem access, no file-URL bridging). No `injectedJavaScript`,
   no custom native bridges: the only native surface is `onMessage`, and
   every payload goes through `parseSandboxMessage` validation.
3. **Harness (JS layer, defense in depth).** Before user code runs, the
   harness sets `window.fetch`, `window.XMLHttpRequest`, and
   `window.WebSocket` to `undefined` and gives user code a capturing
   `console` instead of the page console. This layer is explicitly *not*
   load-bearing — layers 1–2 are.

Residual risks: code can burn CPU/battery for at most the 10 s timeout
(the WebView is unmounted at timeout), and can allocate memory inside its
own WebView process. It cannot persist anything (no storage, and the
WebView is destroyed after each run), cannot reach the network, the
filesystem, or any React Native API.

## Play policy basis

Google Play's **Device and Network Abuse** policy and the deceptive
behavior rules prohibit downloading executable code (DEX, JAR, SO, etc.)
that changes app behavior outside the Play update mechanism — but code
executed inside an interpreter/VM is treated differently: per Play's
policy guidance, interpreted code (e.g. JavaScript running in a WebView)
that does **not** download executable native code and does not alter the
app's behavior beyond policy is permissible; this is the same basis on
which `render_html` already ships in this app.

This feature stays inside that line:

- All code is generated **on-device** — written by the user or produced by
  the user's chosen (on-device or user-configured) model. Nothing
  executable is downloaded: the app ships only the fixed harness, and the
  sandbox page itself forbids network access, so executed code cannot
  fetch more code.
- The sandbox exposes no sensitive APIs: no network, filesystem, storage,
  device identifiers, or native bridges — only pure computation whose
  text result returns to the chat.
- Behavior is bounded and disclosed: 10 s timeout, output caps, one run at
  a time, and the feature is presented to the user as a code-execution
  tool in the chat UI.

## Python evaluation (2026-10-21) — decision: JS-only

Pyodide was installed from npm into a scratch directory (not the app) and
measured. Package: `pyodide@314.0.7` (Python 3.14 line), 14 MB installed.

Minimal runtime needed to run `print`/basic code (core WASM + JS glue +
loader + the standard-library zip Pyodide loads at startup):

| File | Raw bytes | gzip -9 bytes |
| --- | --- | --- |
| `pyodide.asm.wasm` | 9,598,218 | 3,542,413 |
| `python_stdlib.zip` | 2,545,637 (already a zip; 614 entries, 9,596,411 uncompressed) | 2,501,808 |
| `pyodide.asm.mjs` | 1,250,344 | 260,720 |
| `pyodide.mjs` | 17,931 | 7,190 |
| **Total** | **13,412,130 (13.41 MB)** | **≈6,312,131 (≈6.31 MB)** |

Estimated APK impact: ≈13.4 MB if assets are stored uncompressed, ≈6.3 MB
after APK deflate — against the current 266 MB APK either figure is small,
and size alone is within the ~15 MB budget.

Cold load measured in Node on the build VM (`loadPyodide()`, before any
user code): **11,728 ms and 14,311 ms** across two runs (`print` + `40+2`
then executed in 3–32 ms). VM CPU inflates absolute numbers, but a
multi-second cold start for WASM-compiling a 9.6 MB module inside a
WebView is expected regardless — already at/over the sandbox's 10 s budget
before user code runs.

**Why it still does not ship:** loading fails the "simple local-asset
load" requirement. Pyodide's loader fetches its WASM, stdlib zip, and lock
file from a URL `indexURL` base. The sandbox WebView has an opaque
`about:blank` origin and no server: there is nothing to fetch from.
Making it work requires one of —

- a new **native** asset bridge (`WebViewAssetLoader` /
  `shouldInterceptRequest`) serving bundled assets to the WebView —
  native work outside this module, and the app has no such bridge today; or
- inlining ~13 MB (≈18 MB base64) into the harness HTML string — huge JS
  parse/memory cost per run and Pyodide does not support byte-inlined
  loading without patching; or
- fetching the runtime from a CDN at runtime — **rejected outright**:
  violates the on-device thesis and would download executable code at
  runtime (see Play policy basis above).

**Decision: ship JS-only.** Python stays ready to add: the runner and
protocol are language-agnostic (`SandboxRunRequest.language`),
`buildPythonSandboxHtml` exists as a stub harness that settles Python runs
with an explanatory error, and `RunPythonEngine`
(`src/services/talents/RunPythonEngine.ts`) is implemented but
**unregistered**, with a TODO pointing here. Enabling it later = bundle a
runtime behind a local-asset loader, implement the Python harness body,
register the engine.
