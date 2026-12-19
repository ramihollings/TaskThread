# Composio integration (BYOK)

Task Thread can use the user's accounts in other apps (Gmail, Google
Calendar, GitHub, Slack, Notion, …) through **Composio**, with the
user's own Composio project API key. There is no Task Thread server and no
shared key: the key is pasted by the user in Settings and stored only
in the device Keychain.

[Connections](../../../docs/connections.md) uses this client for explicit reads. The store loads a private account list when the person saves a key or taps Refresh. Returning users must enable chat tools separately before the app starts a Tool Router session or registers dynamic tools. Android uses the isolated native HTTPS reader with redirects disabled.

## Pieces

| File | Role |
| --- | --- |
| `client.ts` | `ComposioClient` — thin wrapper over `https://backend.composio.dev/api/v3.1` (`x-api-key` header): key validation, Tool Router session create, connected-account list/delete, per-toolkit tool list, tool execution, hosted-auth link (auth-config lookup → `POST /connected_accounts/link`). Injectable fetch; response parsing tolerates Composio's wrapper/field variations. |
| `catalogSnapshot.ts` | The last synced catalog (connected toolkits + exposed tools) shared between the sync (writer) and the talent engines (readers) without an import cycle. |
| `syncTalents.ts` | Reconciles the talent registry with the user's connections: registers one `ComposioToolEngine` per remote tool of a connected toolkit, capped at **25 tools** (`MAX_COMPOSIO_TOOLS`); unregisters everything when the key is removed. |
| `src/store/ComposioStore.ts` | MobX store: Keychain custody of the API key (service `taskthread-composio-api-key`), a stable per-install `userId` (uuid, persisted non-secret state only), Tool Router session caching, connection refresh, connect/disconnect. Triggers `syncTalents` via lazy require after key save/clear and every refresh. |
| `src/services/talents/ComposioEngines.ts` | `ComposioCatalogEngine` (talent name `composio`) + `ComposioToolEngine` (name `composio_<tool_slug>`, `hiddenFromEditor`). |
| `src/screens/SettingsScreen/ComposioSection.tsx` | The Settings UI: plain-language explainer + disclosure, key paste/save/remove, connected-apps list, popular-toolkit connect buttons (opens Composio's hosted auth in the browser). |

## How the chat agent sees the tools

Pals declare talents by name. Declaring the single talent **`composio`**
(a normal, editor-visible talent backed by `ComposioCatalogEngine`)
also pulls in every dynamically registered `composio_*` engine:
`deriveToolSchemas` and `collectSystemPromptFragments` in
`src/services/talents/index.ts` treat `composio` as a wildcard prefix.

Dispatch needs one matching expansion: AgentRunner gates every tool
call against the run's `allowedTalentNames`, which the call sites build
from the declared names verbatim — a model offered a `composio_*` tool
would otherwise have every call refused as "not enabled". Both run
entry points (`useChatSession` for chat, `patternRunner` for patterns)
therefore pass the declared names through
`expandTalentNamesForDispatch` (talents/index.ts), which adds the
registered `composio_*` names when `composio` is declared. Advertised
set (schemas) and dispatchable set (gate) stay identical.

The catalog engine's own tool lists connected apps and currently
callable tools, and its system-prompt fragment names the exposed tools
when any exist. Tool results are truncated to 8,000 chars before they
reach the model.

**Why the cap:** tool schemas eat context. 25 covers the popular
toolkits' core tools for a typical install; connections beyond the cap
still show in Settings and in the catalog tool's connected-apps list,
they just don't all get schemas.

## Data flow (matches the Play privacy policy)

When the model calls a `composio_*` tool, the arguments go from the
device to Composio's API, which executes them against the user's
connected account at the third-party service; the result returns the
same way. Task Thread stores nothing about tool calls server-side (there
is no Task Thread server); the API key never leaves the device except as
the `x-api-key` header to Composio itself.

## Errors

- Bad key → validation fails in Settings with Composio's own message;
  nothing is saved.
- Toolkit with no auth config in the user's project → the client
  throws a plain-language error telling the user to add the app under
  Auth Configs in their Composio dashboard first.
- Tool execution failure → the API's error becomes the tool result's
  error text; the chat continues.
