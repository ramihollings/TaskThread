/**
 * STTStore tests — state machine, permission flows, backend selection,
 * and failure handling. The native engine / recorder / provider lookups
 * are injected deps, so no native module is exercised here.
 */
jest.mock('mobx-persist-store', () => ({
  makePersistable: jest.fn().mockReturnValue(Promise.resolve()),
}));

import {STTStore, type STTStoreDeps} from '../STTStore';
import {MicrophoneOwnership} from '../../services/meetings/microphoneOwnership';

const rationale = {
  title: 'Microphone access',
  message: 'To turn speech into text.',
  buttonPositive: 'Continue',
  buttonNegative: 'Cancel',
};

const cloudTarget = {
  serverId: 'server-1',
  remoteModelId: 'openai/whisper-1',
  serverName: 'OpenAI',
  isPlan: false,
  isOpenRouterAuto: false,
};

function makeDeps(overrides: Partial<STTStoreDeps> = {}): STTStoreDeps {
  return {
    microphone: new MicrophoneOwnership(),
    engine: {
      isModelInstalled: jest.fn().mockResolvedValue(true),
      downloadModel: jest.fn().mockResolvedValue(undefined),
      deleteModel: jest.fn().mockResolvedValue(undefined),
      cancelModelDownload: jest.fn(),
      startCapture: jest.fn().mockResolvedValue(undefined),
      stopAndTranscribe: jest.fn().mockResolvedValue('hello world'),
      cancelCapture: jest.fn().mockResolvedValue(undefined),
    } as any,
    cloudRecorder: {
      startRecorder: jest.fn(),
      stopRecorder: jest.fn(),
    },
    transcribeCloud: jest.fn().mockResolvedValue('cloud hello'),
    startCloudRecordingFn: jest.fn().mockResolvedValue('/docs/recording.m4a'),
    stopCloudRecordingFn: jest.fn().mockResolvedValue('/docs/recording.m4a'),
    getCloudTarget: jest.fn().mockReturnValue(undefined),
    getServerUrl: jest.fn().mockReturnValue('https://api.example.com/v1'),
    getApiKey: jest.fn().mockResolvedValue('sk-test'),
    requestPermission: jest.fn().mockResolvedValue('granted'),
    ...overrides,
  };
}

describe('STTStore', () => {
  it('does not take the microphone away from a meeting', async () => {
    const deps = makeDeps();
    const release = deps.microphone!.acquire('meeting');
    const store = new STTStore(deps);
    await store.init();
    await store.startListening(rationale);
    expect(store.error?.message).toContain('meeting');
    expect(deps.engine.startCapture).not.toHaveBeenCalled();
    release();
  });

  it.each(['on-device', 'cloud'] as const)(
    'does not cancel a meeting through stale %s state while permission is pending',
    async source => {
      const deps = makeDeps({
        getCloudTarget: jest.fn().mockReturnValue(cloudTarget),
      });
      const store = new STTStore(deps);
      await store.init();
      store.setSourcePreference(source);
      await store.startListening(rationale, store.cloudVoiceChoice);
      await store.stopListening();
      expect(store.source).toBe(source);
      jest.clearAllMocks();
      const releaseMeeting = deps.microphone!.acquire('meeting');
      let grantPermission!: (permission: 'granted') => void;
      (deps.requestPermission as jest.Mock).mockImplementationOnce(
        () =>
          new Promise(resolve => {
            grantPermission = resolve;
          }),
      );
      try {
        const starting = store.startListening(
          rationale,
          store.cloudVoiceChoice,
        );
        expect(store.state).toBe('requesting-permission');
        await store.cancelListening();
        expect(deps.engine.cancelCapture).not.toHaveBeenCalled();
        expect(deps.stopCloudRecordingFn).not.toHaveBeenCalled();
        expect(deps.microphone!.currentOwner).toBe('meeting');
        grantPermission('granted');
        await starting;
        expect(deps.engine.startCapture).not.toHaveBeenCalled();
        expect(deps.startCloudRecordingFn).not.toHaveBeenCalled();
        expect(store.state).toBe('idle');
      } finally {
        releaseMeeting();
      }
    },
  );

  it('waits for owned recorder startup before releasing its microphone and cancels only once', async () => {
    const deps = makeDeps();
    let finishStarting!: () => void;
    (deps.engine.startCapture as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          finishStarting = resolve;
        }),
    );
    const store = new STTStore(deps);
    await store.init();
    const starting = store.startListening(rationale);
    while (!(deps.engine.startCapture as jest.Mock).mock.calls.length) {
      await Promise.resolve();
    }
    const cancelling = store.cancelListening();
    await Promise.resolve();
    expect(deps.engine.cancelCapture).toHaveBeenCalledTimes(1);
    expect(deps.microphone!.currentOwner).toBe('dictation');
    finishStarting();
    await Promise.all([starting, cancelling]);
    expect(deps.engine.cancelCapture).toHaveBeenCalledTimes(1);
    expect(store.state).toBe('idle');
    const releaseMeeting = deps.microphone!.acquire('meeting');
    await Promise.resolve();
    expect(deps.engine.cancelCapture).toHaveBeenCalledTimes(1);
    expect(deps.microphone!.currentOwner).toBe('meeting');
    releaseMeeting();
  });

  it('shares repeated cancellation until the owned native stop settles', async () => {
    const deps = makeDeps();
    let finishCancellation!: () => void;
    (deps.engine.cancelCapture as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          finishCancellation = resolve;
        }),
    );
    const store = new STTStore(deps);
    await store.init();
    await store.startListening(rationale);
    const first = store.cancelListening();
    const second = store.cancelListening();
    while (!(deps.engine.cancelCapture as jest.Mock).mock.calls.length) {
      await Promise.resolve();
    }
    expect(deps.microphone!.currentOwner).toBe('dictation');
    expect(deps.engine.cancelCapture).toHaveBeenCalledTimes(1);
    finishCancellation();
    await Promise.all([first, second]);
    expect(deps.microphone!.currentOwner).toBeNull();
    expect(store.state).toBe('idle');
  });

  it('waits for an owned cloud recorder to start before stopping it', async () => {
    const deps = makeDeps({
      getCloudTarget: jest.fn().mockReturnValue(cloudTarget),
    });
    let finishStarting!: (path: string) => void;
    (deps.startCloudRecordingFn as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<string>(resolve => {
          finishStarting = resolve;
        }),
    );
    const store = new STTStore(deps);
    await store.init();
    store.setSourcePreference('cloud');
    const starting = store.startListening(rationale, store.cloudVoiceChoice);
    while (!(deps.startCloudRecordingFn as jest.Mock).mock.calls.length) {
      await Promise.resolve();
    }
    const cancelling = store.cancelListening();
    expect(deps.stopCloudRecordingFn).not.toHaveBeenCalled();
    expect(deps.microphone!.currentOwner).toBe('dictation');
    finishStarting('/docs/cloud.m4a');
    await Promise.all([starting, cancelling]);
    expect(deps.stopCloudRecordingFn).toHaveBeenCalledTimes(1);
    expect(deps.engine.cancelCapture).not.toHaveBeenCalled();
    expect(deps.microphone!.currentOwner).toBeNull();
  });

  it('waits for an already stopping cloud recorder without stopping it twice or uploading', async () => {
    const deps = makeDeps({
      getCloudTarget: jest.fn().mockReturnValue(cloudTarget),
    });
    let finishStopping!: (path: string) => void;
    (deps.stopCloudRecordingFn as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<string>(resolve => {
          finishStopping = resolve;
        }),
    );
    const store = new STTStore(deps);
    await store.init();
    store.setSourcePreference('cloud');
    await store.startListening(rationale, store.cloudVoiceChoice);
    const stopping = store.stopListening();
    const cancelling = store.cancelListening();
    expect(deps.stopCloudRecordingFn).toHaveBeenCalledTimes(1);
    expect(deps.microphone!.currentOwner).toBe('dictation');
    finishStopping('/docs/cloud.m4a');
    await Promise.all([stopping, cancelling]);
    expect(deps.stopCloudRecordingFn).toHaveBeenCalledTimes(1);
    expect(deps.transcribeCloud).not.toHaveBeenCalled();
    expect(deps.microphone!.currentOwner).toBeNull();
  });

  it('holds the dictation lease when transcription settles before native cancellation', async () => {
    const deps = makeDeps();
    let finishTranscription!: (text: string) => void;
    let finishCancellation!: () => void;
    (deps.engine.stopAndTranscribe as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<string>(resolve => {
          finishTranscription = resolve;
        }),
    );
    (deps.engine.cancelCapture as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          finishCancellation = resolve;
        }),
    );
    const store = new STTStore(deps);
    await store.init();
    await store.startListening(rationale);
    const stopping = store.stopListening();
    const cancelling = store.cancelListening();
    while (!(deps.engine.cancelCapture as jest.Mock).mock.calls.length) {
      await Promise.resolve();
    }
    finishTranscription('Stale dictation');
    await stopping;
    expect(deps.microphone!.currentOwner).toBe('dictation');
    expect(() => deps.microphone!.acquire('meeting')).toThrow('dictation');
    finishCancellation();
    await cancelling;
    expect(deps.microphone!.currentOwner).toBeNull();
    expect(store.lastTranscript).toBeNull();
  });

  it('waits for an interrupted transcription and never inserts its late text', async () => {
    let finish!: (text: string) => void;
    const deps = makeDeps();
    deps.engine.stopAndTranscribe = jest.fn(
      () =>
        new Promise(resolve => {
          finish = resolve;
        }),
    );
    const store = new STTStore(deps);
    await store.init();
    await store.startListening(rationale);
    const stopping = store.stopListening();
    const cancelling = store.cancelListening();
    expect(deps.microphone!.currentOwner).toBe('dictation');
    finish('Do not insert this');
    await Promise.all([stopping, cancelling]);
    expect(store.lastTranscript).toBeNull();
    expect(deps.microphone!.currentOwner).toBeNull();
  });
  it('init derives model readiness from disk', async () => {
    const deps = makeDeps();
    const store = new STTStore(deps);
    await store.init();
    expect(store.modelState).toBe('ready');
    expect(deps.engine.isModelInstalled).toHaveBeenCalled();
  });

  it('reuses a Whisper model installed by meeting transcription after dictation initialized', async () => {
    const deps = makeDeps();
    (deps.engine.isModelInstalled as jest.Mock)
      .mockResolvedValueOnce(false)
      .mockResolvedValue(true);
    const store = new STTStore(deps);
    await store.init();
    await store.startListening(rationale);
    expect(deps.engine.downloadModel).not.toHaveBeenCalled();
    expect(store.state).toBe('listening');
    await store.cancelListening();
  });

  it('permission denied ends in an error state, never recording', async () => {
    const deps = makeDeps({
      requestPermission: jest.fn().mockResolvedValue('denied'),
    });
    const store = new STTStore(deps);
    await store.init();
    await store.startListening(rationale);
    expect(store.state).toBe('error');
    expect(store.error?.kind).toBe('permission-denied');
    expect(deps.engine.startCapture).not.toHaveBeenCalled();
  });

  it('permission blocked (never ask again) is distinguished', async () => {
    const deps = makeDeps({
      requestPermission: jest.fn().mockResolvedValue('never-ask-again'),
    });
    const store = new STTStore(deps);
    await store.init();
    await store.startListening(rationale);
    expect(store.error?.kind).toBe('permission-blocked');
  });

  it('on-device happy path: listen, transcribe, transcript lands', async () => {
    const deps = makeDeps();
    const store = new STTStore(deps);
    await store.init();
    await store.startListening(rationale);
    expect(store.state).toBe('listening');
    expect(store.source).toBe('on-device');
    await store.stopListening();
    expect(store.state).toBe('idle');
    expect(store.lastTranscript).toBe('hello world');
    expect(store.transcriptNonce).toBe(1);
  });

  it('empty transcription is a no-speech error, not an empty message', async () => {
    const deps = makeDeps();
    (deps.engine.stopAndTranscribe as jest.Mock).mockResolvedValue('   ');
    const store = new STTStore(deps);
    await store.init();
    await store.startListening(rationale);
    await store.stopListening();
    expect(store.state).toBe('error');
    expect(store.error?.kind).toBe('no-speech');
    expect(store.lastTranscript).toBeNull();
  });

  it('transcription failure surfaces transcribe-failed', async () => {
    const deps = makeDeps();
    (deps.engine.stopAndTranscribe as jest.Mock).mockRejectedValue(
      new Error('whisper crashed'),
    );
    const store = new STTStore(deps);
    await store.init();
    await store.startListening(rationale);
    await store.stopListening();
    expect(store.state).toBe('error');
    expect(store.error?.kind).toBe('transcribe-failed');
  });

  it('missing model downloads on demand, then listens on-device', async () => {
    const deps = makeDeps();
    (deps.engine.isModelInstalled as jest.Mock).mockResolvedValue(false);
    const store = new STTStore(deps);
    await store.init();
    expect(store.modelState).toBe('not-installed');
    await store.startListening(rationale);
    expect(deps.engine.downloadModel).toHaveBeenCalled();
    expect(store.modelState).toBe('ready');
    expect(store.state).toBe('listening');
    expect(store.source).toBe('on-device');
  });

  it('failed local download never authorizes cloud capture or upload', async () => {
    const deps = makeDeps({
      getCloudTarget: jest.fn().mockReturnValue(cloudTarget),
    });
    (deps.engine.isModelInstalled as jest.Mock).mockResolvedValue(false);
    (deps.engine.downloadModel as jest.Mock).mockRejectedValue(
      new Error('Network request failed'),
    );
    const store = new STTStore(deps);
    await store.init();
    await store.startListening(rationale);
    expect(store.state).toBe('error');
    expect(deps.startCloudRecordingFn).not.toHaveBeenCalled();
    expect(deps.transcribeCloud).not.toHaveBeenCalled();
  });

  it('cloud preference alone does not authorize capture; disclosed choice pins provider', async () => {
    const deps = makeDeps({
      getCloudTarget: jest.fn().mockReturnValue(cloudTarget),
    });
    const store = new STTStore(deps);
    await store.init();
    store.setSourcePreference('cloud');
    await store.startListening(rationale);
    expect(deps.startCloudRecordingFn).not.toHaveBeenCalled();
    const choice = store.cloudVoiceChoice;
    expect(choice?.provider).toContain('OpenAI');
    await store.startListening(rationale, choice);
    expect(deps.startCloudRecordingFn).toHaveBeenCalledTimes(1);
    (deps.getServerUrl as jest.Mock).mockReturnValue(
      'https://different.example/v1',
    );
    await store.stopListening();
    expect(deps.transcribeCloud).not.toHaveBeenCalled();
  });

  it('explicit cloud choice transcribes; cancelling and retrying requires a new choice', async () => {
    const deps = makeDeps({
      getCloudTarget: jest.fn().mockReturnValue(cloudTarget),
    });
    const store = new STTStore(deps);
    await store.init();
    store.setSourcePreference('cloud');
    await store.startListening(rationale, store.cloudVoiceChoice);
    await store.cancelListening();
    expect(deps.transcribeCloud).not.toHaveBeenCalled();
    await store.startListening(rationale);
    expect(deps.startCloudRecordingFn).toHaveBeenCalledTimes(1);
    store.dismissError();
    await store.startListening(rationale, store.cloudVoiceChoice);
    await store.stopListening();
    expect(store.lastTranscript).toBe('cloud hello');
    expect(deps.transcribeCloud).toHaveBeenCalledWith('/docs/recording.m4a', {
      serverUrl: 'https://api.example.com/v1',
      apiKey: 'sk-test',
    });
  });

  it('failed download with no provider keeps the network error', async () => {
    const deps = makeDeps();
    (deps.engine.isModelInstalled as jest.Mock).mockResolvedValue(false);
    (deps.engine.downloadModel as jest.Mock).mockRejectedValue(
      new Error('Network request failed'),
    );
    const store = new STTStore(deps);
    await store.init();
    await store.startListening(rationale);
    expect(store.state).toBe('error');
    expect(store.error?.kind).toBe('no-network');
  });

  it('explicit on-device preference never falls back to cloud', async () => {
    const deps = makeDeps({
      getCloudTarget: jest.fn().mockReturnValue(cloudTarget),
    });
    (deps.engine.isModelInstalled as jest.Mock).mockResolvedValue(false);
    (deps.engine.downloadModel as jest.Mock).mockRejectedValue(
      new Error('HTTP 404'),
    );
    const store = new STTStore(deps);
    store.setSourcePreference('on-device');
    await store.init();
    await store.startListening(rationale);
    expect(store.state).toBe('error');
    expect(store.error?.kind).toBe('no-model');
    expect(deps.startCloudRecordingFn).not.toHaveBeenCalled();
  });

  it('explicit cloud preference with no provider is a no-provider error', async () => {
    const deps = makeDeps();
    const store = new STTStore(deps);
    store.setSourcePreference('cloud');
    await store.init();
    await store.startListening(rationale);
    expect(store.state).toBe('error');
    expect(store.error?.kind).toBe('no-provider');
    expect(deps.engine.startCapture).not.toHaveBeenCalled();
  });

  it('cancelListening discards audio without a transcript', async () => {
    const deps = makeDeps();
    const store = new STTStore(deps);
    await store.init();
    await store.startListening(rationale);
    await store.cancelListening();
    expect(store.state).toBe('idle');
    expect(store.lastTranscript).toBeNull();
    expect(deps.engine.cancelCapture).toHaveBeenCalled();
  });

  it('stopListening is a no-op when not listening', async () => {
    const deps = makeDeps();
    const store = new STTStore(deps);
    await store.stopListening();
    expect(deps.engine.stopAndTranscribe).not.toHaveBeenCalled();
  });

  it('dismissError returns to idle', async () => {
    const deps = makeDeps({
      requestPermission: jest.fn().mockResolvedValue('denied'),
    });
    const store = new STTStore(deps);
    await store.init();
    await store.startListening(rationale);
    expect(store.state).toBe('error');
    store.dismissError();
    expect(store.state).toBe('idle');
    expect(store.error).toBeNull();
  });

  it('publishes clamped audioAmplitude while listening and resets to 0 on stop, cancel, and error', async () => {
    let emitAmplitude: ((amp: number) => void) | undefined;
    const deps = makeDeps();
    (deps.engine.startCapture as jest.Mock).mockImplementation(
      async (_onAutoStop?: () => void, onAmplitude?: (amp: number) => void) => {
        emitAmplitude = onAmplitude;
      },
    );
    const store = new STTStore(deps);
    await store.init();
    expect(store.audioAmplitude).toBe(0);

    // On-device capture: updates while listening and clamps values.
    await store.startListening(rationale);
    expect(store.state).toBe('listening');
    emitAmplitude?.(0.65);
    expect(store.audioAmplitude).toBe(0.65);
    emitAmplitude?.(2.5);
    expect(store.audioAmplitude).toBe(1);
    emitAmplitude?.(-0.4);
    expect(store.audioAmplitude).toBe(0);
    emitAmplitude?.(Number.NaN);
    expect(store.audioAmplitude).toBe(0);
    emitAmplitude?.(0.42);
    expect(store.audioAmplitude).toBe(0.42);

    // Resets to 0 on stop and ignores late callbacks.
    await store.stopListening();
    expect(store.audioAmplitude).toBe(0);
    emitAmplitude?.(0.9);
    expect(store.audioAmplitude).toBe(0);

    // Resets to 0 on cancel.
    await store.startListening(rationale);
    emitAmplitude?.(0.75);
    expect(store.audioAmplitude).toBe(0.75);
    await store.cancelListening();
    expect(store.audioAmplitude).toBe(0);

    // Resets to 0 on capture error.
    (deps.engine.startCapture as jest.Mock).mockRejectedValueOnce(
      new Error('mic failed'),
    );
    await store.startListening(rationale);
    expect(store.state).toBe('error');
    expect(store.audioAmplitude).toBe(0);
  });
});

it('forces local voice even when cloud preference and consent were previously selected', async () => {
  const deps = makeDeps({
    getCloudTarget: jest.fn().mockReturnValue(cloudTarget),
  });
  const store = new STTStore(deps);
  await store.init();
  store.setSourcePreference('cloud');
  await store.startListening(rationale, undefined, {localOnly: true});
  expect(deps.engine.startCapture).toHaveBeenCalled();
  expect(deps.startCloudRecordingFn).not.toHaveBeenCalled();
  await store.cancelListening();
});
