/**
 * On-device Whisper engine (whisper.rn 0.7.4, whisper.cpp).
 *
 * Tap-to-talk, record-then-transcribe — deliberately NOT the
 * `RealtimeTranscriber` path: that API needs a VAD model download and a
 * slice-flush dance to produce a final result on stop, while tap-to-talk
 * only needs "capture while the mic is open, transcribe once on stop".
 * The capture side is whisper.rn's own `AudioPcmStreamAdapter` (16 kHz
 * mono int16 PCM via `@fugood/react-native-audio-pcm-stream`), and the
 * accumulated PCM is handed to `WhisperContext.transcribeData` as
 * float32 — one deterministic transcription per utterance, no streaming
 * partials to reconcile.
 *
 * The Whisper context is created per utterance and released after the
 * transcription: selected speech packs are small, but holding their context resident
 * between utterances would pin native memory for the whole chat session.
 *
 * Model files are downloaded on demand (never bundled in the APK) with
 * progress, following the same RNFS `downloadFile` pattern as the TTS
 * neural engines.
 */
import * as RNFS from '@dr.pogodin/react-native-fs';
import type {initWhisper as initWhisperType, WhisperContext} from 'whisper.rn';
import type {AudioStreamInterface} from 'whisper.rn/realtime-transcription';

function getDefaultInitWhisper(): typeof initWhisperType {
  const whisperRn = require('whisper.rn');
  return whisperRn.initWhisper;
}

function getDefaultAudioStream(): AudioStreamInterface {
  const {
    AudioPcmStreamAdapter,
  } = require('whisper.rn/realtime-transcription/adapters/AudioPcmStreamAdapter');
  return new AudioPcmStreamAdapter();
}

import {
  STT_MAX_RECORDING_MS,
  STT_MIN_RECORDING_MS,
  STT_SAMPLE_RATE_HZ,
  getSttDir,
} from './constants';
import {
  speechPack,
  speechPackUrl,
  SPEECH_LANGUAGES,
  type SpeechPack,
} from './speechPacks';

export interface SpeechSegment {
  text: string;
  startMs: number;
  endMs: number;
}
export interface SpeechTranscript {
  text: string;
  segments: SpeechSegment[];
}

export interface WhisperEngineFs {
  exists: (path: string) => Promise<boolean>;
  mkdir: (path: string) => Promise<void>;
  unlink: (path: string) => Promise<void>;
  stat: (path: string) => Promise<{size: number}>;
  hash: (path: string, algorithm: string) => Promise<string>;
  moveFile: (from: string, to: string) => Promise<void>;
  stopDownload: (jobId: number) => void;
  downloadFile: (options: {
    fromUrl: string;
    toFile: string;
    background: boolean;
    discretionary: boolean;
    cacheable: boolean;
    progressInterval: number;
    progress?: (res: {bytesWritten: number; contentLength: number}) => void;
  }) => {promise: Promise<{statusCode: number}>; jobId: number};
  DocumentDirectoryPath: string;
}

export interface WhisperEngineDeps {
  initWhisperFn?: typeof initWhisperType;
  createAudioStream?: () => AudioStreamInterface;
  fs?: WhisperEngineFs;
  /** Test seam: replaces the wall-clock auto-stop timer. */
  setTimeoutFn?: typeof setTimeout;
  clearTimeoutFn?: typeof clearTimeout;
}

/**
 * Convert accumulated int16-LE PCM chunks to a single float32 array in
 * [-1, 1], as `transcribeData` expects. A trailing odd byte is dropped.
 */
export function pcmChunksToFloat32(
  chunks: readonly Uint8Array[],
): Float32Array {
  let totalBytes = 0;
  for (const chunk of chunks) {
    totalBytes += chunk.length;
  }
  const totalSamples = Math.floor(totalBytes / 2);
  const out = new Float32Array(totalSamples);
  let sampleIndex = 0;
  // Walk the chunks as one logical byte stream so a sample split across
  // two chunks is still decoded (low byte then high byte, little-endian).
  let pendingLow: number | null = null;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const byte = chunk[i]!;
      if (pendingLow === null) {
        pendingLow = byte;
      } else {
        let value = pendingLow + byte * 256;
        if (value >= 0x8000) {
          value -= 0x10000;
        }
        out[sampleIndex++] = value / 32768;
        pendingLow = null;
      }
    }
  }
  return out;
}

const AMPLITUDE_THROTTLE_MS = 80;

/**
 * Compute normalized RMS amplitude in [0, 1] from an int16-LE PCM chunk.
 * A trailing odd byte is ignored; empty or non-finite results return 0.
 */
export function computePcmRmsAmplitude(chunk: Uint8Array): number {
  const sampleCount = Math.floor(chunk.length / 2);
  if (sampleCount === 0) {
    return 0;
  }
  let sumSquares = 0;
  for (let i = 0; i < sampleCount * 2; i += 2) {
    let value = chunk[i]! + chunk[i + 1]! * 256;
    if (value >= 0x8000) {
      value -= 0x10000;
    }
    const normalized = value / 32768;
    sumSquares += normalized * normalized;
  }
  const rms = Math.sqrt(sumSquares / sampleCount);
  if (!Number.isFinite(rms)) {
    return 0;
  }
  return Math.max(0, Math.min(1, rms));
}

export class WhisperEngine {
  private readonly deps: Required<
    Pick<WhisperEngineDeps, 'initWhisperFn' | 'createAudioStream' | 'fs'>
  > &
    Pick<WhisperEngineDeps, 'setTimeoutFn' | 'clearTimeoutFn'>;
  private pack: SpeechPack = speechPack('tiny.en');
  private language = 'en';
  private context: WhisperContext | null = null;
  private stream: AudioStreamInterface | null = null;
  private chunks: Uint8Array[] = [];
  private startedAtMs = 0;
  private autoStopTimer: unknown = null;
  private download: {
    generation: number;
    jobId?: number;
    cancelled: boolean;
  } | null = null;
  private downloadSequence = 0;
  private operation: 'capture' | 'file' | null = null;
  private transcriptionStop: (() => Promise<void>) | null = null;
  private transcriptionPromise: Promise<unknown> | null = null;
  private captureCancelled = false;
  private captureStartPromise: Promise<void> | null = null;

  constructor(deps: WhisperEngineDeps = {}) {
    this.deps = {
      initWhisperFn:
        deps.initWhisperFn ?? ((...args) => getDefaultInitWhisper()(...args)),
      createAudioStream: deps.createAudioStream ?? getDefaultAudioStream,
      fs: deps.fs ?? (RNFS as unknown as WhisperEngineFs),
      setTimeoutFn: deps.setTimeoutFn,
      clearTimeoutFn: deps.clearTimeoutFn,
    };
  }

  getModelPath(): string {
    return `${getSttDir(this.deps.fs.DocumentDirectoryPath)}/${this.pack.filename}`;
  }

  configure(packId: string, language = 'auto'): void {
    if (this.operation || this.download) {
      throw new Error(
        'Finish the current speech operation before changing packs.',
      );
    }
    const pack = speechPack(packId);
    if (!SPEECH_LANGUAGES.some(item => item.id === language)) {
      throw new Error('Choose a supported speech language.');
    }
    this.pack = pack;
    this.language = pack.multilingual ? language : 'en';
  }

  get selectedPack(): SpeechPack {
    return this.pack;
  }

  async isModelInstalled(): Promise<boolean> {
    try {
      return await this.validModel(this.getModelPath());
    } catch (err) {
      console.warn('[WhisperEngine] isModelInstalled check failed:', err);
      return false;
    }
  }

  private async validModel(path: string): Promise<boolean> {
    if (!(await this.deps.fs.exists(path))) {
      return false;
    }
    const info = await this.deps.fs.stat(path);
    return (
      info?.size === this.pack.bytes &&
      (await this.deps.fs.hash(path, 'sha256')) === this.pack.sha256
    );
  }

  /**
   * Download the Whisper model on demand. `onProgress` receives 0..1.
   * Throws on a non-200 response or a network failure.
   */
  async downloadModel(onProgress?: (progress: number) => void): Promise<void> {
    if (this.operation) {
      throw new Error('Finish speech transcription before downloading a pack.');
    }
    if (this.download) {
      throw new Error('Whisper model is already downloading.');
    }
    const active = {
      generation: ++this.downloadSequence,
      jobId: undefined as number | undefined,
      cancelled: false,
    };
    this.download = active;
    const partialPath = `${this.getModelPath()}.part-${Date.now()}-${active.generation}`;
    const dir = getSttDir(this.deps.fs.DocumentDirectoryPath);
    try {
      await this.deps.fs.mkdir(dir);
    } catch {
      // Directory may already exist; the download below is the real check.
    }
    try {
      if (active.cancelled) {
        throw new Error('Whisper model download cancelled.');
      }
      const job = this.deps.fs.downloadFile({
        fromUrl: speechPackUrl(this.pack),
        toFile: partialPath,
        background: false,
        discretionary: false,
        cacheable: false,
        progressInterval: 500,
        progress: res => {
          const total = res.contentLength || 1;
          if (!active.cancelled) {
            onProgress?.(Math.min(0.99, res.bytesWritten / total));
          }
        },
      });
      active.jobId = job.jobId;
      const result = await job.promise;
      if (active.cancelled) {
        throw new Error('Whisper model download cancelled.');
      }
      if (result.statusCode !== 200) {
        throw new Error(
          `Failed to download Whisper model: HTTP ${result.statusCode}`,
        );
      }
      if (!(await this.validModel(partialPath))) {
        throw new Error(
          'Downloaded Whisper model failed its integrity check. Please retry.',
        );
      }
      if (active.cancelled) {
        throw new Error('Whisper model download cancelled.');
      }
      if (await this.deps.fs.exists(this.getModelPath())) {
        if (await this.validModel(this.getModelPath())) {
          onProgress?.(1);
          return;
        }
        await this.deps.fs.unlink(this.getModelPath());
      }
      await this.deps.fs.moveFile(partialPath, this.getModelPath());
      onProgress?.(1);
    } finally {
      try {
        await this.deps.fs.unlink(partialPath);
      } catch {
        // Successfully promoted or already removed.
      }
      if (this.download === active) {
        this.download = null;
      }
    }
  }

  cancelModelDownload(): void {
    if (this.download) {
      this.download.cancelled = true;
      if (this.download.jobId !== undefined) {
        this.deps.fs.stopDownload(this.download.jobId);
      }
    }
  }

  /** Delete the model file (e.g. after a cancelled download). */
  async deleteModel(): Promise<void> {
    if (this.operation || this.download) {
      throw new Error('Finish the speech operation before removing its pack.');
    }
    if (await this.deps.fs.exists(this.getModelPath())) {
      await this.deps.fs.unlink(this.getModelPath());
    }
  }

  /** True while the mic is open. */
  isCapturing(): boolean {
    return this.stream !== null;
  }

  /**
   * Open the mic and start accumulating PCM. The caller must already hold
   * the mic permission and the downloaded model — this method never
   * prompts and never downloads.
   */
  startCapture(
    onAutoStop?: () => void,
    onAmplitude?: (amplitude: number) => void,
  ): Promise<void> {
    if (this.operation) {
      return Promise.reject(new Error('Whisper is busy with another capture.'));
    }
    this.operation = 'capture';
    this.captureCancelled = false;
    const starting = this.initializeCapture(onAutoStop, onAmplitude);
    this.captureStartPromise = starting;
    return starting.finally(() => {
      this.captureStartPromise = null;
    });
  }

  private async initializeCapture(
    onAutoStop?: () => void,
    onAmplitude?: (amplitude: number) => void,
  ): Promise<void> {
    try {
      this.context = await this.deps.initWhisperFn({
        filePath: `file://${this.getModelPath()}`,
      });
      if (this.captureCancelled) {
        throw new Error('Capture cancelled.');
      }
      const stream = this.deps.createAudioStream();
      this.stream = stream;
      await stream.initialize({
        sampleRate: STT_SAMPLE_RATE_HZ,
        channels: 1,
        bitsPerSample: 16,
      });
      this.chunks = [];
      this.startedAtMs = Date.now();
      let lastAmplitudeAtMs = -Infinity;
      stream.onData(data => {
        this.chunks.push(data.data);
        if (onAmplitude) {
          const now = Date.now();
          if (now - lastAmplitudeAtMs >= AMPLITUDE_THROTTLE_MS) {
            lastAmplitudeAtMs = now;
            onAmplitude(computePcmRmsAmplitude(data.data));
          }
        }
      });
      stream.onError(error => {
        console.warn('[WhisperEngine] audio stream error:', error);
      });
      if (this.captureCancelled) {
        throw new Error('Capture cancelled.');
      }
      await stream.start();
      if (this.captureCancelled) {
        throw new Error('Capture cancelled.');
      }
      const setTimeoutFn = this.deps.setTimeoutFn ?? setTimeout;
      this.autoStopTimer = setTimeoutFn(() => {
        onAutoStop?.();
      }, STT_MAX_RECORDING_MS);
    } catch (error) {
      await this.stopStream();
      await this.releaseContext();
      this.operation = null;
      throw error;
    }
  }

  /**
   * Stop the mic and transcribe everything captured. Returns the trimmed
   * transcription, or '' when nothing intelligible was captured. Always
   * releases the Whisper context, even on failure.
   */
  async stopAndTranscribe(): Promise<string> {
    try {
      await this.stopStream();
      const elapsedMs = Date.now() - this.startedAtMs;
      const pcm = pcmChunksToFloat32(this.chunks);
      this.chunks = [];
      if (elapsedMs < STT_MIN_RECORDING_MS || pcm.length === 0) {
        return '';
      }
      if (!this.context) {
        throw new Error('Whisper context was not initialised');
      }
      // pcm is freshly allocated by pcmChunksToFloat32 (new Float32Array),
      // so its buffer is always a plain ArrayBuffer. TS 5.9 types
      // TypedArray.buffer as ArrayBufferLike, hence the narrowing cast.
      const {promise, stop} = this.context.transcribeData(
        pcm.buffer as ArrayBuffer,
        {
          language: this.language,
        },
      );
      this.transcriptionStop = stop;
      this.transcriptionPromise = promise;
      const {result, isAborted} = await promise;
      if (this.captureCancelled || isAborted) {
        return '';
      }
      return (result ?? '').trim();
    } finally {
      await this.releaseContext();
      this.transcriptionStop = null;
      this.transcriptionPromise = null;
      this.operation = null;
    }
  }

  /** Stop the mic and throw the captured audio away. */
  async cancelCapture(): Promise<void> {
    this.captureCancelled = true;
    await this.captureStartPromise?.catch(() => {});
    await this.transcriptionStop?.();
    if (this.transcriptionPromise) {
      await this.transcriptionPromise.catch(() => {});
      return;
    }
    await this.stopStream();
    this.chunks = [];
    await this.releaseContext();
    this.operation = null;
  }

  /** One bounded local WAV segment; caller retains its file for retry. */
  async transcribeFile(
    path: string,
    options: {
      signal?: AbortSignal;
      onProgress?: (progress: number) => void;
    } = {},
  ): Promise<string> {
    return (await this.transcribeFileDetailed(path, options)).text;
  }

  async transcribeFileDetailed(
    path: string,
    options: {
      signal?: AbortSignal;
      onProgress?: (progress: number) => void;
    } = {},
  ): Promise<SpeechTranscript> {
    if (this.operation) {
      throw new Error(
        'Whisper is busy. Finish dictation before transcribing a meeting.',
      );
    }
    if (options.signal?.aborted) {
      throw new Error('Transcription cancelled.');
    }
    this.operation = 'file';
    let stopPromise: Promise<void> | undefined;
    const onAbort = () => {
      stopPromise = this.transcriptionStop?.().catch(() => {});
    };
    options.signal?.addEventListener('abort', onAbort);
    try {
      this.context = await this.deps.initWhisperFn({
        filePath: `file://${this.getModelPath()}`,
      });
      if (options.signal?.aborted) {
        throw new Error('Transcription cancelled.');
      }
      const task = this.context.transcribe(path, {
        language: this.language,
        onProgress: progress => options.onProgress?.(progress / 100),
      });
      this.transcriptionStop = task.stop;
      this.transcriptionPromise = task.promise;
      const result = await task.promise;
      if (result.isAborted || options.signal?.aborted) {
        throw new Error('Transcription cancelled.');
      }
      return {
        text: result.result.trim(),
        segments: (result.segments ?? [])
          .filter(
            segment =>
              Number.isFinite(segment.t0) &&
              Number.isFinite(segment.t1) &&
              segment.t0 >= 0 &&
              segment.t1 >= segment.t0 &&
              typeof segment.text === 'string',
          )
          .map(segment => ({
            text: segment.text.trim(),
            startMs: segment.t0 * 10,
            endMs: segment.t1 * 10,
          })),
      };
    } finally {
      options.signal?.removeEventListener('abort', onAbort);
      await stopPromise;
      await this.releaseContext();
      this.transcriptionStop = null;
      this.transcriptionPromise = null;
      this.operation = null;
    }
  }

  private async stopStream(): Promise<void> {
    if (this.autoStopTimer !== null) {
      (this.deps.clearTimeoutFn ?? clearTimeout)(this.autoStopTimer as never);
      this.autoStopTimer = null;
    }
    if (this.stream) {
      try {
        await this.stream.stop();
      } catch (err) {
        console.warn('[WhisperEngine] stop stream failed:', err);
      }
      try {
        await this.stream.release();
      } catch {
        // Best-effort; a failed release must not mask the transcription.
      }
      this.stream = null;
    }
  }

  private async releaseContext(): Promise<void> {
    const context = this.context;
    this.context = null;
    if (context) {
      try {
        await context.release();
      } catch (err) {
        console.warn('[WhisperEngine] release context failed:', err);
      }
    }
  }
}

/** Shared engine instance for the app. Tests construct their own. */
export const whisperEngine = new WhisperEngine();
