/**
 * Voice-input (speech-to-text) store.
 *
 * Owns the `SttState` machine, the on-device Whisper model lifecycle, and
 * the on-device-vs-cloud backend choice. It does NOT own the reply: a
 * finished transcription is exposed as `lastTranscript` (with a
 * `transcriptNonce` so the input can react even to a repeated phrase),
 * the chat input puts that text in the box for the user to edit, and
 * sending goes through the ordinary `onSendPress` path — so the reply is
 * auto-spoken by the existing TTS auto-speak path when enabled.
 *
 * Source preference is persisted; everything else (state, model
 * readiness, transcript) is runtime-only. The model file on disk is the
 * source of truth for `modelState`.
 */
import {makeAutoObservable, runInAction} from 'mobx';
import {makePersistable} from 'mobx-persist-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  requestMicPermission,
  resolveSttSource,
  startCloudRecording,
  stopCloudRecording,
  transcribeCloudAudio,
  whisperEngine,
  type CloudRecorder,
  type MicPermissionRationale,
  type SttError,
  type SttErrorKind,
  type SttSource,
  type SttSourcePreference,
  type SttState,
  type WhisperEngine,
  type WhisperModelState,
} from '../services/stt';
import {stopMeetingPlayback} from '../services/meetings/playback';
import {speechPack, SPEECH_LANGUAGES} from '../services/stt/speechPacks';
import {isContentNetworkAllowed} from '../services/privacy/contentPolicy';
import {resolveCloudTargetFromModels} from '../services/router/cloudTier';
import type {CloudTarget} from '../services/router/types';
// NOTE: the stores come from the barrel ('.'), NOT direct module imports.
// The real ModelStore's constructor fires initializeStore() (GPU check,
// native calls), and Jest's global setup mocks this barrel — a direct
// './ModelStore' import would bypass that mock and load (and construct)
// the real ModelStore in every suite whose graph touches this store,
// crashing suites that locally mock react-native-device-info without
// isEmulator. In production the barrel is already evaluated by the time
// this store is imported, so the indirection costs nothing.
import {modelStore, serverStore} from '.';
import {
  microphoneOwnership,
  type MicrophoneOwnership,
} from '../services/meetings/microphoneOwnership';

export interface STTStoreDeps {
  microphone?: MicrophoneOwnership;
  engine: WhisperEngine;
  /** Undefined → cloudStt resolves the real recorder lazily. */
  cloudRecorder?: CloudRecorder;
  transcribeCloud: typeof transcribeCloudAudio;
  startCloudRecordingFn: typeof startCloudRecording;
  stopCloudRecordingFn: typeof stopCloudRecording;
  getCloudTarget: () => CloudTarget | undefined;
  getServerUrl: (serverId: string) => string | undefined;
  getApiKey: (serverId: string) => Promise<string | undefined>;
  requestPermission: typeof requestMicPermission;
}

const defaultDeps = (): STTStoreDeps => ({
  engine: whisperEngine,
  cloudRecorder: undefined,
  transcribeCloud: transcribeCloudAudio,
  startCloudRecordingFn: startCloudRecording,
  stopCloudRecordingFn: stopCloudRecording,
  getCloudTarget: () =>
    resolveCloudTargetFromModels(modelStore.remoteModels ?? []),
  getServerUrl: serverId =>
    serverStore.servers.find(s => s.id === serverId)?.url,
  getApiKey: serverId => serverStore.getApiKey(serverId),
  requestPermission: requestMicPermission,
});

function toSttError(kind: SttErrorKind, message: string): SttError {
  return {kind, message};
}

function isNetworkError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /network|fetch|timed out|timeout|econn|enotfound/i.test(message);
}

export interface CloudVoiceChoice {
  serverId: string;
  serverUrl: string;
  provider: string;
}

export class STTStore {
  state: SttState = 'idle';
  source: SttSource | null = null;
  error: SttError | null = null;
  /** Live normalized voice input amplitude in [0, 1] while listening. */
  audioAmplitude = 0;
  /** Latest finished transcription, for the chat input to pick up. */
  lastTranscript: string | null = null;
  /** Increments on every finished transcription (even a repeated phrase). */
  transcriptNonce = 0;
  modelState: WhisperModelState = 'unknown';
  /** 0..1 while the Whisper model is downloading. */
  modelProgress = 0;
  /** Persisted backend preference. `auto` prefers on-device Whisper. */
  sourcePreference: SttSourcePreference = 'auto';
  selectedPackId = 'tiny.en';
  speechLanguage = 'auto';
  private persistence: Promise<unknown> | undefined;

  private readonly deps: STTStoreDeps;
  private initialized = false;
  private initialization: Promise<void> | null = null;
  private downloadGeneration = 0;
  private captureCloudChoice: CloudVoiceChoice | null = null;
  private captureGeneration = 0;
  private releaseMicrophone: (() => void) | null = null;
  private pendingTranscription: Promise<string> | null = null;
  private pendingCaptureStart: Promise<unknown> | null = null;
  private pendingCancellation: Promise<void> | null = null;

  constructor(deps: STTStoreDeps = defaultDeps()) {
    this.deps = deps;
    makeAutoObservable(
      this,
      // `deps` is an injected, non-observable collaborator, not state.
      {deps: false, persistence: false, initialization: false} as Parameters<
        typeof makeAutoObservable
      >[1],
      {autoBind: true},
    );
    this.persistence = makePersistable(this, {
      name: 'STTStore',
      properties: ['sourcePreference', 'selectedPackId', 'speechLanguage'],
      storage: AsyncStorage,
    });
  }

  /** Idempotent: checks whether the Whisper model is already on disk. */
  init(): Promise<void> {
    if (this.initialization) {
      return this.initialization;
    }
    if (this.initialized) {
      return Promise.resolve();
    }
    const task = (async () => {
      await this.persistence;
      let id = this.selectedPackId;
      let language = this.speechLanguage;
      try {
        speechPack(id);
      } catch {
        id = 'tiny.en';
      }
      if (!SPEECH_LANGUAGES.some(item => item.id === language)) {
        language = 'auto';
      }
      this.deps.engine.configure?.(id, language);
      const installed = await this.deps.engine.isModelInstalled();
      runInAction(() => {
        this.selectedPackId = id;
        this.speechLanguage = language;
        this.modelState = installed ? 'ready' : 'not-installed';
        this.initialized = true;
      });
    })().finally(() => {
      this.initialization = null;
    });
    this.initialization = task;
    return task;
  }

  async refreshModelState(): Promise<boolean> {
    await this.init();
    const id = this.selectedPackId;
    const installed = await this.deps.engine.isModelInstalled();
    if (id === this.selectedPackId) {
      runInAction(() => {
        this.modelState = installed ? 'ready' : 'not-installed';
      });
    }
    return installed;
  }

  async selectSpeechPack(
    id: string,
    language = this.speechLanguage,
  ): Promise<void> {
    if (!this.initialized) {
      await this.init();
    }
    if (
      this.isBusy ||
      (this.deps.microphone ?? microphoneOwnership).currentOwner
    ) {
      throw new Error(
        'Finish recording or transcription before changing the speech pack.',
      );
    }
    speechPack(id);
    if (!SPEECH_LANGUAGES.some(item => item.id === language)) {
      throw new Error('Choose a supported language.');
    }
    this.deps.engine.configure(id, language);
    this.selectedPackId = id;
    this.speechLanguage = language;
    this.modelState = 'unknown';
    this.state = 'requesting-permission';
    try {
      const installed = await this.deps.engine.isModelInstalled();
      runInAction(() => {
        this.modelState = installed ? 'ready' : 'not-installed';
      });
    } finally {
      runInAction(() => {
        this.state = 'idle';
      });
    }
  }

  async removeSelectedSpeechPack(): Promise<void> {
    await this.init();
    if (
      this.isBusy ||
      (this.deps.microphone ?? microphoneOwnership).currentOwner
    ) {
      throw new Error('Finish the speech operation before removing its pack.');
    }
    this.state = 'requesting-permission';
    try {
      await this.deps.engine.deleteModel();
      runInAction(() => {
        this.modelState = 'not-installed';
        this.modelProgress = 0;
      });
    } finally {
      runInAction(() => {
        this.state = 'idle';
      });
    }
  }

  get isListening(): boolean {
    return this.state === 'listening';
  }

  get isBusy(): boolean {
    return (
      this.pendingCancellation !== null ||
      this.state === 'requesting-permission' ||
      this.state === 'downloading-model' ||
      this.state === 'listening' ||
      this.state === 'transcribing'
    );
  }

  setSourcePreference(preference: SttSourcePreference): void {
    this.sourcePreference = preference;
  }

  /** Disclosure snapshot: consent is valid only for this configured endpoint. */
  get cloudVoiceChoice(): CloudVoiceChoice | undefined {
    const target = this.deps.getCloudTarget();
    const serverUrl = target && this.deps.getServerUrl(target.serverId);
    return target && serverUrl
      ? {serverId: target.serverId, serverUrl, provider: target.serverName}
      : undefined;
  }

  dismissError(): void {
    if (this.state === 'error') {
      this.state = 'idle';
    }
    this.error = null;
  }

  clearTranscript(): void {
    this.lastTranscript = null;
  }

  /**
   * Download the on-device Whisper model on demand, with progress. The
   * generation guard means a cancelled download never flips state back
   * after the user has moved on — the partial file is deleted instead.
   */
  async ensureModelDownload(): Promise<boolean> {
    if (!this.initialized) {
      await this.init();
    }
    if (this.modelState === 'ready') {
      return true;
    }
    const generation = ++this.downloadGeneration;
    runInAction(() => {
      this.state = 'downloading-model';
      this.modelState = 'downloading';
      this.modelProgress = 0;
      this.error = null;
    });
    try {
      const installed = await this.deps.engine.isModelInstalled();
      if (generation !== this.downloadGeneration) {
        return false;
      }
      if (installed) {
        runInAction(() => {
          this.modelState = 'ready';
          this.modelProgress = 1;
          this.state = 'idle';
        });
        return true;
      }
      await this.deps.engine.downloadModel(progress => {
        if (generation !== this.downloadGeneration) {
          return;
        }
        runInAction(() => {
          this.modelProgress = progress;
        });
      });
      if (generation !== this.downloadGeneration) {
        return false;
      }
      runInAction(() => {
        this.modelState = 'ready';
        this.modelProgress = 1;
        this.state = 'idle';
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      runInAction(() => {
        if (generation === this.downloadGeneration) {
          this.modelState = 'error';
          this.state = 'error';
          this.error = toSttError(
            isNetworkError(err) ? 'no-network' : 'no-model',
            message,
          );
        }
      });
      return false;
    }
  }

  /** Cancel an in-flight model download; the partial file is deleted. */
  cancelModelDownload(): void {
    this.downloadGeneration++;
    this.captureGeneration++;
    this.deps.engine.cancelModelDownload();
    if (this.state === 'downloading-model') {
      this.state = 'idle';
      this.modelState = 'not-installed';
      this.modelProgress = 0;
    }
  }

  private handleAmplitude(generation: number, amplitude: number): void {
    if (generation !== this.captureGeneration || this.state !== 'listening') {
      return;
    }
    const clamped = Number.isFinite(amplitude)
      ? Math.max(0, Math.min(1, amplitude))
      : 0;
    runInAction(() => {
      this.audioAmplitude = clamped;
    });
  }

  /**
   * Start a voice capture: mic permission first, then backend selection,
   * then recording. When the model is missing and the preference allows
   * on-device, the model downloads first (with progress UI) and capture
   * starts automatically afterwards.
   */
  async startListening(
    rationale: MicPermissionRationale,
    cloudConsent?: CloudVoiceChoice,
    options: {localOnly?: boolean} = {},
  ): Promise<void> {
    if (this.isBusy) {
      return;
    }
    const generation = ++this.captureGeneration;
    runInAction(() => {
      this.state = 'requesting-permission';
      this.source = null;
      this.captureCloudChoice = null;
      this.error = null;
      this.audioAmplitude = 0;
    });
    if (!this.initialized) {
      try {
        await this.init();
      } catch (error) {
        runInAction(() => {
          this.state = 'error';
          this.error = toSttError('init-failed', String(error));
        });
        return;
      }
    }
    if (generation !== this.captureGeneration) {
      return;
    }
    const permission = await this.deps.requestPermission(rationale);
    if (generation !== this.captureGeneration) {
      return;
    }
    if (permission !== 'granted') {
      runInAction(() => {
        this.state = 'error';
        this.error = toSttError(
          permission === 'never-ask-again'
            ? 'permission-blocked'
            : 'permission-denied',
          `Microphone permission ${permission}`,
        );
      });
      return;
    }

    // A failed local download preserves the error and offers an explicit retry.
    const preference =
      options.localOnly || !isContentNetworkAllowed()
        ? 'on-device'
        : this.sourcePreference;
    const cloudTarget = this.deps.getCloudTarget();
    if (preference !== 'cloud' && this.modelState !== 'ready') {
      if (!(await this.ensureModelDownload())) {
        return;
      }
    }
    if (generation !== this.captureGeneration) {
      return;
    }
    const resolution = resolveSttSource({
      preference,
      modelReady: this.modelState === 'ready',
      cloudTarget,
    });
    if (!resolution.source) {
      // Hoisted out of the runInAction closure: narrowing on the
      // reassigned `resolution` does not survive into closures.
      const reason = resolution.reason;
      runInAction(() => {
        this.state = 'error';
        this.error = toSttError(
          reason === 'no-provider' ? 'no-provider' : 'no-model',
          `No transcription backend available (${reason})`,
        );
      });
      return;
    }

    const source = resolution.source;
    const choice = this.cloudVoiceChoice;
    if (
      source === 'cloud' &&
      (!cloudConsent ||
        !choice ||
        cloudConsent.serverId !== choice.serverId ||
        cloudConsent.serverUrl !== choice.serverUrl ||
        cloudConsent.provider !== choice.provider)
    ) {
      runInAction(() => {
        this.state = 'error';
        this.error = toSttError(
          'cloud-consent-required',
          'Choose cloud voice before recording audio.',
        );
      });
      return;
    }
    this.captureCloudChoice = source === 'cloud' ? {...choice!} : null;
    let releaseMicrophone: (() => void) | null = null;
    try {
      runInAction(() => {
        this.state = 'requesting-permission';
      });
      await stopMeetingPlayback();
      if (generation !== this.captureGeneration) {
        return;
      }
      releaseMicrophone = (this.deps.microphone ?? microphoneOwnership).acquire(
        'dictation',
      );
      this.releaseMicrophone = releaseMicrophone;
      this.source = source;
      const onAmplitude = (amplitude: number) => {
        this.handleAmplitude(generation, amplitude);
      };
      const starting =
        source === 'on-device'
          ? this.deps.engine.startCapture(() => {
              this.stopListening();
            }, onAmplitude)
          : this.deps.startCloudRecordingFn({
              recorder: this.deps.cloudRecorder,
              onAmplitude,
            });
      this.pendingCaptureStart = starting;
      try {
        await starting;
      } finally {
        if (this.pendingCaptureStart === starting) {
          this.pendingCaptureStart = null;
        }
      }
      if (generation !== this.captureGeneration) {
        // cancelListening owns cleanup and keeps the lease until startup/stop settle.
        return;
      }
      runInAction(() => {
        this.source = source;
        this.state = 'listening';
      });
    } catch (err) {
      if (!this.pendingCancellation) {
        releaseMicrophone?.();
        if (this.releaseMicrophone === releaseMicrophone) {
          this.releaseMicrophone = null;
        }
      }
      if (generation !== this.captureGeneration) {
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      runInAction(() => {
        this.state = 'error';
        this.audioAmplitude = 0;
        this.error = toSttError('init-failed', message);
      });
    }
  }

  /**
   * Stop capture and transcribe. On success the text lands in
   * `lastTranscript` for the chat input; on failure the state is `error`
   * with a machine-readable kind. Never throws.
   */
  async stopListening(): Promise<void> {
    if (this.state !== 'listening' || !this.source) {
      return;
    }
    const source = this.source;
    const generation = this.captureGeneration;
    const releaseMicrophone = this.releaseMicrophone;
    runInAction(() => {
      this.state = 'transcribing';
      this.audioAmplitude = 0;
    });
    try {
      let text: string;
      if (source === 'on-device') {
        this.pendingTranscription = this.deps.engine.stopAndTranscribe();
        text = await this.pendingTranscription;
      } else {
        this.pendingTranscription = this.deps.stopCloudRecordingFn({
          recorder: this.deps.cloudRecorder,
        });
        const fileUri = await this.pendingTranscription;
        const choice = this.captureCloudChoice;
        const current = this.cloudVoiceChoice;
        if (
          !choice ||
          !current ||
          choice.serverId !== current.serverId ||
          choice.serverUrl !== current.serverUrl ||
          choice.provider !== current.provider
        ) {
          throw new Error(
            'Cloud provider changed during recording; choose voice source again',
          );
        }
        const serverUrl = choice.serverUrl;
        const apiKey = await this.deps.getApiKey(choice.serverId);
        if (generation !== this.captureGeneration) {
          return;
        }
        this.pendingTranscription = this.deps.transcribeCloud(fileUri, {
          serverUrl,
          apiKey,
        });
        text = await this.pendingTranscription;
      }
      if (generation !== this.captureGeneration) {
        return;
      }
      if (!text.trim()) {
        runInAction(() => {
          this.state = 'error';
          this.error = toSttError(
            'no-speech',
            'No speech detected in the recording',
          );
        });
        return;
      }
      runInAction(() => {
        this.lastTranscript = text;
        this.transcriptNonce++;
        this.state = 'idle';
      });
    } catch (err) {
      if (generation !== this.captureGeneration) {
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      runInAction(() => {
        this.state = 'error';
        this.error = toSttError(
          isNetworkError(err) ? 'no-network' : 'transcribe-failed',
          message,
        );
      });
    } finally {
      // Cancellation may still be unwinding native state after the result settles.
      if (!this.pendingCancellation) {
        releaseMicrophone?.();
        if (this.releaseMicrophone === releaseMicrophone) {
          this.releaseMicrophone = null;
        }
      }
      this.pendingTranscription = null;
    }
  }

  /** Stop only the dictation that owns this store's microphone lease. */
  cancelListening(): Promise<void> {
    if (this.pendingCancellation) {
      return this.pendingCancellation;
    }
    if (this.state === 'downloading-model') {
      this.cancelModelDownload();
      return Promise.resolve();
    }
    if (!this.isBusy) {
      return Promise.resolve();
    }
    this.captureGeneration++;
    const releaseMicrophone = this.releaseMicrophone;
    // `source` also describes the previous finished dictation; it is not ownership.
    const source = releaseMicrophone ? this.source : null;
    const alreadyStoppedCloudCapture =
      source === 'cloud' && this.state === 'transcribing';
    const starting = this.pendingCaptureStart;
    const transcription = this.pendingTranscription;
    const cancellation = (async () => {
      try {
        if (releaseMicrophone && this.releaseMicrophone === releaseMicrophone) {
          if (source === 'on-device') {
            // Whisper can cancel initialization itself; signal it before awaiting startup.
            await this.deps.engine.cancelCapture();
          } else if (source === 'cloud' && !alreadyStoppedCloudCapture) {
            // The cloud recorder cannot stop a session that has not finished starting.
            await starting?.catch(() => {});
            await this.deps.stopCloudRecordingFn({
              recorder: this.deps.cloudRecorder,
            });
          }
        }
        await starting?.catch(() => {});
        await transcription?.catch(() => {});
      } catch (err) {
        console.warn('[STTStore] cancelListening failed:', err);
      } finally {
        runInAction(() => {
          this.state = 'idle';
          this.audioAmplitude = 0;
        });
        releaseMicrophone?.();
        if (this.releaseMicrophone === releaseMicrophone) {
          this.releaseMicrophone = null;
        }
      }
    })();
    this.pendingCancellation = cancellation;
    return cancellation.finally(() => {
      if (this.pendingCancellation === cancellation) {
        runInAction(() => {
          this.pendingCancellation = null;
        });
      }
    });
  }
}

export const sttStore = new STTStore();
