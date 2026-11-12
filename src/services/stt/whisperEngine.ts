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
 * transcription: `tiny.en` is small, but holding its context resident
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
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const whisperRn = require('whisper.rn');
  return whisperRn.initWhisper;
}

function getDefaultAudioStream(): AudioStreamInterface {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const {AudioPcmStreamAdapter} = require('whisper.rn/realtime-transcription/adapters/AudioPcmStreamAdapter');
  return new AudioPcmStreamAdapter();
}

import {
  STT_LANGUAGE,
  STT_MAX_RECORDING_MS,
  STT_MIN_RECORDING_MS,
  STT_SAMPLE_RATE_HZ,
  WHISPER_MODEL_URL,
  getSttDir,
  getWhisperModelPath,
} from './constants';

export interface WhisperEngineFs {
  exists: (path: string) => Promise<boolean>;
  mkdir: (path: string) => Promise<void>;
  unlink: (path: string) => Promise<void>;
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
export function pcmChunksToFloat32(chunks: readonly Uint8Array[]): Float32Array {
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
        let value = pendingLow | (byte << 8);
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

export class WhisperEngine {
  private readonly deps: Required<
    Pick<WhisperEngineDeps, 'initWhisperFn' | 'createAudioStream' | 'fs'>
  > &
    Pick<WhisperEngineDeps, 'setTimeoutFn' | 'clearTimeoutFn'>;
  private context: WhisperContext | null = null;
  private stream: AudioStreamInterface | null = null;
  private chunks: Uint8Array[] = [];
  private startedAtMs = 0;
  private autoStopTimer: unknown = null;

  constructor(deps: WhisperEngineDeps = {}) {
    this.deps = {
      initWhisperFn:
        deps.initWhisperFn ??
        ((...args) => getDefaultInitWhisper()(...args)),
      createAudioStream: deps.createAudioStream ?? getDefaultAudioStream,
      fs:
        deps.fs ??
        (RNFS as unknown as WhisperEngineFs),
      setTimeoutFn: deps.setTimeoutFn,
      clearTimeoutFn: deps.clearTimeoutFn,
    };
  }

  getModelPath(): string {
    return getWhisperModelPath(this.deps.fs.DocumentDirectoryPath);
  }

  async isModelInstalled(): Promise<boolean> {
    try {
      return await this.deps.fs.exists(this.getModelPath());
    } catch (err) {
      console.warn('[WhisperEngine] isModelInstalled check failed:', err);
      return false;
    }
  }

  /**
   * Download the Whisper model on demand. `onProgress` receives 0..1.
   * Throws on a non-200 response or a network failure.
   */
  async downloadModel(onProgress?: (progress: number) => void): Promise<void> {
    const dir = getSttDir(this.deps.fs.DocumentDirectoryPath);
    try {
      await this.deps.fs.mkdir(dir);
    } catch {
      // Directory may already exist; the download below is the real check.
    }
    const result = await this.deps.fs
      .downloadFile({
        fromUrl: WHISPER_MODEL_URL,
        toFile: this.getModelPath(),
        background: false,
        discretionary: false,
        cacheable: false,
        progressInterval: 500,
        progress: res => {
          const total = res.contentLength || 1;
          onProgress?.(Math.min(1, res.bytesWritten / total));
        },
      })
      .promise;
    if (result.statusCode !== 200) {
      throw new Error(
        `Failed to download Whisper model: HTTP ${result.statusCode}`,
      );
    }
    onProgress?.(1);
  }

  /** Delete the model file (e.g. after a cancelled download). */
  async deleteModel(): Promise<void> {
    try {
      await this.deps.fs.unlink(this.getModelPath());
    } catch {
      // Already gone — nothing to clean up.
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
  async startCapture(onAutoStop?: () => void): Promise<void> {
    if (this.stream) {
      return;
    }
    this.context = await this.deps.initWhisperFn({
      filePath: `file://${this.getModelPath()}`,
    });
    const stream = this.deps.createAudioStream();
    await stream.initialize({
      sampleRate: STT_SAMPLE_RATE_HZ,
      channels: 1,
      bitsPerSample: 16,
    });
    this.chunks = [];
    this.startedAtMs = Date.now();
    stream.onData(data => {
      this.chunks.push(data.data);
    });
    stream.onError(error => {
      console.warn('[WhisperEngine] audio stream error:', error);
    });
    await stream.start();
    this.stream = stream;
    const setTimeoutFn = this.deps.setTimeoutFn ?? setTimeout;
    this.autoStopTimer = setTimeoutFn(() => {
      void onAutoStop?.();
    }, STT_MAX_RECORDING_MS);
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
      const {promise} = this.context.transcribeData(pcm.buffer as ArrayBuffer, {
        language: STT_LANGUAGE,
      });
      const {result} = await promise;
      return (result ?? '').trim();
    } finally {
      await this.releaseContext();
    }
  }

  /** Stop the mic and throw the captured audio away. */
  async cancelCapture(): Promise<void> {
    await this.stopStream();
    this.chunks = [];
    await this.releaseContext();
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
    if (this.context) {
      try {
        await this.context.release();
      } catch (err) {
        console.warn('[WhisperEngine] release context failed:', err);
      }
      this.context = null;
    }
  }
}

/** Shared engine instance for the app. Tests construct their own. */
export const whisperEngine = new WhisperEngine();
