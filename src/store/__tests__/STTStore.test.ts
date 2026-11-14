/**
 * STTStore tests — state machine, permission flows, backend selection,
 * and failure handling. The native engine / recorder / provider lookups
 * are injected deps, so no native module is exercised here.
 */
jest.mock('mobx-persist-store', () => ({
  makePersistable: jest.fn().mockReturnValue(Promise.resolve()),
}));

import {STTStore, type STTStoreDeps} from '../STTStore';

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
    engine: {
      isModelInstalled: jest.fn().mockResolvedValue(true),
      downloadModel: jest.fn().mockResolvedValue(undefined),
      deleteModel: jest.fn().mockResolvedValue(undefined),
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
  it('init derives model readiness from disk', async () => {
    const deps = makeDeps();
    const store = new STTStore(deps);
    await store.init();
    expect(store.modelState).toBe('ready');
    expect(deps.engine.isModelInstalled).toHaveBeenCalled();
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
});
