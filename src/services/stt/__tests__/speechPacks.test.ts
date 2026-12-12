import {SPEECH_PACKS, speechPack, speechPackUrl} from '../speechPacks';
import {WhisperEngine} from '../whisperEngine';
it('selects immutable verified pack identities and distinct local files', () => {
  const engine = new WhisperEngine({
    fs: {DocumentDirectoryPath: '/docs'} as any,
  });
  expect(engine.getModelPath()).toBe('/docs/stt/ggml-tiny.en.bin');
  expect(new Set(SPEECH_PACKS.map(p => p.filename)).size).toBe(
    SPEECH_PACKS.length,
  );
  for (const pack of SPEECH_PACKS) {
    expect(pack.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(speechPackUrl(pack)).toContain(
      '/5359861c739e955e79d9a303bcbc70fb988958b1/',
    );
    engine.configure(pack.id);
    expect(engine.getModelPath()).toBe(`/docs/stt/${pack.filename}`);
  }
  expect(() => speechPack('../../anything')).toThrow();
});
it.each([
  ['base', 'es'],
  ['small-q5_1', 'es'],
  ['small.en-q5_1', 'en'],
])(
  '%s respects language support and preserves segment timing',
  async (id, expectedLanguage) => {
    const transcribe = jest.fn(() => ({
      stop: jest.fn(),
      promise: Promise.resolve({
        result: ' Hello',
        segments: [
          {text: ' Hello', t0: 25, t1: 150},
          {text: 'bad', t0: -1, t1: 3},
        ],
      }),
    }));
    const engine = new WhisperEngine({
      fs: {DocumentDirectoryPath: '/docs'} as any,
      initWhisperFn: jest
        .fn()
        .mockResolvedValue({transcribe, release: jest.fn()}),
    });
    engine.configure(id, 'es');
    await expect(
      engine.transcribeFileDetailed('/docs/audio.wav'),
    ).resolves.toEqual({
      text: 'Hello',
      segments: [{text: 'Hello', startMs: 250, endMs: 1500}],
    });
    expect(transcribe).toHaveBeenCalledWith(
      '/docs/audio.wav',
      expect.objectContaining({language: expectedLanguage}),
    );
  },
);

it.each(['base', 'small-q5_1', 'small.en-q5_1'])(
  'checks %s against its own size and publisher hash',
  async id => {
    const pack = speechPack(id);
    const fs = {
      DocumentDirectoryPath: '/docs',
      exists: jest.fn(async () => true),
      stat: jest.fn(async () => ({size: pack.bytes})),
      hash: jest.fn(async () => pack.sha256),
    };
    const engine = new WhisperEngine({fs: fs as any});
    engine.configure(id);
    await expect(engine.isModelInstalled()).resolves.toBe(true);
    fs.hash.mockResolvedValue(speechPack('tiny.en').sha256);
    await expect(engine.isModelInstalled()).resolves.toBe(false);
  },
);

it('cannot switch pack identity while transcription owns its native context', async () => {
  let finish!: (result: any) => void;
  const engine = new WhisperEngine({
    fs: {DocumentDirectoryPath: '/docs'} as any,
    initWhisperFn: jest.fn().mockResolvedValue({
      transcribe: () => ({
        stop: jest.fn(),
        promise: new Promise(resolve => {
          finish = resolve;
        }),
      }),
      release: jest.fn(),
    }),
  });
  const task = engine.transcribeFileDetailed('/docs/audio.wav');
  expect(() => engine.configure('base')).toThrow('Finish');
  while (!finish) {
    await Promise.resolve();
  }
  finish({result: 'Hi', segments: []});
  await task;
  expect(() => engine.configure('base')).not.toThrow();
});
