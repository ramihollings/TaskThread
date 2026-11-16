import {SPEECH_PACKS, speechPack, speechPackUrl} from '../speechPacks';
import {WhisperEngine} from '../whisperEngine';
it('selects immutable verified pack identities and distinct local files', () => {
  const engine = new WhisperEngine({
    fs: {DocumentDirectoryPath: '/docs'} as any,
  });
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
it('retains real Whisper segment times in milliseconds and rejects malformed times', async () => {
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
  engine.configure('base', 'es');
  await expect(
    engine.transcribeFileDetailed('/docs/audio.wav'),
  ).resolves.toEqual({
    text: 'Hello',
    segments: [{text: 'Hello', startMs: 250, endMs: 1500}],
  });
  expect(transcribe).toHaveBeenCalledWith(
    '/docs/audio.wav',
    expect.objectContaining({language: 'es'}),
  );
});

it('validates the selected multilingual pack against its own bytes and publisher hash', async () => {
  const pack = speechPack('base');
  const fs = {
    DocumentDirectoryPath: '/docs',
    exists: jest.fn(async () => true),
    stat: jest.fn(async () => ({size: pack.bytes})),
    hash: jest.fn(async () => pack.sha256),
  };
  const engine = new WhisperEngine({fs: fs as any});
  engine.configure('base');
  await expect(engine.isModelInstalled()).resolves.toBe(true);
  fs.hash.mockResolvedValue(speechPack('tiny.en').sha256);
  await expect(engine.isModelInstalled()).resolves.toBe(false);
});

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
