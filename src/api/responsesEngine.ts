import {
  assertContentNetworkAllowed,
  ContentNetworkBlockedError,
  registerContentRequest,
} from '../services/privacy/contentPolicy';
/**
 * Responses-API completion engine — the transport for plan
 * connections (ChatGPT plan via Sign in with ChatGPT, Grok plan via
 * xAI OAuth) and usable for any Responses endpoint.
 *
 * Why a separate engine: OpenAI's SIWC contract mandates the
 * Responses API (`POST /v1/responses`, `store:false`, `stream:true`)
 * for plan usage — Chat Completions is not an eligible surface — and
 * xAI's OAuth transport is likewise its Responses endpoint.
 *
 * Mapping (Chat Completions shapes the app already speaks ⇄ Responses):
 * - messages -> `input` items: system/developer text is lifted into
 *   `instructions` (multiple system messages join with a blank line);
 *   other roles pass as {role, content}; content parts map
 *   text -> input_text / output_text (assistant), image_url ->
 *   input_image.
 * - assistant `tool_calls` -> `function_call` items
 *   {call_id, name, arguments}; role:'tool' messages ->
 *   `function_call_output` items {call_id, output}.
 * - tools: chat shape {type:'function', function:{name, description,
 *   parameters}} -> Responses shape {type:'function', name,
 *   description, parameters}; tool_choice passes through ('auto' /
 *   'none' / 'required'); a pinned {type:'function', function:{name}}
 *   choice becomes {type:'function', name}.
 * - Streaming events: `response.output_text.delta` -> token callback;
 *   `response.function_call_arguments.delta` / `.done` and
 *   `response.output_item.done` (function_call) -> tool_calls on the
 *   callback and the final result, in the same ToolCall shape the
 *   chat-completions engine returns; `response.completed` usage ->
 *   tokens_evaluated / tokens_predicted; `response.failed` /
 *   `response.incomplete` -> reject / interrupted result.
 *
 * LIMITATION (explicit, not silent): reasoning items are not
 * round-tripped — `reasoning_content` is never populated and prior
 * reasoning items are not re-sent (Responses reasoning is
 * provider-managed and `store:false` forbids relying on it). Tool
 * calling and text have full parity with the chat-completions engine.
 *
 * Auth: the engine is built with a token provider, not a static key,
 * because plan access tokens expire hourly. On HTTP 401 it asks the
 * provider for one forced refresh and retries the request once; a
 * second 401 (or a failed refresh) rejects with a clear
 * re-connect message — the chat layer surfaces it as a normal
 * completion error, never a crash.
 */

import {SSEParser} from './sseParser';
import type {OpenAIChatMessage, OpenAIToolDefinition} from './openai';
import type {
  ApiCompletionParams,
  CompletionEngine,
  CompletionResult,
  CompletionStreamData,
  ToolCall,
} from '../utils/completionTypes';

/** Supplies (and on demand refreshes) the bearer token for a plan. */
export interface PlanTokenProvider {
  getToken: () => Promise<string | undefined>;
  /** One forced refresh after a 401; undefined when refresh failed. */
  onUnauthorized: () => Promise<string | undefined>;
}

export interface ResponsesMessageLike extends OpenAIChatMessage {
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: {name: string; arguments: string};
  }>;
  tool_call_id?: string;
}

/** Chat messages -> Responses `input` items + `instructions`. */
export function messagesToResponsesInput(messages: ResponsesMessageLike[]): {
  instructions?: string;
  input: Array<Record<string, any>>;
} {
  const systemParts: string[] = [];
  const input: Array<Record<string, any>> = [];

  const textOf = (content: ResponsesMessageLike['content']): string => {
    if (typeof content === 'string') {
      return content;
    }
    if (Array.isArray(content)) {
      return content
        .filter(part => part.type === 'text' || part.text)
        .map(part => part.text ?? '')
        .join('');
    }
    return '';
  };

  for (const message of messages) {
    if (message.role === 'system' || message.role === 'developer') {
      const text = textOf(message.content);
      if (text) {
        systemParts.push(text);
      }
      continue;
    }
    if (message.role === 'tool') {
      input.push({
        type: 'function_call_output',
        call_id: message.tool_call_id ?? '',
        output: textOf(message.content),
      });
      continue;
    }
    // Assistant tool calls become function_call items (their text, if
    // any, stays a normal assistant message first).
    if (message.role === 'assistant' && message.tool_calls?.length) {
      const text = textOf(message.content);
      if (text) {
        input.push({role: 'assistant', content: text});
      }
      for (const call of message.tool_calls) {
        input.push({
          type: 'function_call',
          call_id: call.id,
          name: call.function?.name ?? '',
          arguments: call.function?.arguments ?? '',
        });
      }
      continue;
    }
    if (Array.isArray(message.content)) {
      const parts = message.content.map(part => {
        if (part.type === 'text' || part.text !== undefined) {
          return {
            type: message.role === 'assistant' ? 'output_text' : 'input_text',
            text: part.text ?? '',
          };
        }
        if (part.image_url?.url) {
          return {type: 'input_image', image_url: part.image_url.url};
        }
        return {type: 'input_text', text: ''};
      });
      input.push({role: message.role, content: parts});
      continue;
    }
    input.push({role: message.role, content: textOf(message.content)});
  }

  return {
    instructions: systemParts.length ? systemParts.join('\n\n') : undefined,
    input,
  };
}

/** Chat tool definitions -> Responses tool definitions. */
export function toolsToResponsesTools(
  tools: OpenAIToolDefinition[] | undefined,
): Array<Record<string, any>> | undefined {
  if (!tools || tools.length === 0) {
    return undefined;
  }
  return tools.map(tool => ({
    type: 'function',
    name: tool.function.name,
    description: tool.function.description,
    parameters: tool.function.parameters ?? {type: 'object', properties: {}},
  }));
}

export function toolChoiceToResponses(toolChoice: unknown): unknown {
  if (
    toolChoice &&
    typeof toolChoice === 'object' &&
    (toolChoice as any).type === 'function' &&
    (toolChoice as any).function?.name
  ) {
    return {type: 'function', name: (toolChoice as any).function.name};
  }
  return toolChoice;
}

export interface ResponsesRequestBody {
  model: string;
  input: Array<Record<string, any>>;
  instructions?: string;
  tools?: Array<Record<string, any>>;
  tool_choice?: unknown;
  temperature?: number;
  top_p?: number;
  max_output_tokens?: number;
  store: false;
  stream: true;
}

export function buildResponsesRequestBody(params: {
  messages: ResponsesMessageLike[];
  model: string;
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  tools?: OpenAIToolDefinition[];
  tool_choice?: unknown;
}): ResponsesRequestBody {
  const {instructions, input} = messagesToResponsesInput(params.messages);
  const body: ResponsesRequestBody = {
    model: params.model,
    input,
    store: false,
    stream: true,
  };
  if (instructions) {
    body.instructions = instructions;
  }
  const tools = toolsToResponsesTools(params.tools);
  if (tools) {
    body.tools = tools;
  }
  if (params.tool_choice !== undefined) {
    body.tool_choice = toolChoiceToResponses(params.tool_choice);
  }
  if (params.temperature != null) {
    body.temperature = params.temperature;
  }
  if (params.top_p != null) {
    body.top_p = params.top_p;
  }
  if (params.max_tokens != null) {
    body.max_output_tokens = params.max_tokens;
  }
  return body;
}

interface FunctionCallAccumulator {
  callId: string;
  name: string;
  argsFragments: string[];
}

/**
 * Stream one Responses request. Mirrors streamChatCompletion's
 * transport (XMLHttpRequest + SSEParser — RN fetch has no readable
 * body). Exported separately from the engine class so tests can drive
 * it with a stubbed XMLHttpRequest.
 */
export function streamResponsesCompletion(
  body: ResponsesRequestBody,
  baseUrl: string,
  accessToken: string,
  signal?: AbortSignal,
  onToken?: (data: CompletionStreamData) => void,
): Promise<CompletionResult> {
  const url = `${baseUrl.replace(/\/+$/, '')}/responses`;

  let disposePolicy: () => void = () => undefined;
  let disposeAbort: () => void = () => undefined;
  return new Promise<CompletionResult>((resolve, reject) => {
    assertContentNetworkAllowed('Cloud chat');
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);

    const parser = new SSEParser();
    let fullContent = '';
    let tokensPredicted = 0;
    let tokensEvaluated: number | undefined;
    let lastProcessedLength = 0;
    let settled = false;
    // Function calls keyed by output_index, like chat tool_call deltas.
    const callAcc = new Map<number, FunctionCallAccumulator>();

    const finalToolCalls = (): ToolCall[] | undefined => {
      if (callAcc.size === 0) {
        return undefined;
      }
      return Array.from(callAcc.entries())
        .sort(([a], [b]) => a - b)
        .map(([, entry]) => ({
          id: entry.callId,
          type: 'function' as const,
          function: {
            name: entry.name,
            arguments: entry.argsFragments.join(''),
          },
        }));
    };

    const snapshotToolCalls = (): ToolCall[] | undefined => finalToolCalls();

    const handleEvent = (event: any): void => {
      if (!event || typeof event !== 'object') {
        return;
      }
      switch (event.type) {
        case 'response.output_text.delta': {
          const delta: string = event.delta ?? '';
          if (delta) {
            fullContent += delta;
            tokensPredicted++;
            onToken?.({
              token: delta,
              content: fullContent,
              tool_calls: snapshotToolCalls(),
            });
          }
          break;
        }
        case 'response.function_call_arguments.delta': {
          const idx: number = event.output_index ?? 0;
          const entry: FunctionCallAccumulator = callAcc.get(idx) ?? {
            callId: event.call_id ?? event.item_id ?? '',
            name: '',
            argsFragments: [],
          };
          if (event.delta) {
            entry.argsFragments.push(event.delta);
          }
          callAcc.set(idx, entry);
          onToken?.({
            token: '',
            content: fullContent || undefined,
            tool_calls: snapshotToolCalls(),
          });
          break;
        }
        case 'response.output_item.added':
        case 'response.output_item.done': {
          const item = event.item;
          if (item?.type === 'function_call') {
            const idx: number = event.output_index ?? 0;
            const existing = callAcc.get(idx);
            callAcc.set(idx, {
              callId: item.call_id ?? item.id ?? existing?.callId ?? '',
              name: item.name ?? existing?.name ?? '',
              argsFragments:
                existing && existing.argsFragments.length
                  ? existing.argsFragments
                  : item.arguments
                    ? [item.arguments]
                    : [],
            });
          }
          break;
        }
        case 'response.completed': {
          const usage = event.response?.usage;
          if (usage) {
            tokensEvaluated = usage.input_tokens ?? tokensEvaluated;
            tokensPredicted = usage.output_tokens ?? tokensPredicted;
          }
          break;
        }
        case 'response.failed': {
          if (!settled) {
            settled = true;
            const detail =
              event.response?.error?.message ||
              event.response?.error?.code ||
              'The provider reported a failure.';
            reject(new Error(`Response failed: ${detail}`));
          }
          break;
        }
        default:
          break;
      }
    };

    const processChunk = (chunk: string) => {
      for (const event of parser.feed(chunk)) {
        if (event === 'done') {
          return;
        }
        handleEvent(event);
      }
    };

    if (signal) {
      if (signal.aborted) {
        reject(new Error('Completion aborted'));
        return;
      }
      const onAbort = () => xhr.abort();
      signal.addEventListener('abort', onAbort, {once: true});
      disposeAbort = () => signal.removeEventListener('abort', onAbort);
    }

    xhr.onreadystatechange = () => {
      if (
        xhr.readyState === XMLHttpRequest.DONE &&
        xhr.status !== 200 &&
        xhr.status !== 0 &&
        !settled
      ) {
        settled = true;
        if (xhr.status === 401) {
          reject(new Error('UNAUTHORIZED'));
        } else {
          let detail = `Server error: ${xhr.status}`;
          try {
            const parsed = JSON.parse(xhr.responseText);
            const message =
              parsed?.error?.message || parsed?.error || xhr.responseText;
            detail = `Server error: ${xhr.status} — ${message}`;
          } catch {
            if (xhr.responseText) {
              detail = `Server error: ${xhr.status} — ${xhr.responseText.substring(0, 200)}`;
            }
          }
          reject(new Error(detail));
        }
        xhr.abort();
      }
    };

    xhr.onprogress = () => {
      if (settled || signal?.aborted) {
        lastProcessedLength = xhr.responseText.length;
        return;
      }
      const newText = xhr.responseText.substring(lastProcessedLength);
      lastProcessedLength = xhr.responseText.length;
      if (newText) {
        processChunk(newText);
      }
    };

    xhr.onload = () => {
      if (settled) {
        return;
      }
      settled = true;
      const remaining = xhr.responseText.substring(lastProcessedLength);
      if (remaining) {
        processChunk(remaining);
      }
      for (const event of parser.flush()) {
        if (event !== 'done') {
          handleEvent(event);
        }
      }
      resolve({
        text: fullContent,
        content: fullContent,
        tool_calls: finalToolCalls(),
        tokens_predicted: tokensPredicted,
        tokens_evaluated: tokensEvaluated,
        stopped_eos: true,
        interrupted: signal?.aborted ? true : undefined,
      });
    };

    xhr.onerror = () => {
      if (settled) {
        return;
      }
      settled = true;
      reject(
        signal?.aborted
          ? new Error('Completion aborted')
          : new Error('Network error'),
      );
    };

    xhr.onabort = () => {
      if (settled) {
        return;
      }
      settled = true;
      resolve({
        text: fullContent,
        content: fullContent,
        tool_calls: finalToolCalls(),
        tokens_predicted: tokensPredicted,
        tokens_evaluated: tokensEvaluated,
        interrupted: true,
      });
    };

    disposePolicy = registerContentRequest('Cloud chat', () => {
      if (settled) {
        return;
      }
      settled = true;
      xhr.abort();
      reject(new ContentNetworkBlockedError('Cloud chat'));
    });
    xhr.send(JSON.stringify(body));
  }).finally(() => {
    disposePolicy();
    disposeAbort();
  });
}

/**
 * CompletionEngine over the Responses API with a plan token provider.
 * One 401 -> one forced refresh -> one retry; then a clear error.
 */
export class ResponsesCompletionEngine implements CompletionEngine {
  private abortController: AbortController | null = null;

  constructor(
    private baseUrl: string,
    private modelId: string,
    private tokenProvider: PlanTokenProvider,
    private providerLabel: string = 'your plan',
  ) {}

  async completion(
    params: ApiCompletionParams,
    callback?: (data: CompletionStreamData) => void,
  ): Promise<CompletionResult> {
    this.abortController = new AbortController();
    const body = buildResponsesRequestBody({
      messages: (params.messages || []) as ResponsesMessageLike[],
      model: this.modelId,
      temperature: params.temperature,
      top_p: params.top_p,
      max_tokens: params.n_predict,
      tools: (params as any).tools,
      tool_choice: (params as any).tool_choice,
    });

    const token = await this.tokenProvider.getToken();
    if (!token) {
      throw new Error(
        `Connect ${this.providerLabel} in Settings → Assistant settings → OpenAI & other providers to use this model.`,
      );
    }
    try {
      return await streamResponsesCompletion(
        body,
        this.baseUrl,
        token,
        this.abortController.signal,
        callback,
      );
    } catch (error: any) {
      if (error?.message !== 'UNAUTHORIZED') {
        throw error;
      }
      // One refresh + one retry; anything else becomes a clear,
      // actionable error instead of a crashed chat.
      const refreshed = await this.tokenProvider.onUnauthorized();
      if (!refreshed) {
        throw new Error(
          `Your ${this.providerLabel} sign-in could not be renewed. Reconnect it in Settings → Assistant settings → OpenAI & other providers.`,
        );
      }
      try {
        return await streamResponsesCompletion(
          body,
          this.baseUrl,
          refreshed,
          this.abortController.signal,
          callback,
        );
      } catch (retryError: any) {
        if (retryError?.message === 'UNAUTHORIZED') {
          throw new Error(
            `Your ${this.providerLabel} sign-in was rejected. Reconnect it in Settings → Assistant settings → OpenAI & other providers.`,
          );
        }
        throw retryError;
      }
    }
  }

  async stopCompletion(): Promise<void> {
    this.abortController?.abort();
    this.abortController = null;
  }
}
