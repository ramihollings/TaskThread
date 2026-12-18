import {ModelOrigin} from '../../../utils/types';
import type {Model} from '../../../utils/types';
import {
  resolveCloudTargetFromModels,
  resolveLocalTarget,
  isOpenRouterAutoModel,
} from '../cloudTier';

const remoteModel = (overrides: Partial<Model>): Model =>
  ({
    id: 'server-1/gpt-4o',
    name: 'gpt-4o',
    author: 'OpenAI',
    origin: ModelOrigin.REMOTE,
    isDownloaded: true,
    isLocal: false,
    size: 0,
    params: 0,
    downloadUrl: '',
    hfUrl: '',
    progress: 0,
    filename: '',
    defaultChatTemplate: {} as any,
    chatTemplate: {} as any,
    defaultStopWords: [],
    stopWords: [],
    defaultCompletionSettings: {} as any,
    completionSettings: {} as any,
    serverId: 'server-1',
    serverName: 'OpenAI',
    remoteModelId: 'gpt-4o',
    ...overrides,
  }) as Model;

const localModel = (id: string): Model =>
  remoteModel({
    id,
    name: id,
    origin: ModelOrigin.HF,
    serverId: undefined,
    serverName: undefined,
    remoteModelId: undefined,
  });

describe('resolveCloudTargetFromModels', () => {
  it('returns undefined when no cloud provider is connected', () => {
    expect(resolveCloudTargetFromModels([])).toBeUndefined();
  });

  it('returns the single configured cloud model', () => {
    const target = resolveCloudTargetFromModels([remoteModel({})]);
    expect(target).toEqual({
      serverId: 'server-1',
      remoteModelId: 'gpt-4o',
      serverName: 'OpenAI',
      isPlan: false,
      isOpenRouterAuto: false,
    });
  });

  it('respects OpenAI-first picker order when OpenRouter is also available', () => {
    const target = resolveCloudTargetFromModels([
      remoteModel({}),
      remoteModel({
        id: 'server-2/openrouter/auto',
        name: 'openrouter/auto',
        serverId: 'server-2',
        serverName: 'OpenRouter',
        remoteModelId: 'openrouter/auto',
      }),
    ]);
    expect(target?.remoteModelId).toBe('gpt-4o');
    expect(target?.isOpenRouterAuto).toBe(false);
  });

  it('prefers openrouter/auto-code when that is the selected preset', () => {
    const target = resolveCloudTargetFromModels([
      remoteModel({
        id: 'server-2/openrouter/auto-code',
        name: 'openrouter/auto-code',
        serverId: 'server-2',
        serverName: 'OpenRouter',
        remoteModelId: 'openrouter/auto-code',
      }),
    ]);
    expect(target?.remoteModelId).toBe('openrouter/auto-code');
  });

  it('prefers a connected ChatGPT plan before a paid API key', () => {
    const target = resolveCloudTargetFromModels([
      remoteModel({
        id: 'plan-chatgpt/gpt-5',
        serverId: 'plan-chatgpt',
        serverName: 'ChatGPT (your plan)',
        remoteModelId: 'gpt-5',
      }),
      remoteModel({}),
    ]);
    expect(target?.serverId).toBe('plan-chatgpt');
  });

  it('falls back to a plan model when it is the only cloud connected', () => {
    const target = resolveCloudTargetFromModels([
      remoteModel({
        id: 'plan-grok/grok-4',
        serverId: 'plan-grok',
        serverName: 'Grok (your plan)',
        remoteModelId: 'grok-4',
      }),
    ]);
    expect(target?.isPlan).toBe(true);
    expect(target?.remoteModelId).toBe('grok-4');
  });

  it('never invents a model id: it only returns configured models', () => {
    const target = resolveCloudTargetFromModels([
      remoteModel({remoteModelId: 'some-live-model-id'}),
    ]);
    expect(target?.remoteModelId).toBe('some-live-model-id');
  });
});

describe('isOpenRouterAutoModel', () => {
  it('matches the two OpenRouter auto presets and nothing else', () => {
    expect(isOpenRouterAutoModel('openrouter/auto')).toBe(true);
    expect(isOpenRouterAutoModel('openrouter/auto-code')).toBe(true);
    expect(isOpenRouterAutoModel('openai/gpt-4o')).toBe(false);
    expect(isOpenRouterAutoModel('anthropic/claude-sonnet-4')).toBe(false);
  });
});

describe('resolveLocalTarget', () => {
  it('returns undefined when no local model is downloaded', () => {
    expect(resolveLocalTarget([remoteModel({})])).toBeUndefined();
    expect(resolveLocalTarget([])).toBeUndefined();
  });

  it('prefers the last-used local model', () => {
    const models = [localModel('a/model-a'), localModel('b/model-b')];
    expect(resolveLocalTarget(models, 'b/model-b')?.id).toBe('b/model-b');
  });

  it('falls back to the first local model when last-used is gone', () => {
    const models = [localModel('a/model-a'), localModel('b/model-b')];
    expect(resolveLocalTarget(models, 'gone/model')?.id).toBe('a/model-a');
    expect(resolveLocalTarget(models)?.id).toBe('a/model-a');
  });

  it('ignores remote models when picking local', () => {
    const models = [remoteModel({}), localModel('a/model-a')];
    expect(resolveLocalTarget(models)?.id).toBe('a/model-a');
  });
});
