jest.mock('../WorkspaceStore', () => ({
  workspaceStore: {
    load: jest.fn(async () => {}),
    projectForResource: jest.fn(() => undefined),
    linkResource: jest.fn(async () => ({})),
  },
}));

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
      chatSessionStore.sessionNavigationRevision += 2;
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

it('retains timestamp provenance across chunks, edits and reloads', async () => {
  const f = fixture();
  (f.deps.normalize as jest.Mock).mockImplementation(
    async (_path, directory) => ({
      segments: [`${directory}/one.wav`, `${directory}/two.wav`],
      durationMs: 182000,
    }),
  );
  f.deps.engine.transcribeFileDetailed = jest.fn(async () => ({
    text: 'A thought',
    segments: [{text: 'A thought', startMs: 1000, endMs: 2000}],
  }));
  await f.store.importAudio({uri: '/input.wav', name: 'Review.wav'});
  expect(f.store.review.segments.map(s => s.startMs)).toEqual([1000, 181000]);
  f.store.addBookmark(181000, 'Decision');
  f.store.updateTranscript('Corrected thought');
  await f.store.saveTranscript();
  const id = f.store.selectedId!;
  await f.store.select(id);
  expect(f.store.review.edited).toBe(true);
  expect(f.store.review.bookmarks[0].positionMs).toBe(181000);
  expect(f.store.transcriptDraft).toBe('Corrected thought');
});

it('still opens saved text when timestamp metadata is damaged', async () => {
  const f = fixture();
  await f.store.importAudio({uri: '/input.wav', name: 'Review.wav'});
  await f.store.saveTranscript();
  jest
    .spyOn(f.repository, 'readReview')
    .mockRejectedValueOnce(new Error('Corrupt timings'));
  await f.store.select(f.store.selectedId!);
  expect(f.store.transcriptDraft).toBe('Meeting transcript');
  expect(f.store.notice).toContain('timestamps could not');
});

it('commits shared audio without normalizing or transcribing before explicit review', async () => {
  const f = fixture();
  const id = await f.store.importSharedAudio({
    uri: '/shared.wav',
    name: 'Shared.wav',
  });
  const capture = (await f.repository.list()).find(item => item.id === id);
  expect(capture?.originalPath).toContain('/original.wav');
  expect(f.deps.normalize).not.toHaveBeenCalled();
  expect(f.deps.engine.transcribeFile).not.toHaveBeenCalled();
  await f.store.retryTranscription();
  expect(f.deps.engine.transcribeFile).toHaveBeenCalled();
});
it('rejects unsuccessful shared intake and protects an existing unsaved draft', async () => {
  const f = fixture();
  f.store.updateTranscript('Unsaved');
  await expect(f.store.importSharedAudio({uri: '/shared.wav'})).rejects.toThrow(
    'Save',
  );
  f.store.dirty = false;
  (f.deps.copyImport as jest.Mock).mockRejectedValueOnce(
    new Error('Copy failed'),
  );
  await expect(f.store.importSharedAudio({uri: '/shared.wav'})).rejects.toThrow(
    'Copy failed',
  );
  expect(f.store.selected?.originalPath).toBeUndefined();
});

it('does not create a meeting chat after another conversation opens during project hydration', async () => {
  const {workspaceStore} =
    require('../WorkspaceStore') as typeof import('../WorkspaceStore');
  const previousRevision = chatSessionStore.sessionNavigationRevision;
  let ready!: () => void;
  const load = jest.spyOn(workspaceStore, 'load').mockImplementationOnce(
    () =>
      new Promise<void>(resolve => {
        ready = resolve;
      }),
  );
  const create = jest.spyOn(chatSessionStore, 'createNewSession');
  chatSessionStore.sessionNavigationRevision = 20;
  try {
    const opening = createMeetingRuntimeDeps().openChat('Meeting', 'Text', {
      id: 'capture',
      title: 'Meeting',
    });
    chatSessionStore.sessionNavigationRevision = 21;
    ready();
    await expect(opening).rejects.toThrow('conversation changed');
    expect(create).not.toHaveBeenCalled();
  } finally {
    load.mockRestore();
    create.mockRestore();
    chatSessionStore.sessionNavigationRevision = previousRevision;
  }
});
it('links a saved meeting chat to the source project and retains source identity', async () => {
  const {workspaceStore} =
    require('../WorkspaceStore') as typeof import('../WorkspaceStore');
  const previousRevision = chatSessionStore.sessionNavigationRevision;
  const previousId = chatSessionStore.activeSessionId;
  chatSessionStore.sessionNavigationRevision = 30;
  const load = jest.spyOn(workspaceStore, 'load').mockResolvedValue();
  const lookup = jest
    .spyOn(workspaceStore, 'projectForResource')
    .mockReturnValue({id: 'project'} as any);
  const link = jest
    .spyOn(workspaceStore, 'linkResource')
    .mockResolvedValue({} as any);
  const create = jest
    .spyOn(chatSessionStore, 'createNewSession')
    .mockImplementationOnce(async () => {
      chatSessionStore.activeSessionId = 'meeting-chat';
      chatSessionStore.sessionNavigationRevision += 2;
    });
  try {
    await createMeetingRuntimeDeps().openChat('Planning', 'Approved text', {
      id: 'capture',
      title: 'Planning',
    });
    expect(lookup).toHaveBeenCalledWith('meeting', 'capture');
    expect(link).toHaveBeenCalledWith('project', {
      kind: 'chat',
      id: 'meeting-chat',
      title: 'Planning',
    });
    expect(create).toHaveBeenCalledWith('Planning', [
      expect.objectContaining({
        text: 'Approved text',
        metadata: {
          meetingSource: {id: 'capture', title: 'Planning'},
          memoryScope: 'project:project',
        },
      }),
    ]);
  } finally {
    load.mockRestore();
    lookup.mockRestore();
    link.mockRestore();
    create.mockRestore();
    chatSessionStore.sessionNavigationRevision = previousRevision;
    chatSessionStore.activeSessionId = previousId;
  }
});

it('publishes meeting memory with its project scope in the original write', async () => {
  const f = fixture();
  f.deps.resolveMemoryScope = jest.fn(async () => 'project:private');
  await f.store.importAudio({uri: '/input.wav', name: 'Private meeting.wav'});
  await f.store.saveToMemory();
  expect(f.deps.addMemory).toHaveBeenCalledWith(
    expect.objectContaining({
      scope: 'project:private',
      content: 'Meeting transcript',
    }),
  );
});
it('does not save a meeting memory after cancellation during scope resolution', async () => {
  const f = fixture();
  let resolved!: (value: string) => void;
  f.deps.resolveMemoryScope = jest.fn(
    () =>
      new Promise(resolve => {
        resolved = resolve;
      }),
  );
  await f.store.importAudio({uri: '/input.wav', name: 'Private meeting.wav'});
  const saving = f.store.saveToMemory();
  const cancelling = f.store.cancel();
  resolved('project:private');
  await Promise.all([saving, cancelling]);
  expect(f.deps.addMemory).not.toHaveBeenCalled();
});
