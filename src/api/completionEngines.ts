import {LlamaContext} from 'llama.rn';

import {streamChatCompletion} from './openai';
import {
  ApiCompletionParams,
  CompletionEngine,
  CompletionResult,
  CompletionStreamData,
} from '../utils/completionTypes';

export interface LocalCompletionLifecycle {
  onRepetition?(): void;
  register(promise: Promise<unknown>): void;
  clear(promise: Promise<unknown>): void;
}

export class LocalCompletionEngine implements CompletionEngine {
  private retired = false;

  constructor(
    private context: LlamaContext,
    private lifecycle?: LocalCompletionLifecycle,
  ) {}

  get isRetired(): boolean {
    return this.retired;
  }

  /** Prevent captured agent engines from starting follow-ups during context release. */
  retire(): void {
    this.retired = true;
  }

  async completion(
    params: ApiCompletionParams,
    callback?: (data: CompletionStreamData) => void,
  ): Promise<CompletionResult> {
    if (this.retired) {
      throw new Error(
        'The model was unloaded. Load a model before continuing.',
      );
    }
    let tail = '';
    let looping = false;
    const repeated = (text: string) => /([@!?$%^&*#~|])\1{31,}/.test(text);
    const completion = this.context.completion(
      params,
      callback
        ? data => {
            if (looping) return;
            tail = (tail + (data.token ?? '')).slice(-64);
            if (repeated(tail) || repeated((data.content ?? '').slice(-64))) {
              looping = true;
              void this.stopCompletion().catch(() => undefined);
              return;
            }
            callback({
              token: data.token,
              content: data.content,
              reasoning_content: data.reasoning_content,
              tool_calls: data.tool_calls,
              accumulated_text: data.accumulated_text,
            });
          }
        : undefined,
    );
    this.lifecycle?.register(completion);
    let result;
    try {
      try {
        result = await completion;
      } catch (error) {
        if (!looping) throw error;
      }
      if (looping || repeated(result?.content ?? result?.text ?? '')) {
        this.lifecycle?.onRepetition?.();
        throw Object.assign(
          new Error(
            'The model repeated symbols. Tap Reload using CPU and resend your question.',
          ),
          {name: 'RepetitiveOutputError'},
        );
      }
      if (!result) throw new Error('No local response');
    } finally {
      this.lifecycle?.clear(completion);
    }
    return {
      text: result.text,
      content: result.content,
      reasoning_content: result.reasoning_content,
      tool_calls: result.tool_calls,
      timings: result.timings,
      tokens_predicted: result.tokens_predicted,
      tokens_evaluated: result.tokens_evaluated,
      draft_tokens: result.draft_tokens,
      draft_tokens_accepted: result.draft_tokens_accepted,
      truncated: result.truncated,
      stopped_eos: result.stopped_eos,
      stopped_limit: result.stopped_limit,
      stopped_word: result.stopped_word,
      stopping_word: result.stopping_word,
      context_full: result.context_full,
      interrupted: result.interrupted,
    };
  }

  async stopCompletion(): Promise<void> {
    if (!this.retired) {
      await this.context.stopCompletion();
    }
  }
}

export class OpenAICompletionEngine implements CompletionEngine {
  private abortController: AbortController | null = null;

  constructor(
    private serverUrl: string,
    private modelId: string,
    private apiKey?: string,
    private timeoutMs?: number,
    private serverType?: string,
  ) {}

  async completion(
    params: ApiCompletionParams,
    callback?: (data: CompletionStreamData) => void,
  ): Promise<CompletionResult> {
    this.abortController = new AbortController();

    return streamChatCompletion(
      {
        messages: params.messages || [],
        model: this.modelId,
        temperature: params.temperature,
        top_p: params.top_p,
        max_tokens: params.n_predict,
        stop: params.stop,
        stream: true,
        // llama.rn's `tools` typedef is structurally compatible with OpenAI's
        // function-tool shape but lives under a different name.
        tools: (params as any).tools,
        tool_choice: (params as any).tool_choice,
        response_format: (params as any).response_format,
        // Reasoning intent carried on the params; openai.ts owns the wire shape.
        reasoning: params.reasoning,
      },
      this.serverUrl,
      this.apiKey,
      this.abortController.signal,
      callback,
      this.timeoutMs,
      this.serverType,
    );
  }

  async stopCompletion(): Promise<void> {
    this.abortController?.abort();
    this.abortController = null;
  }
}
