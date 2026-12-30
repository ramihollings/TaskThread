# Composio connections

[Connections](../../../docs/connections.md) offers two paths to GitHub stars, Drive metadata and Notion titles. The APK ships without a shared account. The invitation path uses a separately [configured service](../../../tools/thread-connect/README.md). The personal path stores the supplied project key in device secure storage. Only the personal path can opt in to chat tools.

Both paths use browser authorization and check the private account list before importing. Composio can omit the deprecated owner field. For that case the personal client requires the account to match a local link fingerprint, and the invitation service checks its own per-person link record. Neither uses the browser return as evidence of authorization. The personal client retains the latest 100 fingerprints, without storing the redirect URLs.

## Pieces

| File | Role |
| --- | --- |
| `connectLink.ts` | Invitation, account list, browser link, fixed reads and disconnect over an isolated HTTPS connection. |
| `client.ts` | `ComposioClient` — thin wrapper over `https://backend.composio.dev/api/v3.1` (`x-api-key` header): key validation, Tool Router session create, connected-account list/delete, per-toolkit tool list, tool execution, hosted-auth link (custom configuration or managed single-app session). Injectable fetch; response parsing tolerates Composio's wrapper/field variations. |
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

## Personal chat tools

On explicit opt-in, the phone sends the tool arguments and project authorization directly to Composio. The connected app can perform the requested operation. The invitation service cannot be selected as a chat tool.

## Errors

- Bad key → validation fails in Settings with Composio's own message;
  nothing is saved.
- When no custom configuration exists, check the managed session permission and available providers.
- Tool execution failure → the API's error becomes the tool result's
  error text; the chat continues.
