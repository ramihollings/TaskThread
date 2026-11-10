/**
 * Sideload-only OSS "Sign in with ChatGPT" loopback flow.
 *
 * EXPERIMENTAL TEST ONLY — kept deliberately separate from the
 * commercial flow in oauth.ts, which must not be rewritten for this.
 * This module implements the open-source / locally-hosted dynamic
 * registration OpenAI documents (re-checked 2026-11-01): authorize at
 * auth.openai.com/api/accounts/authorize, token exchange at
 * .../oauth/token, redirect_uri MUST be
 * http://127.0.0.1:<port>/auth/callback (only the port may vary;
 * never substitute localhost), first registration sends
 * client_id=dynamic_agent_client + agent_name_hint + a persisted
 * per-host ext_agent_host_id, reauthorization reuses the saved
 * issued client_id + ext_agent_host_id and omits agent_name_hint,
 * id_token_hint and login_hint. PKCE S256, fresh state + nonce per
 * attempt. The system browser opens via Linking.openURL — never an
 * in-app WebView.
 *
 * Gating: this path runs only when `chatgptOssLoopbackEnabled` is
 * true, which is `__PHONE_AGENT__` — sideload builds only. It does
 * NOT settle commercial eligibility, and must never be enabled in
 * the Play lane. `chatgptPlanEnabled` is untouched.
 *
 * KNOWN GAP, stated honestly: the SIWC doc prescribes verifying the
 * ID token signature against OpenAI's JWKS plus issuer, audience
 * (the issued client_id), expiry and nonce. This test does NOT
 * implement JWKS verification — it decodes claims without signature
 * verification (decodeJwtClaims, display label only, same stance as
 * oauth.ts) and checks the nonce only when the token carries one.
 * Nothing authorizes on the ID token: inference authorization is
 * the token endpoint's granted scopes, checked here, plus OpenAI's
 * own validation of the access token per call. Token revocation is
 * not implemented: disconnect clears stored tokens only.
 *
 * Mobile loopback return is UNVERIFIED — no stated Android
 * exclusion was found in OpenAI's docs, but whether Chrome returns
 * to a 127.0.0.1 listener from the system browser on a real device
 * is exactly what the on-device test exists to prove. Do not claim
 * this flow works until the user confirms on device.
 */

import {Linking} from 'react-native';
import 'react-native-get-random-values';

import {
  CHATGPT_OAUTH,
  chatgptOssLoopbackEnabled,
} from './config';
import {decodeJwtClaims, type OAuthTokens} from './oauth';
import {base64UrlEncode, pkceChallenge} from './sha256';

/** How long to wait for the browser to return to the loopback listener. */
export const OSS_CALLBACK_TIMEOUT_MS = 300_000;

/** Native loopback listener surface (see src/specs/NativeLoopback). */
export interface OssLoopbackNative {
  startListener(): Promise<number>;
  waitForCallback(timeoutMs: number): Promise<{
    code?: string;
    state?: string;
    client_id?: string;
    error?: string;
    error_description?: string;
  }>;
  stopListener(): Promise<boolean>;
}

/**
 * Lazy-require the TurboModule spec, mirroring oauth.ts's lazy
 * app-auth require: a module-scope import would make every Jest run
 * that reaches this file transitively touch the native registry.
 * Tests inject a fake `loopback` dep and never hit this require.
 */
function nativeLoopback(): OssLoopbackNative {
  return require('../../specs/NativeLoopback').default;
}

export interface OssLoopbackDeps {
  openBrowser?: (url: string) => Promise<unknown>;
  loopback?: OssLoopbackNative;
  fetchImpl?: typeof fetch;
  randomBytes?: (count: number) => number[];
}

export interface OssConnectParams {
  /** Issued client_id from a previous registration, if any. */
  issuedClientId?: string;
  /** Stable per-install host id (`urn:uuid:...`), SIWC-required. */
  extAgentHostId: string;
}

function defaultRandomBytes(count: number): number[] {
  const cryptoObj = (globalThis as any).crypto;
  if (!cryptoObj?.getRandomValues) {
    throw new Error('Secure random values are not available on this device.');
  }
  return Array.from(cryptoObj.getRandomValues(new Uint8Array(count)));
}

function randomBase64Url(
  byteCount: number,
  randomBytes: (count: number) => number[],
): string {
  return base64UrlEncode(randomBytes(byteCount));
}

export interface OssAuthorizeParams {
  issuedClientId?: string;
  extAgentHostId: string;
  redirectUri: string;
  state: string;
  nonce: string;
  codeChallenge: string;
}

/**
 * Build the exact authorize URL. First registration (no issued
 * client_id) sends the literal dynamic client id plus
 * agent_name_hint; reauthorization sends the saved issued id and
 * omits agent_name_hint. The redirect_uri is used verbatim — the
 * same string must go to the token endpoint.
 */
export function buildOssAuthorizeUrl(params: OssAuthorizeParams): string {
  const isFirstRegistration = !params.issuedClientId;
  const query = new URLSearchParams({
    client_id: params.issuedClientId ?? CHATGPT_OAUTH.initialClientId,
    response_type: 'code',
    redirect_uri: params.redirectUri,
    scope: CHATGPT_OAUTH.scopes.join(' '),
    resource: CHATGPT_OAUTH.resource,
    code_challenge_method: 'S256',
    code_challenge: params.codeChallenge,
    state: params.state,
    nonce: params.nonce,
    ext_agent_host_id: params.extAgentHostId,
  });
  if (isFirstRegistration) {
    query.set('agent_name_hint', CHATGPT_OAUTH.agentNameHint);
  }
  return `${CHATGPT_OAUTH.authorizationEndpoint}?${query.toString()}`;
}

export interface OssCallbackParams {
  code?: string;
  state?: string;
  client_id?: string;
  error?: string;
  error_description?: string;
}

/**
 * Validate a loopback callback: state must match the attempt, an
 * error means the user did not approve (no exchange follows), and a
 * missing code is incomplete. Returns the code and any client_id
 * the callback carried; issued-client_id rules are enforced by the
 * caller, which knows whether this is a first registration.
 */
export function validateOssCallback(
  callback: OssCallbackParams,
  expectedState: string,
): {code: string; clientId?: string} {
  if (!callback.state || callback.state !== expectedState) {
    throw new Error(
      'ChatGPT sign-in returned a response that did not match this attempt. Please try again.',
    );
  }
  if (callback.error) {
    if (callback.error === 'access_denied') {
      throw new Error(
        'ChatGPT sign-in was not approved. Nothing was connected.',
      );
    }
    throw new Error(
      callback.error_description ||
        'ChatGPT sign-in was not completed. Please try again.',
    );
  }
  if (!callback.code) {
    throw new Error(
      'ChatGPT sign-in did not return a code. Please try again.',
    );
  }
  return {code: callback.code, clientId: callback.client_id};
}

async function postForm(
  fetchImpl: typeof fetch,
  fields: Record<string, string>,
): Promise<{status: number; body: any}> {
  const response = await fetchImpl(CHATGPT_OAUTH.tokenEndpoint, {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams(fields).toString(),
  });
  let body: any = undefined;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  return {status: response.status, body};
}

function tokensFromTokenResponse(
  body: any,
  status: number,
  issuedClientId: string,
): OAuthTokens {
  if (status !== 200 || !body?.access_token) {
    throw new Error(
      body?.error_description ||
        body?.error ||
        `ChatGPT sign-in failed (HTTP ${status})`,
    );
  }
  const grantedScopes: string | undefined =
    typeof body.scope === 'string' ? body.scope : undefined;
  if (
    !grantedScopes ||
    !grantedScopes.split(/\s+/).includes(CHATGPT_OAUTH.planScope)
  ) {
    throw new Error(
      'ChatGPT plan use was not granted. You can sign in, but Task Thread cannot use your plan without that permission.',
    );
  }
  const claims = decodeJwtClaims(body.id_token);
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token || undefined,
    idToken: body.id_token || undefined,
    expiresAt:
      Date.now() +
      (typeof body.expires_in === 'number' && body.expires_in > 0
        ? body.expires_in
        : 3600) *
        1000,
    grantedScopes,
    issuedClientId,
    accountLabel: claims?.email,
    viaOssLoopback: true,
  };
}

/**
 * Run the sideload-only OSS loopback sign-in. The listener starts
 * FIRST so the redirect_uri carries the bound port; the system
 * browser opens; the callback is validated; then the code is
 * exchanged with the exact same redirect_uri. Throws plain-language
 * errors; never saves the literal `dynamic_agent_client` as an
 * issued client_id.
 */
export async function connectChatGPTOssLoopback(
  params: OssConnectParams,
  deps: OssLoopbackDeps = {},
): Promise<OAuthTokens> {
  if (!chatgptOssLoopbackEnabled) {
    throw new Error(
      'The sideload-only ChatGPT sign-in test is not enabled in this build.',
    );
  }
  const openBrowser = deps.openBrowser ?? ((url: string) => Linking.openURL(url));
  const loopback = deps.loopback ?? nativeLoopback();
  const fetchImpl = deps.fetchImpl ?? fetch;
  const randomBytes = deps.randomBytes ?? defaultRandomBytes;

  const verifier = randomBase64Url(32, randomBytes);
  const codeChallenge = pkceChallenge(verifier);
  const state = randomBase64Url(16, randomBytes);
  const nonce = randomBase64Url(16, randomBytes);

  const port = await loopback.startListener();
  const redirectUri = `http://127.0.0.1:${port}/auth/callback`;
  const authorizeUrl = buildOssAuthorizeUrl({
    issuedClientId: params.issuedClientId,
    extAgentHostId: params.extAgentHostId,
    redirectUri,
    state,
    nonce,
    codeChallenge,
  });

  try {
    await openBrowser(authorizeUrl);
    const callback = await loopback.waitForCallback(OSS_CALLBACK_TIMEOUT_MS);
    const {code, clientId: callbackClientId} = validateOssCallback(
      callback,
      state,
    );

    const isFirstRegistration = !params.issuedClientId;
    if (isFirstRegistration && !callbackClientId) {
      throw new Error(
        'ChatGPT sign-in did not return a client registration. Please try again.',
      );
    }
    if (
      !isFirstRegistration &&
      callbackClientId &&
      callbackClientId !== params.issuedClientId
    ) {
      throw new Error(
        'ChatGPT sign-in returned a different client registration than the one saved. Please disconnect and try again.',
      );
    }
    const issuedClientId = callbackClientId ?? params.issuedClientId!;

    const {status, body} = await postForm(fetchImpl, {
      grant_type: 'authorization_code',
      client_id: issuedClientId,
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri,
      resource: CHATGPT_OAUTH.resource,
    });
    const tokens = tokensFromTokenResponse(body, status, issuedClientId);
    const claims = decodeJwtClaims(tokens.idToken);
    if (
      claims?.nonce !== undefined &&
      claims.nonce !== nonce
    ) {
      throw new Error(
        'ChatGPT sign-in returned a response that did not match this attempt. Please try again.',
      );
    }
    return tokens;
  } finally {
    // Idempotent on the native side; also covers the timeout/cancel
    // paths, where the listener may already have stopped itself.
    try {
      await loopback.stopListener();
    } catch {
      // Listener teardown must never mask the flow's own result.
    }
  }
}

/**
 * Refresh OSS-loopback tokens. Exactly the documented refresh form:
 * grant_type=refresh_token, the ISSUED client_id (never
 * dynamic_agent_client), refresh_token, resource — no redirect_uri,
 * no code_verifier, no scope. Callers clear stored tokens on
 * invalid_grant-style failures and re-run OAuth with the saved
 * issued client_id.
 */
export async function refreshChatGPTOssTokens(
  params: {refreshToken: string; issuedClientId: string},
  fetchImpl: typeof fetch = fetch,
): Promise<OAuthTokens> {
  if (!params.issuedClientId) {
    throw new Error(
      'Your ChatGPT sign-in needs to be set up again. Please connect again.',
    );
  }
  const {status, body} = await postForm(fetchImpl, {
    grant_type: 'refresh_token',
    client_id: params.issuedClientId,
    refresh_token: params.refreshToken,
    resource: CHATGPT_OAUTH.resource,
  });
  return tokensFromTokenResponse(body, status, params.issuedClientId);
}
