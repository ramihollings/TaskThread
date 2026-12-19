# MCP client add-on (remote servers, Streamable HTTP)

[Connections](../../../docs/connections.md) also uses this protocol client for resource reads on Android. That path has its own isolated network transport, transient credentials and no chat tools or purchase check. The chat add-on is described below.

Task Thread talks to **remote** MCP servers over Streamable HTTP — no server
to host, no new backend. The user adds server URLs in Settings → MCP
servers; the client lists each server's tools and exposes them in chat
as dynamic tools (`mcp_*`), alongside the existing `composio_*` tools.

## Why the client is hand-rolled (official SDK verified, rejected)

`@modelcontextprotocol/sdk@1.32.2` was installed and verified against
its shipped code on 2026-11-08, then removed — it cannot run in the
React Native (Hermes) runtime:

1. `StreamableHTTPClientTransport._handleSseStream`
   (`dist/cjs/client/streamableHttp.js`) pipes `response.body` through
   `TextDecoderStream` + `EventSourceParserStream` and calls
   `.getReader()`. React Native's `fetch` is XHR-based:
   `response.body` is always `null`, so an SSE-mode server's reply
   never delivers — the transport silently returns on a null stream
   and the request hangs. (`TextDecoderStream` / `TransformStream`
   are not Hermes globals either.)
2. The SDK's OAuth path (`client/auth.js`) requires `pkce-challenge`,
   which dynamically imports `node:crypto` — a Node-only module.
3. The client entry point pulls `../server/zod-compat.js`, and the
   package drags server-side dependencies (express, hono, cors).

So `client.ts` speaks the same wire protocol — JSON-RPC 2.0 over
Streamable HTTP (MCP `2025-06-18`: `initialize` +
`notifications/initialized`, `tools/list` with cursor pagination,
`tools/call`) — with plain `fetch` + `response.text()` plus a small
manual SSE parser. It accepts both answer shapes: a single
`application/json` body and an SSE stream of `data:` JSON-RPC
messages. No streaming body, no `TransformStream`, no Node modules.

If a future React Native ships a streaming `fetch` body, re-evaluating
the official SDK is reasonable — the hand-rolled client is small
enough to swap behind the same `McpClient` interface.

## Files

| File | Role |
|---|---|
| `types.ts` | Server config / tool / secret shapes |
| `client.ts` | Hand-rolled Streamable HTTP JSON-RPC client (fetch-injected) |
| `auth.ts` | Credential headers + MCP Auth discovery (RFC 9728 / 8414), pure |
| `oauth.ts` | OAuth execution: dynamic registration (RFC 7591) + authorize/refresh via `react-native-app-auth` (lazy-required, like provider sign-in) |
| `curatedServers.ts` | Official servers, URLs verified against vendor docs 2026-11-08 |
| `syncTalents.ts` | Registers one `mcp_*` engine per tool of a connected server, capped at **25** (`MAX_MCP_TOOLS`) — its own cap, separate from Composio's 25 |
| `catalogSnapshot.ts` | Last synced catalog for the `mcp` catalog engine |
| `README.md` | This file |
| `../../store/McpStore.ts` | Server list, Keychain secrets, connect, OAuth sign-in |
| `../../services/talents/McpEngines.ts` | `mcp` catalog engine + per-tool `mcp_*` engines |
| `../../screens/SettingsScreen/McpSection.tsx` | Locked add-on card → server management UI |

## Security

- **Tool outputs are UNTRUSTED**, exactly like extracted web text:
  `McpToolEngine` wraps every result with `wrapUntrusted` (nonce-
  delimited markers) before it reaches the model, and the tool
  description tells the model the data comes from an external server.
- **Never auto-connect.** Adding a server stores the config and makes
  no network call. Only an explicit Connect tap — or the startup
  re-connect of a server the user previously connected — opens a
  connection. A server the user never added is never contacted.
- **HTTPS only.** Plain `http:` URLs are rejected at add time.
- **Secrets stay in the Keychain** (one entry per server); only
  non-secret config persists in AsyncStorage.
- **Community servers** get a plain-language warning in Settings:
  untested, use only with accounts/data the user can afford to expose.
- **Chat only.** The sideload phone agent has its own fixed action
  vocabulary (`PhoneAgentActionType`) and never reads the talent
  registry, so `mcp_*` tools cannot reach it.

## Tool cap

`MAX_MCP_TOOLS = 25`, separate from Composio's `MAX_COMPOSIO_TOOLS`
(also 25, unchanged). Servers in connection order win. Flippable in
one place (`syncTalents.ts`).

## Monetization

One-time, non-consumable Play product `taskthread_mcp_addon`, default
$9.99 (`MCP_ADDON_DEFAULT_PRICE_USD` in `services/billing/products.ts`).
Available to ALL users — **not Pro-gated**: a free user who buys it
gets access; Pro status is never checked. Entitlement is read from
Play via `getAvailablePurchases()` and written to
`McpStore.hasMcpAddon` by BillingStore only.

**User-side launch step (not done in code):** the product must be
created in Play Console (Monetize → Products → In-app products,
product id exactly `taskthread_mcp_addon`, managed product, one-time
purchase, $9.99 default) before the buy button can sell anything.
Until then `getMcpAddonProduct()` returns null and Settings shows the
add-on as "not published yet". The purchase flow cannot be verified
end-to-end until that product exists — and no Console account is
registered yet.

## Curated servers (verified 2026-11-08, vendor docs)

| Server | URL | Auth |
|---|---|---|
| GitHub | `https://api.githubcopilot.com/mcp/` | OAuth or PAT (Bearer) |
| Notion | `https://mcp.notion.com/mcp` | OAuth |
| Cloudflare API | `https://mcp.cloudflare.com/mcp` | OAuth or API token (Bearer) |
| Cloudflare Docs | `https://docs.mcp.cloudflare.com/mcp` | None |

Do not add a URL from memory — check the vendor's docs first.
GitHub's remote server does not support dynamic client registration,
so its OAuth path needs a pre-registered client (not in v1); the
Settings error for that case points the user at a PAT with Bearer
auth instead.

## Unverified here

- Live connections to real MCP servers (no network verification in
  this environment beyond the protocol code + mocked tests).
- The on-device Play purchase flow (needs the Console product).
- The system-browser return for MCP OAuth (`taskthread://oauth/callback`
  — the same callback provider sign-in already uses).
