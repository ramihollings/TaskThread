import type {ApiCompletionParams} from '../../../utils/completionTypes';
import {
  fitLocalWorkspaceContext,
  LocalContextBudgetError,
  measureLocalContext,
  type ContextTokenizer,
} from '../contextBudget';

function tokenizer(tokens = 100) {
  return {
    getFormattedChat: jest.fn(async () => ({
      type: 'jinja',
      prompt: 'formatted with template and tools',
      has_media: false,
    })),
    tokenize: jest.fn(async () => ({
      tokens: new Array(tokens).fill(1),
      has_media: false,
      bitmap_hashes: [],
      chunk_pos: [],
      chunk_pos_media: [],
    })),
  } as unknown as ContextTokenizer;
}
const params = {
  messages: [
    {role: 'system', content: 'System instruction'},
    {role: 'user', content: 'Question'},
  ],
  n_predict: -1,
} as ApiCompletionParams;

it('counts the native formatted prompt with template/tools/reasoning options and keeps reply space', async () => {
  const context = tokenizer(1400);
  const settings: ApiCompletionParams = {
    ...params,
    chat_template: 'custom',
    jinja: true,
    tools: [
      {
        type: 'function',
        function: {
          name: 'search',
          parameters: {type: 'object', properties: {}},
        },
      },
    ],
    enable_thinking: false,
    reasoning_format: 'auto',
    chat_template_kwargs: {reasoning_effort: 'low'},
  };
  const result = await measureLocalContext({
    context,
    params: settings,
    contextLength: 2048,
  });
  expect(context.getFormattedChat).toHaveBeenCalledWith(
    settings.messages,
    'custom',
    expect.objectContaining({
      tools: settings.tools,
      jinja: true,
      enable_thinking: false,
      chat_template_kwargs: settings.chat_template_kwargs,
    }),
  );
  expect(context.tokenize).toHaveBeenCalledWith(
    'formatted with template and tools',
    {media_paths: undefined},
  );
  expect(result).toEqual({
    promptTokens: 1400,
    contextLength: 2048,
    answerReserveTokens: 256,
    remainingTokens: 392,
    fits: true,
  });
});

it('counts native media expansion using formatted media paths and does not guess from text length', async () => {
  const context = tokenizer(2000);
  (context.getFormattedChat as jest.Mock).mockResolvedValue({
    type: 'jinja',
    prompt: 'picture marker',
    has_media: true,
    media_paths: ['/private/image.jpg'],
  });
  const result = await measureLocalContext({
    context,
    params,
    contextLength: 2048,
  });
  expect(context.tokenize).toHaveBeenCalledWith('picture marker', {
    media_paths: ['/private/image.jpg'],
  });
  expect(result.fits).toBe(false);
});

it('reserves an explicit output limit in full and always keeps at least 128 tokens', async () => {
  const context = tokenizer(100);
  expect(
    (
      await measureLocalContext({
        context,
        params: {...params, n_predict: 1000},
        contextLength: 2048,
      })
    ).answerReserveTokens,
  ).toBe(1000);
  expect(
    (
      await measureLocalContext({
        context,
        params: {...params, n_predict: 1},
        contextLength: 2048,
      })
    ).answerReserveTokens,
  ).toBe(128);
});

it('refuses a full base history before collecting or altering any workspace context', async () => {
  const context = tokenizer(2000);
  const buildCandidate = jest.fn();
  await expect(
    fitLocalWorkspaceContext({
      context,
      baseParams: params,
      contextLength: 2048,
      buildCandidate,
    }),
  ).rejects.toThrow(/conversation already.*Start a new conversation/);
  expect(buildCandidate).not.toHaveBeenCalled();
});

it('shrinks automatic excerpts and returns exactly the admitted parameters and inspector snapshot', async () => {
  const context = tokenizer();
  (context.getFormattedChat as jest.Mock).mockImplementation(
    async (messages: Array<{content: string}>) => ({
      type: 'jinja',
      prompt: messages.map(message => message.content).join(''),
      has_media: false,
    }),
  );
  // Deliberately one token per Unicode character, not English chars/4.
  (context.tokenize as jest.Mock).mockImplementation(async (text: string) => ({
    tokens: Array.from(text).map(() => 1),
  }));
  const seen: number[] = [];
  const result = await fitLocalWorkspaceContext({
    context,
    baseParams: params,
    contextLength: 2048,
    maxContextChars: 8000,
    buildCandidate: async budget => {
      seen.push(budget);
      const excerpt = '語'.repeat(budget);
      return {
        params: {
          ...params,
          messages: [...params.messages!, {role: 'system', content: excerpt}],
        },
        value: {excerpts: [excerpt]},
      };
    },
  });
  expect(seen).toEqual([8000, 4000, 2000, 1000]);
  expect(result.budget.fits).toBe(true);
  expect(result.contextCharsBudget).toBe(1000);
  expect(result.params.messages!.slice(-1)[0].content).toBe(
    result.value.excerpts[0],
  );
});

it('does not shrink explicit instructions when candidate construction refuses them', async () => {
  const context = tokenizer();
  const buildCandidate = jest.fn(async () => {
    throw new Error('The selected skill cannot fit.');
  });
  await expect(
    fitLocalWorkspaceContext({
      context,
      baseParams: params,
      contextLength: 2048,
      buildCandidate,
    }),
  ).rejects.toThrow('skill cannot fit');
  expect(buildCandidate).toHaveBeenCalledTimes(1);
});

it('checks binding after awaited formatting and refuses stale context before tokenization', async () => {
  const context = tokenizer();
  let stale = false;
  (context.getFormattedChat as jest.Mock).mockImplementation(async () => {
    stale = true;
    return {type: 'jinja', prompt: 'old', has_media: false};
  });
  const assertCurrent = () => {
    if (stale) {
      throw new Error('Model changed');
    }
  };
  await expect(
    measureLocalContext({context, params, contextLength: 2048, assertCurrent}),
  ).rejects.toThrow('Model changed');
  expect(context.tokenize).not.toHaveBeenCalled();
});

it('rejects unknown windows and missing tokenizer results instead of reporting an empty prompt', async () => {
  const context = tokenizer();
  await expect(
    measureLocalContext({context, params, contextLength: NaN}),
  ).rejects.toBeInstanceOf(LocalContextBudgetError);
  (context.tokenize as jest.Mock).mockResolvedValue({});
  await expect(
    measureLocalContext({context, params, contextLength: 2048}),
  ).rejects.toThrow('could not measure');
});

it('supports raw prompts with explicit media paths in parity with native completion', async () => {
  const context = tokenizer(150);
  const result = await measureLocalContext({
    context,
    params: {prompt: 'raw', media_paths: ['/audio.wav']} as ApiCompletionParams,
    contextLength: 512,
  });
  expect(context.getFormattedChat).not.toHaveBeenCalled();
  expect(context.tokenize).toHaveBeenCalledWith('raw', {
    media_paths: ['/audio.wav'],
  });
  expect(result.answerReserveTokens).toBe(128);
});
