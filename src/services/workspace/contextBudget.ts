import type {LlamaContext} from 'llama.rn';
import type {ApiCompletionParams} from '../../utils/completionTypes';

export type ContextTokenizer = Pick<
  LlamaContext,
  'getFormattedChat' | 'tokenize'
>;
export interface LocalContextBudget {
  promptTokens: number;
  contextLength: number;
  answerReserveTokens: number;
  remainingTokens: number;
  fits: boolean;
}
export class LocalContextBudgetError extends Error {
  constructor(
    message: string,
    readonly budget?: LocalContextBudget,
  ) {
    super(message);
    this.name = 'LocalContextBudgetError';
  }
}

function answerReserve(
  params: ApiCompletionParams,
  contextLength: number,
  requested?: number,
): number {
  const configured =
    requested ??
    (params.n_predict && params.n_predict > 0
      ? params.n_predict
      : Math.min(256, Math.floor(contextLength / 4)));
  if (!Number.isFinite(configured) || configured < 0) {
    throw new LocalContextBudgetError(
      'The reply token allowance is invalid. Reset the model’s generation settings before sending.',
    );
  }
  return Math.max(128, Math.ceil(configured));
}

/** Counts the same formatted prompt and media positions that native completion consumes. */
export async function measureLocalContext(input: {
  context: ContextTokenizer;
  params: ApiCompletionParams;
  contextLength: number;
  answerReserveTokens?: number;
  assertCurrent?: () => void;
}): Promise<LocalContextBudget> {
  const {context, params, assertCurrent} = input;
  const contextLength = Math.floor(input.contextLength);
  if (!Number.isFinite(contextLength) || contextLength <= 0) {
    throw new LocalContextBudgetError(
      'The loaded model’s context window is unavailable. Reload the model before sending.',
    );
  }
  const answerReserveTokens = answerReserve(
    params,
    contextLength,
    input.answerReserveTokens,
  );
  assertCurrent?.();
  let prompt = params.prompt || '';
  let mediaPaths = params.media_paths;
  if (params.messages) {
    // Keep this list in parity with llama.rn LlamaContext.completion. Counting
    // plain message text misses tool schemas, templates, reasoning prefixes and images.
    const formatted = await context.getFormattedChat(
      params.messages,
      params.chat_template || params.chatTemplate,
      {
        jinja: params.jinja,
        tools: params.tools,
        parallel_tool_calls: params.parallel_tool_calls,
        tool_choice: params.tool_choice,
        response_format: params.response_format,
        enable_thinking: params.enable_thinking,
        reasoning_format: params.reasoning_format,
        add_generation_prompt: params.add_generation_prompt,
        now: params.now,
        chat_template_kwargs: params.chat_template_kwargs,
        force_pure_content: params.force_pure_content,
      },
    );
    assertCurrent?.();
    if (typeof formatted?.prompt !== 'string') {
      throw new LocalContextBudgetError(
        'The model could not format this conversation. Check the chat template or reload the model before sending.',
      );
    }
    prompt = formatted.prompt;
    if (formatted.has_media) {
      if (!formatted.media_paths?.length) {
        throw new LocalContextBudgetError(
          'The model could not account for the attached media. Remove the attachment or reload the vision model.',
        );
      }
      mediaPaths = formatted.media_paths;
    }
  }
  assertCurrent?.();
  const tokenized = await context.tokenize(prompt, {media_paths: mediaPaths});
  assertCurrent?.();
  if (!Array.isArray(tokenized?.tokens)) {
    throw new LocalContextBudgetError(
      'The model could not measure this conversation. Reload it before sending.',
    );
  }
  // llama.rn tokenization includes media placeholder positions in tokens.length,
  // including image/audio expansion; do not add a guessed image token count.
  const promptTokens = tokenized.tokens.length;
  const remainingTokens = contextLength - promptTokens - answerReserveTokens;
  return {
    promptTokens,
    contextLength,
    answerReserveTokens,
    remainingTokens,
    fits: remainingTokens >= 0,
  };
}

function fitError(
  budget: LocalContextBudget,
  base: boolean,
): LocalContextBudgetError {
  return new LocalContextBudgetError(
    `${base ? 'This conversation already needs' : 'The selected context needs'} ${budget.promptTokens} prompt tokens plus ${budget.answerReserveTokens} for a reply, but the loaded model has a ${budget.contextLength}-token window. ${base ? 'Start a new conversation, shorten the message or attachments, lower the reply limit, or load a larger context window.' : 'Use fewer sources, shorten the skill instructions, or load a larger context window.'}`,
    budget,
  );
}

/**
 * Reduces only the excerpt allowance supplied to the caller. History, selected
 * skill instructions and the user prompt are never silently dropped here.
 * buildCandidate must return the exact params and source snapshot later sent.
 */
export async function fitLocalWorkspaceContext<T>(input: {
  context: ContextTokenizer;
  baseParams: ApiCompletionParams;
  contextLength: number;
  maxContextChars?: number;
  answerReserveTokens?: number;
  assertCurrent?: () => void;
  buildCandidate: (
    maxContextChars: number,
  ) => Promise<{params: ApiCompletionParams; value: T}>;
}): Promise<{
  params: ApiCompletionParams;
  value: T;
  budget: LocalContextBudget;
  contextCharsBudget: number;
}> {
  const shared = {
    context: input.context,
    contextLength: input.contextLength,
    answerReserveTokens: input.answerReserveTokens,
    assertCurrent: input.assertCurrent,
  };
  const base = await measureLocalContext({...shared, params: input.baseParams});
  if (!base.fits) {
    throw fitError(base, true);
  }
  const requested = input.maxContextChars ?? 10000;
  if (!Number.isFinite(requested) || requested < 0) {
    throw new LocalContextBudgetError(
      'The selected context allowance is invalid. Choose fewer sources and try again.',
    );
  }
  let allowance = Math.min(20000, Math.floor(requested));
  let lastBudget = base;
  // At most ten candidate passes; 20,000 characters reaches zero within this
  // bound using halving with a final zero pass. Native counts, never a chars/token guess, decide fit.
  for (let attempt = 0; attempt < 10; attempt++) {
    input.assertCurrent?.();
    const candidate = await input.buildCandidate(allowance);
    input.assertCurrent?.();
    const budget = await measureLocalContext({
      ...shared,
      params: candidate.params,
    });
    if (budget.fits) {
      return {...candidate, budget, contextCharsBudget: allowance};
    }
    lastBudget = budget;
    if (allowance === 0) {
      break;
    }
    allowance = attempt === 8 ? 0 : Math.floor(allowance / 2);
  }
  throw fitError(lastBudget, false);
}
