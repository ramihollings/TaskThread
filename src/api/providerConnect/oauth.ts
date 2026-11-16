/**
 * OAuth flows for plan providers (ChatGPT + Grok), behind plain
 * interfaces so the store and its tests never talk to a browser or the
 * network directly beyond `fetch`.
 *
 * ChatGPT uses react-native-app-auth (system browser + PKCE, AppAuth
 * SDK) exactly as OpenAI's SIWC doc prescribes: authorize at
 * auth.openai.com/api/accounts/authorize, exchange/refresh at
 * .../oauth/token, no client secret (public client).
 *
 * KNOWN DEVIATION, documented on purpose: OpenAI's open-source flow
 * mandates an HTTP loopback redirect (127.0.0.1) — a desktop contract.
 * A mobile app cannot listen on loopback for the system browser, so
 * this client uses the app-auth custom-scheme redirect
 * (`taskthread://oauth/callback`, manifest placeholder in
 * android/app/build.gradle). Under the commercial partner trial,
 * OpenAI registers the redirect for the client they issue; the flow
 * must not be enabled (config.chatgptPlanEnabled) until that
 * registration exists.
 *
 * Grok uses the OAuth 2.0 device-code grant Hermes documents: request
 * a device code from auth.x.ai, the user approves in any browser, and
 * this client polls the token endpoint. No redirect is involved.
 */

import type {
  AuthConfiguration,
  AuthorizeResult,
  RefreshResult,
} from 'react-native-app-auth';

/**
 * Lazy-load react-native-app-auth. The package ships ESM, which
 * Jest's transformIgnorePatterns does not cover: a module-scope
 * import would make every test that reaches this file transitively
 * (the whole store index) fail to parse. Metro handles the ESM at
 * bundle time; the require only runs when a sign-in actually starts.
 * Tests mock 'react-native-app-auth' with jest.mock, which
 * intercepts this require exactly like a static import.
 */
function appAuth(): {
  authorize: (config: AuthConfiguration) => Promise<AuthorizeResult>;
  refresh: (
    config: AuthConfiguration,
    params: {refreshToken: string},
  ) => Promise<RefreshResult>;
} {
  return require('react-native-app-auth');
}

import {
  CHATGPT_OAUTH,
  GROK_OAUTH,
  PROVIDER_AUTH_REDIRECT_URL,
  chatgptPlanEnabled,
  grokPlanEnabled,
} from './config';

export interface OAuthTokens {
  accessToken: string;
  refreshToken?: string;
  idToken?: string;
  /** Unix ms when the access token expires. */
  expiresAt: number;
  /** Space-separated granted scopes, when the provider returned them. */
  grantedScopes?: string;
  /** ChatGPT only: the issued per-account client_id (`oaiapp_...`). */
  issuedClientId?: string;
  /** Account label (email) decoded from the ID token, when present. */
  accountLabel?: string;
  /** True when the tokens came from the sideload-only OSS loopback flow. */
  viaOssLoopback?: boolean;
}

/**
 * Decode a JWT payload without verifying the signature. Used ONLY to
 * read display claims (`email`) and the stable subject for the
 * account label — never to make an authorization decision: inference
 * authorization comes from the token endpoint's granted scopes, and
 * OpenAI's servers validate the access token itself on every call.
 * (Full JWKS verification is prescribed by the SIWC doc for apps that
 * build their own account system on the ID token; Task Thread keeps no
 * server-side account, so the token stays an on-device credential.)
 */
const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Minimal base64 -> UTF-8 string decode (avoids atob/Buffer globals,
 * whose availability and typings differ between Hermes and Jest).
 * Unconsumed bits always live in the low ~19 bits, so 32-bit bitwise
 * truncation only ever discards already-consumed high bits. */
/* eslint-disable no-bitwise -- Base64 sextets are intentionally packed and masked into octets. */
function base64ToUtf8(base64: string): string {
  const clean = base64.replace(/[=]+$/, '');
  const bytes: number[] = [];
  let bits = 0;
  let bitCount = 0;
  for (const ch of clean) {
    const idx = BASE64_CHARS.indexOf(ch);
    if (idx < 0) {
      continue;
    }
    bits = (bits << 6) | idx;
    bitCount += 6;
    if (bitCount >= 8) {
      bitCount -= 8;
      bytes.push((bits >> bitCount) & 0xff);
    }
  }
  const binary = bytes.map(b => String.fromCharCode(b)).join('');
  return decodeURIComponent(
    binary
      .split('')
      .map(c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
      .join(''),
  );
}

/* eslint-enable no-bitwise */

export function decodeJwtClaims(
  token: string | undefined,
): Record<string, any> | undefined {
  if (!token) {
    return undefined;
  }
  const parts = token.split('.');
  if (parts.length < 2) {
    return undefined;
  }
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(base64ToUtf8(padded));
  } catch {
    return undefined;
  }
}

function expiryFrom(expiresInSeconds: unknown): number {
  const seconds =
    typeof expiresInSeconds === 'number' && expiresInSeconds > 0
      ? expiresInSeconds
      : 3600;
  return Date.now() + seconds * 1000;
}

// ---------------------------------------------------------------------------
// ChatGPT (app-auth authorization code + PKCE)
// ---------------------------------------------------------------------------

export interface ChatGPTConnectParams {
  /** Issued client_id from a previous registration, if any. */
  issuedClientId?: string;
  /** Stable per-install host id (`urn:uuid:...`), SIWC-required. */
  extAgentHostId: string;
}

function chatGptAuthConfig(params: ChatGPTConnectParams) {
  const isFirstRegistration = !params.issuedClientId;
  return {
    clientId: params.issuedClientId ?? CHATGPT_OAUTH.initialClientId,
    redirectUrl: PROVIDER_AUTH_REDIRECT_URL,
    scopes: CHATGPT_OAUTH.scopes,
    serviceConfiguration: {
      authorizationEndpoint: CHATGPT_OAUTH.authorizationEndpoint,
      tokenEndpoint: CHATGPT_OAUTH.tokenEndpoint,
    },
    additionalParameters: {
      resource: CHATGPT_OAUTH.resource,
      ...(isFirstRegistration
        ? {
            agent_name_hint: CHATGPT_OAUTH.agentNameHint,
            ext_agent_host_id: params.extAgentHostId,
          }
        : {ext_agent_host_id: params.extAgentHostId}),
    },
    usePKCE: true,
  };
}

/**
 * Run the ChatGPT browser sign-in. Resolves with the token set; on a
 * first (dynamic) registration the issued client_id is read from the
 * token/authorize additional parameters app-auth surfaces.
 */
export async function connectChatGPT(
  params: ChatGPTConnectParams,
): Promise<OAuthTokens> {
  if (!chatgptPlanEnabled) {
    throw new Error(
      'Sign-in with ChatGPT is not enabled yet (pending OpenAI partner approval).',
    );
  }
  const result = await appAuth().authorize(chatGptAuthConfig(params));
  const grantedScopes = result.scopes?.join(' ');
  if (
    grantedScopes !== undefined &&
    !result.scopes.includes(CHATGPT_OAUTH.planScope)
  ) {
    throw new Error(
      'ChatGPT plan use was not granted. You can sign in, but Task Thread cannot use your plan without that permission.',
    );
  }
  const issuedClientId =
    result.tokenAdditionalParameters?.client_id ??
    result.authorizeAdditionalParameters?.client_id ??
    params.issuedClientId;
  const claims = decodeJwtClaims(result.idToken);
  return {
    accessToken: result.accessToken,
    refreshToken: result.refreshToken || undefined,
    idToken: result.idToken || undefined,
    expiresAt: result.accessTokenExpirationDate
      ? Date.parse(result.accessTokenExpirationDate)
      : expiryFrom(undefined),
    grantedScopes,
    issuedClientId,
    accountLabel: claims?.email,
  };
}

export async function refreshChatGPTTokens(params: {
  refreshToken: string;
  issuedClientId: string;
  extAgentHostId: string;
}): Promise<OAuthTokens> {
  const result = await appAuth().refresh(
    chatGptAuthConfig({
      issuedClientId: params.issuedClientId,
      extAgentHostId: params.extAgentHostId,
    }),
    {refreshToken: params.refreshToken},
  );
  const claims = decodeJwtClaims(result.idToken);
  return {
    accessToken: result.accessToken,
    // app-auth returns null when the provider did not rotate the token.
    refreshToken: result.refreshToken ?? undefined,
    idToken: result.idToken || undefined,
    expiresAt: result.accessTokenExpirationDate
      ? Date.parse(result.accessTokenExpirationDate)
      : expiryFrom(undefined),
    issuedClientId: params.issuedClientId,
    accountLabel: claims?.email,
  };
}

// ---------------------------------------------------------------------------
// Grok (OAuth 2.0 device code, as documented for Hermes)
// ---------------------------------------------------------------------------

export interface GrokDeviceCode {
  deviceCode: string;
  userCode: string;
  verificationUrl: string;
  /** Seconds the user has to approve. */
  expiresIn: number;
  /** Minimum seconds between token polls. */
  interval: number;
}

async function postForm(
  url: string,
  fields: Record<string, string>,
): Promise<{status: number; body: any}> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams(fields).toString(),
  });
  let body: any;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  return {status: response.status, body};
}

/** Step 1: ask auth.x.ai for a device + user code. */
export async function requestGrokDeviceCode(): Promise<GrokDeviceCode> {
  if (!GROK_OAUTH.clientId) {
    throw new Error(
      'Grok plan sign-in is not enabled yet (the public xAI client is not configured).',
    );
  }
  const {status, body} = await postForm(
    'https://auth.x.ai/oauth2/device/code',
    {client_id: GROK_OAUTH.clientId, scope: GROK_OAUTH.scopes},
  );
  if (status !== 200 || !body?.device_code) {
    throw new Error(
      body?.error_description ||
        body?.error ||
        `Could not start Grok sign-in (HTTP ${status})`,
    );
  }
  return {
    deviceCode: body.device_code,
    userCode: body.user_code,
    verificationUrl:
      body.verification_uri_complete || body.verification_uri || '',
    expiresIn: body.expires_in ?? 1800,
    interval: body.interval ?? 5,
  };
}

/**
 * Step 2: poll the token endpoint until the user approves.
 * Resolves with tokens; rejects on expiry/denial. `shouldContinue`
 * lets the caller (store) abandon polling on disconnect.
 */
export async function pollGrokDeviceCode(
  device: GrokDeviceCode,
  shouldContinue: () => boolean = () => true,
  sleep: (ms: number) => Promise<void> = ms =>
    new Promise(resolve => setTimeout(resolve, ms)),
): Promise<OAuthTokens> {
  const deadline = Date.now() + device.expiresIn * 1000;
  let intervalMs = Math.max(device.interval, 1) * 1000;
  while (Date.now() < deadline) {
    await sleep(intervalMs);
    if (!shouldContinue()) {
      throw new Error('Grok sign-in was cancelled.');
    }
    const {status, body} = await postForm(GROK_OAUTH.tokenEndpoint, {
      client_id: GROK_OAUTH.clientId,
      device_code: device.deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });
    if (status === 200 && body?.access_token) {
      const claims = decodeJwtClaims(body.id_token);
      return {
        accessToken: body.access_token,
        refreshToken: body.refresh_token,
        idToken: body.id_token,
        expiresAt: expiryFrom(body.expires_in),
        grantedScopes: body.scope,
        accountLabel: claims?.email,
      };
    }
    const error = body?.error;
    if (error === 'authorization_pending') {
      continue;
    }
    if (error === 'slow_down') {
      intervalMs += 5000;
      continue;
    }
    throw new Error(
      body?.error_description ||
        (error === 'expired_token'
          ? 'That Grok sign-in code expired. Please try again.'
          : error === 'access_denied'
            ? 'Grok sign-in was not approved.'
            : `Grok sign-in failed (HTTP ${status})`),
    );
  }
  throw new Error('That Grok sign-in code expired. Please try again.');
}

/** Full Grok sign-in: request a code, hand it to the UI, poll. */
export async function connectGrok(
  onDeviceCode: (device: GrokDeviceCode) => void,
): Promise<OAuthTokens> {
  if (!grokPlanEnabled) {
    throw new Error(
      'Grok plan sign-in is not enabled yet (the public xAI client is not configured).',
    );
  }
  const device = await requestGrokDeviceCode();
  onDeviceCode(device);
  return pollGrokDeviceCode(device);
}

export async function refreshGrokTokens(
  refreshToken: string,
): Promise<OAuthTokens> {
  const {status, body} = await postForm(GROK_OAUTH.tokenEndpoint, {
    client_id: GROK_OAUTH.clientId,
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });
  if (status !== 200 || !body?.access_token) {
    throw new Error(
      body?.error_description ||
        body?.error ||
        `Grok token refresh failed (HTTP ${status})`,
    );
  }
  const claims = decodeJwtClaims(body.id_token);
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    idToken: body.id_token,
    expiresAt: expiryFrom(body.expires_in),
    grantedScopes: body.scope,
    accountLabel: claims?.email,
  };
}
