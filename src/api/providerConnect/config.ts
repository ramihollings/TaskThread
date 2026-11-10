/**
 * Provider Connect — feature flags and public OAuth client parameters.
 *
 * PROVIDER_CONNECT_NOTES (research summary, 2026-10-21 — see README.md in
 * this folder for the full write-up with sources):
 *
 * ChatGPT ("Sign in with ChatGPT", developers.openai.com/siwc):
 * - The flow is OIDC/OAuth2 + PKCE (S256) against auth.openai.com, scopes
 *   `openid profile email` for identity plus `offline_access
 *   resource.invoke chatgpt.tokens.use.direct` for plan usage, with
 *   `resource=https://api.openai.com/v1`. Access tokens live 1 hour;
 *   refresh tokens live 30 days and rotate on every refresh.
 * - There are TWO registration paths. (a) Commercial apps: "Sign in with
 *   ChatGPT is currently available to selected commercial partners
 *   through a limited trial" — you complete OpenAI's partner interest
 *   form and OpenAI issues your client registration. (b) Open-source /
 *   locally-hosted apps: a self-serve dynamic registration that starts
 *   with the literal `client_id=dynamic_agent_client`, sends
 *   `agent_name_hint` + a persisted per-host `ext_agent_host_id`, and
 *   receives a per-user issued `client_id` (`oaiapp_...`) in the
 *   callback. That path mandates an HTTP *loopback* redirect
 *   (`http://127.0.0.1:<port>/auth/callback`) — a desktop/localhost
 *   contract a mobile app cannot honour, and its docs state: "These
 *   docs explain ChatGPT plan usage for open-source and locally hosted
 *   apps. If you're interested in offering it in a paid or remotely
 *   hosted app, complete the interest form."
 * - Task Thread is a paid app (Pro subscription) distributed via Google
 *   Play, so path (a) applies: NO real client_id exists until OpenAI
 *   approves the partner application. Therefore `chatgptPlanEnabled`
 *   is false. All flow code is implemented and unit-tested; flipping
 *   the flag is a config-only change once OpenAI issues a client (see
 *   README.md "Turning ChatGPT plan sign-in on").
 *
 * Grok (xAI OAuth, SuperGrok / X Premium+):
 * - Hermes Agent (hermes-agent.nousresearch.com/docs/guides/
 *   xai-grok-oauth) documents a browser OAuth 2.0 *device-code* flow
 *   against accounts.x.ai / auth.x.ai, Responses API transport at
 *   https://api.x.ai/v1, default model grok-4.6, tokens refreshed in
 *   the background. The public xAI OAuth parameters used by compatible
 *   open-source clients (sub2api README, getlimits.app) are:
 *   authorize https://auth.x.ai/oauth2/authorize, token
 *   https://auth.x.ai/oauth2/token, scopes `openid profile email
 *   offline_access grok-cli:access api:access`.
 * - BUT: no public source we could access publishes the actual
 *   client_id *value* (Hermes docs omit it; sub2api's README describes
 *   it only as "Public xAI OAuth client ID"; Hindsight's docs call it
 *   "xAI's published Grok CLI client" without printing it). We do not
 *   invent identifiers, so `GROK_OAUTH_CLIENT_ID` ships empty and
 *   `grokPlanEnabled` is false until the value is filled in from xAI's
 *   Grok CLI client registration. The device-code flow is fully
 *   implemented behind the same store interface and unit-tested.
 * - Caveat from Hermes: xAI's backend has been seen to reject some
 *   SuperGrok subscribers on the OAuth surface with HTTP 403
 *   (tier/entitlement allowlist). The API-key path is unaffected.
 *
 * Anthropic / Google: subscription OAuth in third-party apps is
 * prohibited by both providers (Anthropic enforced this in Apr 2026;
 * Google likewise). Those providers are API-key only in Task Thread — see
 * presets.ts. Do not add subscription sign-in for them.
 *
 * SIDELOAD-ONLY OSS LOOPBACK TEST (2026-10-31, `chatgptOssLoopbackEnabled`
 * below): an EXPERIMENTAL test of the open-source dynamic-registration
 * flow above, implemented with a 127.0.0.1 loopback listener
 * (ossLoopback.ts + a native LoopbackModule). It runs ONLY in
 * sideload builds (`__PHONE_AGENT__`), NEVER in the Play lane, and
 * does NOT settle commercial eligibility — Task Thread is a paid app, so
 * the commercial partner path above still governs any Play release.
 * Whether the loopback return works from the system browser on
 * Android is unverified until a device test confirms it. The ID
 * token is decoded without JWKS signature verification (display
 * label only); see ossLoopback.ts for the documented gap.
 */

export type PlanProviderId = 'chatgpt' | 'grok';

export type ProviderConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error'
  | 'unavailable';

/** Redirect the OAuth browser flow returns to (app-auth, Android). */
export const PROVIDER_AUTH_REDIRECT_URL = 'taskthread://oauth/callback';

/**
 * True only when a real, usable ChatGPT plan client registration exists.
 * See PROVIDER_CONNECT_NOTES above: Task Thread needs OpenAI partner-trial
 * approval first, so this stays false until OpenAI issues a client_id
 * and it is filled into CHATGPT_OAUTH below.
 */
export const chatgptPlanEnabled = false;

/**
 * EXPERIMENTAL sideload-only test of the OSS loopback flow
 * (ossLoopback.ts). True only when `__PHONE_AGENT__` is true, i.e.
 * sideload builds (PHONE_AGENT_BUILD=true); the babel
 * transform-define inlines it false in every prod Play build, so
 * the OSS sign-in path is dead code there. Does NOT settle
 * commercial eligibility and must never be enabled in the Play
 * lane. Used ONLY by the OSS loopback path and its Settings UI.
 */
export const chatgptOssLoopbackEnabled = __PHONE_AGENT__;

/**
 * True only when GROK_OAUTH_CLIENT_ID below carries the real public
 * xAI client_id value. It is unpublished in the sources we could
 * verify, so this stays false rather than shipping a guessed value.
 */
export const grokPlanEnabled = false;

export const CHATGPT_OAUTH = {
  /** Authorization endpoint (SIWC registration-and-sign-in doc). */
  authorizationEndpoint: 'https://auth.openai.com/api/accounts/authorize',
  /** Token endpoint (SIWC registration-and-sign-in doc). */
  tokenEndpoint: 'https://auth.openai.com/api/accounts/oauth/token',
  /**
   * First-time dynamic-registration entrypoint for the open-source
   * flow. NOT a real client_id: the callback returns the issued
   * `oaiapp_...` client_id, which the store persists per account.
   * Under the commercial partner trial this value is replaced by the
   * client_id OpenAI issues for Task Thread.
   */
  initialClientId: 'dynamic_agent_client',
  agentNameHint: 'Task Thread',
  scopes: [
    'openid',
    'profile',
    'email',
    'offline_access',
    'resource.invoke',
    'chatgpt.tokens.use.direct',
  ],
  resource: 'https://api.openai.com/v1',
  responsesBaseUrl: 'https://api.openai.com/v1',
  /** Granted scope that must be present before any inference call. */
  planScope: 'chatgpt.tokens.use.direct',
};

export const GROK_OAUTH = {
  /**
   * The public xAI OAuth client_id used by the Grok CLI / compatible
   * open-source clients. Intentionally empty: the value is not
   * published in any source we could verify (Hermes guide, sub2api
   * README, Hindsight docs all describe it without printing it), and
   * shipping a guessed identifier would silently break sign-in.
   * Fill this in and set `grokPlanEnabled = true` to enable the flow.
   */
  clientId: '',
  /** OIDC discovery for the device-code grant lives on auth.x.ai. */
  discoveryUrl: 'https://auth.x.ai/.well-known/openid-configuration',
  authorizeEndpoint: 'https://auth.x.ai/oauth2/authorize',
  tokenEndpoint: 'https://auth.x.ai/oauth2/token',
  scopes: 'openid profile email offline_access grok-cli:access api:access',
  responsesBaseUrl: 'https://api.x.ai/v1',
  defaultModel: 'grok-4.6',
};

/** Plan models offered in the picker while the live catalog is unknown. */
export const PLAN_DEFAULT_MODELS: Record<PlanProviderId, string[]> = {
  chatgpt: [], // ChatGPT's catalog is account-specific (GET /v1/models).
  grok: [GROK_OAUTH.defaultModel],
};
