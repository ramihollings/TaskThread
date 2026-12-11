/**
 * Task Thread Hybrid Local + Gemini 4 Cloud Intelligence Service
 *
 * Routes cloud burst requests cleanly across two sanctioned Firebase tiers:
 * 1. Native Android Firebase AI Logic (`FirebaseAI.getInstance(GenerativeBackend.googleAI(), true)`)
 *    protected by Play Integrity / Debug App Check limited-use tokens.
 * 2. Firebase Cloud Functions 2nd Gen (`POST /v1/ai/generate`) powered by
 *    `@google/genai` (`gemini-4-hydrogen` & `gemini-3.5-flash-lite`).
 *
 * Strictly enforces `PrivacyStore.localOnly` ("Stay on this device") via
 * `assertContentNetworkAllowed` / `withContentRequest` and `evaluateOnDeviceSafety`.
 */

import {
  assertContentNetworkAllowed,
  withContentRequest,
} from '../privacy/contentPolicy';
import {
  firebaseNativeBridge,
  FirebaseNativeBridgeClient,
  sanitizeGeminiModelId,
} from './firebaseNativeBridge';
import {
  evaluateOnDeviceSafety,
  FirebaseUnconfiguredError,
  isFirebaseEnvironmentConfigured,
  resolveFirebaseEnvironmentConfig,
  type CloudFetcher,
  type FirebaseEnvironmentConfig,
} from './index';
import type {ThoughtDot} from './mcpDlcAndDots';

export interface HybridGeminiRequest {
  prompt: string;
  systemInstruction?: string;
  model?: string;
  fast?: boolean;
}

export interface HybridGeminiResponse {
  text: string;
  model: string;
  source: 'firebase-ai-logic-native' | 'firebase-cloud-functions';
  latencyMs: number;
}

export class HybridGeminiService {
  constructor(
    private readonly bridge: FirebaseNativeBridgeClient = firebaseNativeBridge,
    private readonly configOverride?: Partial<FirebaseEnvironmentConfig>,
    private readonly fetcher: CloudFetcher = fetch,
  ) {}

  async generate(input: HybridGeminiRequest): Promise<HybridGeminiResponse> {
    assertContentNetworkAllowed('Running Gemini Hybrid Cloud AI');
    const prompt = input.prompt.trim();
    if (!prompt) {
      throw new Error('Provide a prompt for Gemini Hybrid synthesis.');
    }

    const safety = evaluateOnDeviceSafety(
      `${input.systemInstruction ?? ''}\n${prompt}`,
    );
    if (!safety.allowed) {
      throw new Error(
        safety.reason || 'Prompt blocked by Task Thread safety policy.',
      );
    }

    const rc = this.bridge.getCachedRemoteConfig();
    if (!rc.hybrid_cloud_ai_enabled) {
      throw new Error(
        'Hybrid Cloud AI is currently paused via Firebase Remote Config.',
      );
    }

    const targetModel = sanitizeGeminiModelId(
      input.model ||
        (input.fast ? rc.gemini_fast_model : rc.gemini_primary_model),
      Boolean(input.fast),
    );
    const startedAt = Date.now();

    // Tier 1: Direct Native Firebase AI Logic SDK (Android + App Check)
    if (this.bridge.isNativeAvailable()) {
      try {
        const nativeRes = await this.bridge.generateGeminiContent({
          modelName: targetModel,
          systemInstruction: input.systemInstruction,
          prompt,
          fast: input.fast,
        });
        if (nativeRes && nativeRes.text.trim().length > 0) {
          this.bridge.logAnalyticsEvent('hybrid_gemini_success', {
            tier: 'native_ai_logic',
            model: nativeRes.model,
          });
          return {
            text: nativeRes.text.trim(),
            model: nativeRes.model,
            source: 'firebase-ai-logic-native',
            latencyMs: Math.max(1, Date.now() - startedAt),
          };
        }
      } catch {
        // Fall through seamlessly to Cloud Functions `/v1/ai/generate`
      }
    }

    // Tier 2: Firebase Cloud Functions 2nd Gen (`/v1/ai/generate` via `@google/genai`)
    const cfg = resolveFirebaseEnvironmentConfig(
      this.configOverride,
      this.bridge,
    );
    if (!isFirebaseEnvironmentConfigured(cfg)) {
      throw new FirebaseUnconfiguredError();
    }

    let idToken = await this.bridge.getIdToken(false);
    if (!idToken && this.bridge.isNativeAvailable()) {
      await this.bridge.signInAnonymously().catch(() => null);
      idToken = await this.bridge.getIdToken(false);
    }
    const appCheckToken = await this.bridge.getAppCheckToken(false);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
    if (appCheckToken) {
      headers['X-Firebase-AppCheck'] = appCheckToken;
    }

    const res = await withContentRequest(
      'Running Gemini Hybrid Cloud AI',
      signal =>
        this.fetcher(`${cfg.functionsBaseUrl}/ai/generate`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: targetModel,
            fast: Boolean(input.fast),
            systemInstruction: input.systemInstruction || '',
            prompt,
          }),
          signal,
        }),
    );

    const rawBody = await res.text();
    if (!res.ok) {
      throw new Error(
        `Gemini Cloud endpoint returned HTTP ${res.status}: ${rawBody.slice(0, 140)}`,
      );
    }
    const parsed = JSON.parse(rawBody) as {
      text?: string;
      reply?: string;
      model?: string;
    };
    const text = (parsed.text ?? parsed.reply ?? '').trim();
    if (!text) {
      throw new Error('Gemini Cloud endpoint returned an empty response.');
    }

    this.bridge.logAnalyticsEvent('hybrid_gemini_success', {
      tier: 'cloud_functions',
      model: sanitizeGeminiModelId(
        parsed.model || targetModel,
        Boolean(input.fast),
      ),
    });

    return {
      text,
      model: sanitizeGeminiModelId(
        parsed.model || targetModel,
        Boolean(input.fast),
      ),
      source: 'firebase-cloud-functions',
      latencyMs: Math.max(1, Date.now() - startedAt),
    };
  }

  /**
   * Synthesizes recent `#Dots`, open commitments, and `MEMORY.md` into an
   * actionable 3-bullet executive pulse using Gemini 4.
   */
  async synthesizeWorkspacePulse(input: {
    dots: ThoughtDot[];
    openTaskTitles?: string[];
    memoryDoc?: string;
    fast?: boolean;
  }): Promise<HybridGeminiResponse> {
    const dotLines = input.dots
      .slice(0, 12)
      .map(d => `- ${d.text} (cluster: #${d.canvasPosition.cluster})`)
      .join('\n');
    const taskLines = (input.openTaskTitles ?? [])
      .slice(0, 10)
      .map(t => `- [ ] ${t}`)
      .join('\n');
    const memorySnippet = (input.memoryDoc ?? '').slice(0, 1200);

    return this.generate({
      fast: input.fast,
      systemInstruction:
        'You are Task Thread, a calm, high-agency personal chief of staff. Synthesize the user’s thought #Dots, tasks, and memory into 3 concise bullets: (1) Top Priority Move, (2) Hidden Connection across #tags, and (3) One Next Commitment.',
      prompt: [
        'Recent Connected #Dots:',
        dotLines ||
          '- (No #Dots captured yet — suggest a crisp starting #focus dot)',
        '',
        'Open Tasks:',
        taskLines || '- (No open tasks)',
        '',
        'Core Memory Snapshot:',
        memorySnippet || '(Empty)',
      ].join('\n'),
    });
  }
}

export const hybridGeminiService = new HybridGeminiService();
