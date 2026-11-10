# Provider Connect

Settings → **Connected accounts**: one place listing every model
provider Task Thread can use and its status. Two kinds of connection:

1. **Plan sign-in** (ChatGPT, Grok) — OAuth, tokens in the Keychain,
   inference through the Responses API on the user's own plan.
2. **API-key connect** (OpenAI, Anthropic, xAI, Google Gemini,
   OpenRouter, custom OpenAI-compatible) — guided, live-validated,
   stored as ordinary ServerStore servers.

Code map:

| File | What |
| --- | --- |
| `config.ts` | Feature flags (`chatgptPlanEnabled`, `grokPlanEnabled`, sideload-only `chatgptOssLoopbackEnabled`), public OAuth parameters, research notes |
| `oauth.ts` | ChatGPT flow via react-native-app-auth (lazy-required, see below); Grok device-code flow via `fetch` |
| `ossLoopback.ts` | Sideload-only OSS ChatGPT loopback flow (system browser + native loopback listener + direct token exchange) |
| `sha256.ts` | Pure-TypeScript SHA-256 / base64url / PKCE challenge for the loopback flow |
| `presets.ts` | API-key provider presets + live key validation |
| `connect.ts` | Key connect/disconnect on top of ServerStore |
| `../responsesEngine.ts` | Responses-API completion engine + chat⇄Responses mapping |
| `../../store/ProviderAuthStore.ts` | Plan connection state; secrets only in Keychain (`taskthread-provider-auth-<provider>`) |
| `../../store/ModelStore.ts` | Plan accounts as model sources; engine routing |

## Sign in with ChatGPT — the exact flow implemented

From OpenAI's SIWC docs (developers.openai.com/siwc, read 2026-10-21):

- OIDC/OAuth2 authorization-code flow with PKCE (S256), system browser.
- Authorize: `https://auth.openai.com/api/accounts/authorize`
- Token: `https://auth.openai.com/api/accounts/oauth/token` (no client
  secret — public client)
- Scopes: `openid profile email` (identity) +
  `offline_access resource.invoke chatgpt.tokens.use.direct` (plan use)
- `resource=https://api.openai.com/v1`
- Access token lifetime **1 hour**; refresh token **30 days**, rotating
  on every refresh (replace access + refresh together — the store does).
- Inference: `POST https://api.openai.com/v1/responses` with the access
  token as Bearer, `store:false`, `stream:true`; model catalog via
  `GET /v1/models` (response carries a `models[]` array with
  slug/display_name/visibility). A token whose granted scopes lack
  `chatgpt.tokens.use.direct` must NOT be used for inference — the
  connect flow checks this and errors plainly.

### What client registration OpenAI requires

Two paths exist, and they are not interchangeable:

- **Commercial apps** (Task Thread is one — paid Pro tier, Play-distributed):
  "Sign in with ChatGPT is currently available to selected commercial
  partners through a limited trial." You apply via OpenAI's partner
  interest form; OpenAI issues the client registration. **No real
  client_id exists for Task Thread until that approval lands.**
- **Open-source / locally-hosted apps**: a self-serve *dynamic*
  registration — first sign-in sends the literal
  `client_id=dynamic_agent_client` with `agent_name_hint` and a
  persisted per-host `ext_agent_host_id` (`urn:uuid:...`), and the
  callback returns a per-user issued `client_id` (`oaiapp_...`) that
  the app stores and reuses. This path mandates an **HTTP loopback
  redirect** (`http://127.0.0.1:<port>/auth/callback`). A mobile app
  cannot listen on loopback for the system browser, so this contract
  does not transfer to Android as documented; the docs themselves
  scope it to "open-source and locally hosted apps" and route paid
  apps to the interest form.

### Turning `chatgptPlanEnabled` on

1. The Task Thread owner submits OpenAI's Sign in with ChatGPT partner
   interest form for the Task Thread app and completes the trial approval.
2. OpenAI issues a client registration for Task Thread. Take from it:
   the **client_id** and the **registered redirect URI**.
3. In `config.ts`: set `CHATGPT_OAUTH.initialClientId` to the issued
   client_id (the dynamic-registration parameters
   `agent_name_hint`/`ext_agent_host_id` are only sent when no issued
   client_id is known, so a partner client skips that path cleanly),
   set `PROVIDER_AUTH_REDIRECT_URL` to the registered redirect, and
   set `chatgptPlanEnabled = true`.
4. If the registered redirect is not `taskthread://oauth/callback`,
   update the `appAuthRedirectScheme` manifest placeholder in
   `android/app/build.gradle` to match its scheme.
5. Ship it. No store/engine changes are needed — everything else is
   implemented and unit-tested with app-auth mocked.

## Sign in with ChatGPT — sideload-only OSS loopback test (EXPERIMENTAL)

Separate from the commercial flow above: `ossLoopback.ts` implements
OpenAI's open-source dynamic-registration flow with an HTTP loopback
redirect (`http://127.0.0.1:<port>/auth/callback`, served by the
native `LoopbackModule` — see `src/specs/NativeLoopback.ts` and
`LoopbackModule.kt`, bound to 127.0.0.1 only), pure-TypeScript
SHA-256/PKCE (`sha256.ts`, pinned to RFC 7636 Appendix B vectors),
and the system browser (never an in-app WebView). First sign-in
sends `client_id=dynamic_agent_client` + `agent_name_hint` +
`ext_agent_host_id`; the callback's issued `oaiapp_...` client_id
is persisted and reused for reauthorization and refresh (refresh
form: `refresh_token` grant, issued client_id, `resource` — no
redirect_uri/verifier/scope). The store marks such accounts
`viaOssLoopback` (in state and in the Keychain bundle) and refreshes
them through the OSS form; bundles saved before the marker existed
default to the commercial path.

- **Gating:** enabled only when `chatgptOssLoopbackEnabled` is true,
  which is `__PHONE_AGENT__` — sideload builds only, never the Play
  lane. `chatgptPlanEnabled` stays false. This test does **not**
  settle commercial eligibility.
- **Known gaps:** the ID token is decoded without JWKS signature
  verification (display label only; authorization is the granted
  scopes + OpenAI's per-call access-token validation); no token
  revocation on disconnect (tokens are cleared locally only);
  `id_token_hint`/`login_hint` are omitted on reauthorization.
- **Unverified:** whether the system browser returns to a 127.0.0.1
  listener on Android. That is what the on-device test exists to
  prove — see
  `~/workspace/goals/knowledge-app-fork-novamind/files/siwc-sideload-test-checklist.md`.
  Do not claim the flow works until the device test confirms it.

## Grok plan sign-in

Sources: Hermes Agent's guide
(hermes-agent.nousresearch.com/docs/guides/xai-grok-oauth), the
sub2api project's README (public xAI OAuth configuration table), and
getlimits.app's provider notes.

- Hermes documents a browser **OAuth 2.0 device-code** flow: request a
  device code from auth.x.ai, the user approves at accounts.x.ai in
  any browser, the client polls the token endpoint, tokens refresh in
  the background. No API key, no redirect listener — ideal for mobile,
  and that is what `oauth.ts` implements.
- Public parameters used by compatible open-source clients:
  authorize `https://auth.x.ai/oauth2/authorize`, token
  `https://auth.x.ai/oauth2/token`, scopes
  `openid profile email offline_access grok-cli:access api:access`,
  inference at `https://api.x.ai/v1` (Responses), default model
  `grok-4.6`, subscriptions: SuperGrok or X Premium+.
- **The client_id value is not published in any of these sources**
  (Hermes omits it; sub2api describes it only as "Public xAI OAuth
  client ID"; Hindsight calls it "xAI's published Grok CLI client"
  without printing it). We do not ship guessed identifiers, so
  `GROK_OAUTH.clientId` is empty and `grokPlanEnabled` is false.
  To enable: fill in the client_id from xAI's Grok CLI client
  registration and set the flag true. The Settings card says plainly
  that Grok plan sign-in isn't available yet and points at the
  API-key card, which works today.
- Caveat (Hermes, issue #26847): xAI's backend has rejected some
  SuperGrok subscribers on the OAuth surface with HTTP 403
  (tier/entitlement allowlist) even with an active subscription. The
  API-key path is not subject to that gating.

## Token storage

- Secrets (access/refresh/ID tokens) live **only** in
  react-native-keychain, one JSON bundle per provider under service
  `taskthread-provider-auth-<provider>`, so rotation replaces the bundle
  atomically.
- AsyncStorage (via makePersistable, like other stores) holds only
  non-secret state: status, account label (email from the ID token),
  access-token expiry, ChatGPT's issued client_id and host id.
- The ID-token email is read by decoding the JWT payload **without**
  signature verification — display only. Nothing authorizes on it:
  inference authorization is the granted-scope check at connect time
  plus the provider's own validation of the access token per call.
- Refresh: on expiry (60 s skew) or on a 401 via the engine's forced
  refresh. Refresh failure → status `error` with a plain message,
  stored tokens cleared (a dead refresh token would otherwise loop).

## Engine routing + fallback

- A connected plan account appears in the model picker as a source —
  "ChatGPT (your plan)" / "Grok (your plan)" — next to local and BYOK
  servers. Its models are the defaults plus the user's selections;
  `ModelStore.fetchPlanModels` pulls the account's live catalog
  (`GET /v1/models`, list-visible entries) into the selection.
- Selecting a plan model builds a `ResponsesCompletionEngine`
  (`src/api/responsesEngine.ts`) whose token provider reads from
  ProviderAuthStore. Chat messages/tools are mapped to Responses
  input/tools (system text → `instructions`; assistant tool_calls →
  `function_call` items; tool results → `function_call_output`;
  streamed `response.function_call_arguments.delta` /
  `response.output_item.done` → the same `tool_calls` shape the
  chat-completions engine returns).
- **Documented limitation:** reasoning items are not round-tripped —
  `reasoning_content` is never populated by this engine and prior
  reasoning is not re-sent (`store:false` makes Responses reasoning
  provider-managed). Text and tool calling have full parity.
- On HTTP 401 the engine attempts exactly one forced refresh and one
  retry. If that fails it rejects with a plain "reconnect in
  Settings → Connected accounts" error, which the chat layer surfaces
  as a normal completion error — the chat never crashes and no other
  model source is affected. There is no silent cross-provider
  fallback: silently billing a different provider would be worse than
  an honest error.

## API-key connect (the part that works today)

- Each card: plain description, **Get a key** (opens the provider's
  key page: platform.openai.com/api-keys,
  console.anthropic.com/settings/keys, console.x.ai,
  aistudio.google.com/apikey, openrouter.ai/keys), a paste field, and
  **Connect**.
- Connect validates the key live (GET the provider's model list;
  Anthropic uses its native `x-api-key` + `anthropic-version`
  headers). On failure the provider's own error message is shown and
  **nothing is created**. On success it creates/updates the
  ServerStore entry (base URLs: OpenAI `https://api.openai.com`,
  Anthropic `https://api.anthropic.com` — its OpenAI-compatible
  endpoint root, xAI `https://api.x.ai`, Gemini
  `https://generativelanguage.googleapis.com/v1beta/openai` — its
  OpenAI-compatible root, OpenRouter `https://openrouter.ai/api`),
  stores the key via `ServerStore.setApiKey` (Keychain), runs the
  existing model-discovery path, and shows "Connected — N models
  available". Disconnect removes the server entry and its key.
- `src/api/openai.ts` gained `versionedEndpointUrl`: a base URL that
  already ends in a version segment or `/openai` root gets only the
  endpoint name appended, so Gemini's compatible root isn't
  double-versioned. Plain bases behave exactly as before.

## Anthropic / Google prohibition

Anthropic and Google both prohibit using their **subscription**
sign-in (Claude / Gemini consumer plans) inside third-party products —
Anthropic enforced this with account bans in April 2026. Task Thread
therefore offers those two providers **by API key only**, and their
Settings cards say so: "Use an API key — subscription sign-in isn't
allowed in other apps." Do not add subscription OAuth for them.

## Implementation notes

- react-native-app-auth is **lazy-required** in `oauth.ts`: the
  package ships ESM that Jest's transformIgnorePatterns doesn't
  cover, so a module-scope import would break every store test that
  reaches it transitively. Metro bundles it normally. Tests mock it
  with `jest.mock('react-native-app-auth')`, which intercepts the
  require identically.
- Android: `android/app/build.gradle` sets
  `manifestPlaceholders appAuthRedirectScheme = "taskthread"`; AppAuth's
  library manifest consumes it for the redirect receiver. The
  configured redirect is `taskthread://oauth/callback`.
- ProviderAuthStore is re-exported from `src/store/index.ts` with an
  explicit named export: `export *` dropped the binding when
  ModelStore pulled the module in mid-cycle.
