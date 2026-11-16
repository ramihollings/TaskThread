# Content-local mode

`PrivacyStore` owns the versioned preference. Until a successful hydration (or
explicit saved repair), `contentPolicy` refuses content egress. Existing users
with no preference retain their current online behavior after hydration.
Enabling **Stay on this device** closes the boundary synchronously; disabling it
only opens the boundary after its preference is safely saved. Failed writes keep
this session closed and display a retry message. The setting cannot recall
content already sent before it was enabled.

The guard runs at actual dispatch boundaries, including after asynchronous
credentials, file encoding and native availability checks:

- OpenAI-compatible chat completions and Responses streams; active XHR is aborted.
- Cloud dictation recording/upload; native fetch receives an abort signal.
- Web search/page reading, Composio and MCP requests, including pagination and
  follow-up calls. Active fetches receive cancellation; stale results are refused.
- Browser tools. The hidden WebView is stopped and unmounted, pending operations
  settle, and queued navigation/script injection is refused.
- System speech, because the OS voice API does not establish offline eligibility.
  Downloaded Kitten/Kokoro/Supertonic speech remains available. A native system
  speech queue is stopped even when its dispatch promise has already resolved.
- Remote chat images/link previews and opening message/source links.
- Built-in feedback/report submissions, including a future configured receiver.
- Routines and sideload phone actions that can transmit through another app.

The setting does not disable the device's internet connection. Explicit model and
voice downloads, catalog/model metadata, provider sign-in and billing can still
connect. User-requested exports/share sheets pass control to the chosen OS app.
HTML previews, local JavaScript sandboxing and local document ingestion already
use their own network-denying boundaries and continue to work locally.

`withContentRequest` wraps fetch-like operations and composes caller cancellation.
`registerContentRequest` binds long-lived native/XHR work. Every new content
transport must use one of these at its final dispatch, rather than trusting a UI
switch or an earlier check. `isContentNetworkAllowed` supports UI/routing choices;
it is not a replacement for the final boundary guard.

The test environment begins each ordinary test in the hydrated online state.
Privacy suites explicitly exercise startup, malformed preferences, failed disk
writes, rapid toggles, delayed auth/preparation, live stream cancellation and
blocked real transports. Physical-device network capture remains necessary for
release acceptance of platform/native behavior.
