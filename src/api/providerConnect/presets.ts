/**
 * Guided API-key connect for the providers Task Thread can use today.
 *
 * Each preset knows: where the user gets a key, the base URL stored on
 * the ServerStore entry this app expects (ServerConfig.url carries NO
 * `/v1` suffix — src/api/openai.ts appends `/v1/models` and
 * `/v1/chat/completions`), and how to validate a key live.
 *
 * Validation is a real request, never a format check: a key is only
 * "connected" after the provider's own model list answers 200.
 *
 * Anthropic and Google appear here as KEY-ONLY providers on purpose:
 * both prohibit subscription sign-in inside third-party apps, so
 * Task Thread never offers "Sign in with Claude/Gemini". The cards in
 * Settings say so in plain language (see `subscriptionNote`).
 */

export type ApiKeyProviderId =
  'openai' | 'anthropic' | 'xai' | 'gemini' | 'openrouter' | 'custom';

export interface ApiKeyProviderPreset {
  id: ApiKeyProviderId;
  name: string;
  /** One plain-language line for the Settings card. */
  description: string;
  /** Page where the user creates a key. */
  keyPageUrl: string;
  /**
   * ServerConfig.url to store (no trailing `/v1` unless the provider's
   * OpenAI-compatible root itself carries a path — Gemini's does).
   * Empty for `custom` (the user types their own).
   */
  serverUrl: string;
  /** Value stored on ServerConfig.serverType. */
  serverType: string;
  /** Full URL validation GETs (provider's model list). */
  modelsUrl: string;
  /** Extra validation headers a provider's native list endpoint needs. */
  validationHeaders?: (apiKey: string) => Record<string, string>;
  /** Shown on the card for providers where subscription sign-in is banned. */
  subscriptionNote?: string;
}

export const API_KEY_PROVIDERS: ApiKeyProviderPreset[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    description:
      'Use your own API key. OpenAI bills API usage separately from ChatGPT subscriptions.',
    keyPageUrl: 'https://platform.openai.com/api-keys',
    serverUrl: 'https://api.openai.com',
    serverType: 'OpenAI',
    modelsUrl: 'https://api.openai.com/v1/models',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    description: 'Claude models, billed by Anthropic per use.',
    keyPageUrl: 'https://console.anthropic.com/settings/keys',
    // Anthropic's OpenAI-compatible endpoint: the app appends
    // /v1/chat/completions and reaches https://api.anthropic.com/v1/…
    serverUrl: 'https://api.anthropic.com',
    serverType: 'unknown',
    // Anthropic's native model list needs its own headers (the
    // OpenAI-compatible chat endpoint accepts the key as Bearer).
    modelsUrl: 'https://api.anthropic.com/v1/models',
    validationHeaders: apiKey => ({
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    }),
    subscriptionNote:
      "Use an API key — subscription sign-in isn't allowed in other apps.",
  },
  {
    id: 'xai',
    name: 'xAI',
    description: 'Grok models, billed by xAI per use.',
    keyPageUrl: 'https://console.x.ai/',
    serverUrl: 'https://api.x.ai',
    serverType: 'unknown',
    modelsUrl: 'https://api.x.ai/v1/models',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    description: 'Gemini models, billed by Google per use.',
    keyPageUrl: 'https://aistudio.google.com/apikey',
    // Gemini's OpenAI-compatible root. src/api/openai.ts treats a base
    // URL ending in `/openai` (or a version segment) as already
    // versioned and appends only the endpoint name.
    serverUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    serverType: 'unknown',
    modelsUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/models',
    subscriptionNote:
      "Use an API key — subscription sign-in isn't allowed in other apps.",
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    description:
      'Many providers’ models through one key, billed by OpenRouter.',
    keyPageUrl: 'https://openrouter.ai/keys',
    serverUrl: 'https://openrouter.ai/api',
    serverType: 'unknown',
    modelsUrl: 'https://openrouter.ai/api/v1/models',
  },
  {
    id: 'custom',
    name: 'Custom server',
    description: 'Any OpenAI-compatible server you run or pay for.',
    keyPageUrl: '',
    serverUrl: '',
    serverType: 'unknown',
    modelsUrl: '',
  },
];

export function getApiKeyPreset(
  id: ApiKeyProviderId,
): ApiKeyProviderPreset | undefined {
  return API_KEY_PROVIDERS.find(p => p.id === id);
}

export interface KeyValidationResult {
  ok: boolean;
  modelCount: number;
  /** The provider's own error message, plainly relayed. */
  error?: string;
}

/**
 * Validate a key against the provider's live model list. Success is a
 * 200 with a parseable list; failure relays the provider's error
 * message verbatim (truncated) instead of inventing one.
 */
export async function validateProviderKey(
  preset: ApiKeyProviderPreset,
  apiKey: string,
  customServerUrl?: string,
): Promise<KeyValidationResult> {
  const modelsUrl =
    preset.id === 'custom'
      ? `${(customServerUrl ?? '').replace(/\/+$/, '')}/v1/models`
      : preset.modelsUrl;
  if (!modelsUrl || modelsUrl.startsWith('/')) {
    return {
      ok: false,
      modelCount: 0,
      error: 'Please enter your server address first.',
    };
  }
  try {
    const response = await fetch(modelsUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        ...(preset.validationHeaders ? preset.validationHeaders(apiKey) : {}),
      },
    });
    const body: any = await response.json().catch(() => undefined);
    if (!response.ok) {
      const detail =
        body?.error?.message ||
        body?.error ||
        body?.message ||
        `The provider answered HTTP ${response.status}.`;
      return {
        ok: false,
        modelCount: 0,
        error:
          typeof detail === 'string'
            ? detail.slice(0, 300)
            : 'The provider rejected this key.',
      };
    }
    const models = body?.data ?? body?.models ?? [];
    return {ok: true, modelCount: Array.isArray(models) ? models.length : 0};
  } catch (error: any) {
    return {
      ok: false,
      modelCount: 0,
      error:
        error?.message ||
        'Could not reach the provider. Check your connection and try again.',
    };
  }
}
