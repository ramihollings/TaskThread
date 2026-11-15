import {
  MeetingStore,
  createMeetingRuntimeDeps,
  type MeetingStoreDeps,
} from '../MeetingStore';
import {chatSessionStore, modelStore} from '..';
import {inferenceOwnership} from '../../services/inferenceOwnership';
import {MeetingRepository} from '../../services/meetings/meetingFiles';

function fixture() {
  const values = new Map<string, string>();
  const fs = {
    mkdir: async () => {},
    exists: async () => true,
    writeFile: async (path: string, value: string) => {
      values.set(path, value);
    },
    readFile: async (path: string) => values.get(path) ?? '',
    unlink: async () => {},
  };
  const repository = new MeetingRepository({
    root: '/meetings',
    fs,
    storage: {
      getItem: async key => values.get(key) ?? null,
      setItem: async (key, value) => {
        values.set(key, value);
      },
    },
  });
  const deps: MeetingStoreDeps = {
    repository,
    recorder: {
      start: jest.fn(async () => {}),
      stop: jest.fn(async () => ({segments: [], durationMs: 1000})),
      cancel: jest.fn(async () => {}),
    },
    engine: {
      isModelInstalled: jest.fn(async () => true),
      downloadModel: jest.fn(async () => {}),
      cancelModelDownload: jest.fn(),
      transcribeFile: jest.fn(async () => 'Meeting transcript'),
    },
    requestPermission: jest.fn(async () => 'granted' as const),
    copyImport: jest.fn(
      async (_file, capture) => `${capture.directory}/original.wav`,
    ),
    normalize: jest.fn(async (_path, directory) => ({
      segments: [`${directory}/segment.wav`],
      durationMs: 1000,
    })),
    cancelNormalize: jest.fn(async () => {}),
    summaryRuntime: {resolve: () => undefined, acquire: () => () => {}},
    stopSpeaking: jest.fn(async () => {}),
    addMemory: jest.fn(async () => {}),
    openChat: jest.fn(async () => {}),
  };
  return {store: new MeetingStore(deps), deps, repository};
}

it('retains imported audio for retry and leaves transcript editable until explicit save', async () => {
  const f = fixture();
  await f.store.importAudio({
    uri: 'file:///input.wav',
    name: 'Weekly.wav',
    size: 100,
  });
  expect(f.store.transcriptDraft).toBe('Meeting transcript');
  let saved = (await f.repository.list())[0];
  expect(saved.audioPaths).toHaveLength(1);
  expect(saved.transcriptPath).toBeUndefined();
  f.store.updateTranscript('Corrected transcript');
  await f.store.saveTranscript();
  saved = (await f.repository.list())[0];
  expect(await f.repository.readTranscript(saved.id)).toBe(
    'Corrected transcript',
  );
  expect(f.deps.addMemory).not.toHaveBeenCalled();
});

it('keeps recoverable files after transcription failure and can retry them', async () => {
  const f = fixture();
  (f.deps.engine.transcribeFile as jest.Mock).mockRejectedValueOnce(
    new Error('Whisper unavailable'),
  );
  await f.store.importAudio({uri: '/input.wav', name: 'Review.wav'});
  expect(f.store.state).toBe('error');
  expect((await f.repository.list())[0].audioPaths).toHaveLength(1);
  await f.store.retryTranscription();
  expect(f.store.transcriptDraft).toBe('Meeting transcript');
});

it('ignores a cancelled native result and waits for cleanup before accepting a new job', async () => {
  const f = fixture();
  let resolve!: (value: string) => void;
  (f.deps.engine.transcribeFile as jest.Mock).mockImplementationOnce(
    () =>
      new Promise(r => {
        resolve = r;
      }),
  );
  const importing = f.store.importAudio({
    uri: '/input.wav',
    name: 'Review.wav',
  });
  while (f.store.state !== 'transcribing') {
    await Promise.resolve();
  }
  await Promise.resolve();
  const cancelling = f.store.cancel();
  expect(f.store.state).toBe('cancelling');
  resolve('Unwanted late transcript');
  await Promise.all([importing, cancelling]);
  expect(f.store.state).toBe('idle');
  expect(f.store.transcriptDraft).toBe('');
});

it('stops foreground recording on background without starting transcription', async () => {
  const f = fixture();
  await f.store.startRecording();
  const directory = f.store.selected!.directory;
  (f.deps.recorder.stop as jest.Mock).mockResolvedValueOnce({
    segments: [`${directory}/one.wav`],
    durationMs: 1500,
  });
  await f.store.stopRecording(
    false,
    'Recording stopped when the app left the foreground.',
  );
  expect(f.store.state).toBe('idle');
  expect(f.store.selected?.audioPaths).toHaveLength(1);
  expect(f.deps.engine.transcribeFile).not.toHaveBeenCalled();
});

it('writes Memory only through the explicit save action', async () => {
  const f = fixture();
  await f.store.importAudio({uri: '/input.wav', name: 'Review.wav'});
  await f.store.saveTranscript();
  expect(f.deps.addMemory).not.toHaveBeenCalled();
  await f.store.saveToMemory();
  expect(f.deps.addMemory).toHaveBeenCalledWith(
    expect.objectContaining({
      kind: 'page',
      content: 'Meeting transcript',
      pinnedToIndex: false,
    }),
  );
});

it('permission denial never creates a capture or opens the microphone', async () => {
  const f = fixture();
  (f.deps.requestPermission as jest.Mock).mockResolvedValueOnce('denied');
  await f.store.startRecording();
  expect(f.store.error).toContain('permission');
  expect(await f.repository.list()).toHaveLength(0);
  expect(f.deps.recorder.start).not.toHaveBeenCalled();
});

it('does not start recording when its post-create metadata refresh fails', async () => {
  const f = fixture();
  jest
    .spyOn(f.repository, 'list')
    .mockRejectedValueOnce(new Error('Storage unavailable'));
  await f.store.startRecording();
  expect(f.store.state).toBe('error');
  expect(f.store.error).toContain('Storage unavailable');
  expect(f.deps.recorder.start).not.toHaveBeenCalled();
});

it('never opens the microphone if permission returns after the app backgrounds', async () => {
  const f = fixture();
  let foreground = true;
  f.deps.isForeground = () => foreground;
  let grant!: () => void;
  (f.deps.requestPermission as jest.Mock).mockImplementationOnce(
    () =>
      new Promise(resolve => {
        grant = () => resolve('granted');
      }),
  );
  const starting = f.store.startRecording();
  foreground = false;
  grant();
  await starting;
  expect(f.deps.recorder.start).not.toHaveBeenCalled();
  expect(f.store.error).toContain('foreground');
});

it('keeps cancellation busy until native import cleanup has settled', async () => {
  const f = fixture();
  let rejectNormalization!: (error: Error) => void;
  let finishCleanup!: () => void;
  (f.deps.normalize as jest.Mock).mockImplementationOnce(
    () =>
      new Promise((_resolve, reject) => {
        rejectNormalization = reject;
      }),
  );
  (f.deps.cancelNormalize as jest.Mock).mockImplementationOnce(
    () =>
      new Promise<void>(resolve => {
        finishCleanup = resolve;
      }),
  );
  const importing = f.store.importAudio({
    uri: '/input.wav',
    name: 'Review.wav',
  });
  while (!(f.deps.normalize as jest.Mock).mock.calls.length) {
    await Promise.resolve();
  }
  const cancelling = f.store.cancel();
  rejectNormalization(new Error('Native cancellation'));
  await Promise.resolve();
  await Promise.resolve();
  expect(f.store.state).toBe('cancelling');
  await f.store.startRecording();
  expect(f.deps.recorder.start).not.toHaveBeenCalled();
  finishCleanup();
  await Promise.all([importing, cancelling]);
  expect(f.store.state).toBe('idle');
});

it('clears a stale summary when the transcript is corrected', async () => {
  const f = fixture();
  await f.store.importAudio({uri: '/input.wav', name: 'Review.wav'});
  f.store.updateSummary('Earlier summary');
  f.store.updateTranscript('Corrected transcript');
  expect(f.store.summaryDraft).toBe('');
});

it('reserves chat ownership until opening captured text has finished creating its session', async () => {
  let finish!: () => void;
  const pending = new Promise<void>(resolve => {
    finish = resolve;
  });
  const before = chatSessionStore.activeSessionId;
  const oldGenerating = chatSessionStore.isGenerating;
  const oldInferencing = modelStore.inferencing;
  chatSessionStore.isGenerating = false;
  modelStore.inferencing = false;
  const create = jest
    .spyOn(chatSessionStore, 'createNewSession')
    .mockImplementationOnce(async () => {
      await pending;
      chatSessionStore.activeSessionId = 'new-capture-chat';
    });
  try {
    const opening = createMeetingRuntimeDeps().openChat(
      'Review',
      'Meeting text',
    );
    expect(inferenceOwnership.currentOwner).toBe('chat');
    expect(() => inferenceOwnership.acquire('pattern', () => false)).toThrow(
      'already running',
    );
    finish();
    await opening;
    expect(inferenceOwnership.currentOwner).toBeNull();
  } finally {
    finish();
    create.mockRestore();
    chatSessionStore.activeSessionId = before;
    chatSessionStore.isGenerating = oldGenerating;
    modelStore.inferencing = oldInferencing;
  }
});
