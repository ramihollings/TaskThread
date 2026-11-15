/** Foreground capture into rolling WAV files. Only a bounded write queue lives in JS. */
import * as RNFS from '@dr.pogodin/react-native-fs';
import type {AudioStreamInterface} from 'whisper.rn/realtime-transcription';
import {
  microphoneOwnership,
  type MicrophoneOwnership,
} from './microphoneOwnership';

export const MEETING_SAMPLE_RATE_HZ = 16000;
export const MEETING_SEGMENT_MS = 3 * 60 * 1000;
export const MEETING_MAX_DURATION_MS = 60 * 60 * 1000;
export const MEETING_MAX_BACKLOG_BYTES = 512 * 1024;
const BYTES_PER_MS = (MEETING_SAMPLE_RATE_HZ * 2) / 1000;

export interface MeetingRecording {
  segments: string[];
  durationMs: number;
}

export type MeetingRecordingStopReason =
  | 'duration-limit'
  | 'backlog-limit'
  | 'write-failed'
  | 'stream-error'
  | 'no-audio';

export class MeetingRecordingError extends Error {
  constructor(
    message: string,
    readonly reason: MeetingRecordingStopReason,
    readonly recording: MeetingRecording,
  ) {
    super(message);
    this.name = 'MeetingRecordingError';
  }
}

export interface MeetingRecorderFs {
  mkdir(
    path: string,
    options?: {NSURLIsExcludedFromBackupKey?: boolean},
  ): Promise<void>;
  exists(path: string): Promise<boolean>;
  writeFile(path: string, data: string, encoding: 'base64'): Promise<void>;
  appendFile(path: string, data: string, encoding: 'base64'): Promise<void>;
  write(
    path: string,
    data: string,
    position: number,
    encoding: 'base64',
  ): Promise<void>;
  unlink(path: string): Promise<void>;
}

export interface MeetingPcmRecorderDeps {
  fs?: MeetingRecorderFs;
  createAudioStream?: () => AudioStreamInterface;
  ownership?: MicrophoneOwnership;
  segmentDurationMs?: number;
  maxDurationMs?: number;
  maxBacklogBytes?: number;
  setTimeoutFn?: typeof setTimeout;
  clearTimeoutFn?: typeof clearTimeout;
}

interface WavSegment {
  path: string;
  bytes: number;
  finalized: boolean;
}

interface RecordingSession {
  directory: string;
  stream: AudioStreamInterface | null;
  releaseMicrophone: () => void;
  accepting: boolean;
  stopRequested: boolean;
  cancelled: boolean;
  finished: boolean;
  segments: WavSegment[];
  current: WavSegment | null;
  queue: Promise<void>;
  pendingBytes: number;
  acceptedBytes: number;
  pendingLowByte: number | null;
  failure: {reason: MeetingRecordingStopReason; message: string} | null;
  stopReason: MeetingRecordingStopReason | null;
  onStopRequired?: (reason: MeetingRecordingStopReason) => void;
  timer: ReturnType<typeof setTimeout> | null;
  startPromise: Promise<void> | null;
  stopPromise: Promise<MeetingRecording> | null;
}

function createDefaultStream(): AudioStreamInterface {
  // Native loading is deferred until the user starts recording.
  const {
    AudioPcmStreamAdapter,
  } = require('whisper.rn/realtime-transcription/adapters/AudioPcmStreamAdapter');
  return new AudioPcmStreamAdapter();
}

const BASE64 =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function toBase64(bytes: Uint8Array): string {
  const encoded: string[] = [];
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index]!;
    const b = bytes[index + 1];
    const c = bytes[index + 2];
    encoded.push(
      BASE64[Math.floor(a / 4)]! +
        BASE64[(a % 4) * 16 + Math.floor((b ?? 0) / 16)]! +
        (b === undefined
          ? '='
          : BASE64[(b % 16) * 4 + Math.floor((c ?? 0) / 64)]!) +
        (c === undefined ? '=' : BASE64[c % 64]!),
    );
  }
  return encoded.join('');
}

function wavHeader(bytes: number): string {
  const header = new Uint8Array(44);
  const view = new DataView(header.buffer);
  view.setUint32(0, 0x52494646, false);
  view.setUint32(4, 36 + bytes, true);
  view.setUint32(8, 0x57415645, false);
  view.setUint32(12, 0x666d7420, false);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, MEETING_SAMPLE_RATE_HZ, true);
  view.setUint32(28, MEETING_SAMPLE_RATE_HZ * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(36, 0x64617461, false);
  view.setUint32(40, bytes, true);
  return toBase64(header);
}

function messageFor(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class MeetingPcmRecorder {
  private readonly fs: MeetingRecorderFs;
  private readonly createAudioStream: () => AudioStreamInterface;
  private readonly ownership: MicrophoneOwnership;
  private readonly segmentBytes: number;
  private readonly maxBytes: number;
  private readonly maxDurationMs: number;
  private readonly maxBacklogBytes: number;
  private readonly setTimeoutFn: typeof setTimeout;
  private readonly clearTimeoutFn: typeof clearTimeout;
  private session: RecordingSession | null = null;

  constructor(deps: MeetingPcmRecorderDeps = {}) {
    this.fs = deps.fs ?? RNFS;
    this.createAudioStream = deps.createAudioStream ?? createDefaultStream;
    this.ownership = deps.ownership ?? microphoneOwnership;
    this.maxDurationMs = deps.maxDurationMs ?? MEETING_MAX_DURATION_MS;
    this.segmentBytes =
      Math.floor(
        ((deps.segmentDurationMs ?? MEETING_SEGMENT_MS) * BYTES_PER_MS) / 2,
      ) * 2;
    this.maxBytes = Math.floor((this.maxDurationMs * BYTES_PER_MS) / 2) * 2;
    this.maxBacklogBytes = deps.maxBacklogBytes ?? MEETING_MAX_BACKLOG_BYTES;
    this.setTimeoutFn = deps.setTimeoutFn ?? setTimeout;
    this.clearTimeoutFn = deps.clearTimeoutFn ?? clearTimeout;
    if (
      !Number.isFinite(this.segmentBytes) ||
      this.segmentBytes < 2 ||
      !Number.isFinite(this.maxBytes) ||
      this.maxBytes < 2 ||
      !Number.isFinite(this.maxBacklogBytes) ||
      this.maxBacklogBytes < 2
    ) {
      throw new Error('Recording bounds must allow at least one PCM16 sample.');
    }
  }

  isRecording(): boolean {
    return this.session?.accepting ?? false;
  }

  async start(
    directory: string,
    onStopRequired?: (reason: MeetingRecordingStopReason) => void,
  ): Promise<void> {
    if (this.session && !this.session.finished) {
      throw new Error('Finish the current recording before starting another.');
    }
    const releaseMicrophone = this.ownership.acquire('meeting');
    const session: RecordingSession = {
      directory,
      releaseMicrophone,
      onStopRequired,
      stream: null,
      accepting: false,
      stopRequested: false,
      cancelled: false,
      finished: false,
      segments: [],
      current: null,
      queue: Promise.resolve(),
      pendingBytes: 0,
      acceptedBytes: 0,
      pendingLowByte: null,
      failure: null,
      stopReason: null,
      timer: null,
      startPromise: null,
      stopPromise: null,
    };
    this.session = session;
    session.startPromise = this.startSession(session);
    return session.startPromise;
  }

  private async startSession(session: RecordingSession): Promise<void> {
    try {
      await this.fs.mkdir(session.directory, {
        NSURLIsExcludedFromBackupKey: true,
      });
      if (session.cancelled || session.stopRequested) {
        return;
      }
      const stream = this.createAudioStream();
      session.stream = stream;
      await stream.initialize({
        sampleRate: MEETING_SAMPLE_RATE_HZ,
        channels: 1,
        bitsPerSample: 16,
      });
      if (session.cancelled || session.stopRequested) {
        return;
      }
      stream.onData(({data, sampleRate, channels}) => {
        if (!session.accepting) {
          return;
        }
        if (sampleRate !== MEETING_SAMPLE_RATE_HZ || channels !== 1) {
          this.fail(
            session,
            'stream-error',
            'The microphone returned an unsupported PCM format.',
          );
          return;
        }
        this.acceptData(session, data);
      });
      stream.onError(error => {
        if (session.accepting) {
          this.fail(session, 'stream-error', error);
        }
      });
      session.accepting = true;
      await stream.start();
      if (session.cancelled || !session.accepting) {
        return;
      }
      session.timer = this.setTimeoutFn(
        () => this.requestStop(session, 'duration-limit'),
        this.maxDurationMs,
      );
    } catch (error) {
      session.accepting = false;
      await this.closeStream(session);
      session.finished = true;
      throw error;
    }
  }

  private acceptData(session: RecordingSession, input: Uint8Array): void {
    if (!session.accepting || session.cancelled || input.length === 0) {
      return;
    }
    const combinedLength =
      input.length + (session.pendingLowByte === null ? 0 : 1);
    const availableBytes = Math.min(
      combinedLength - (combinedLength % 2),
      this.maxBytes - session.acceptedBytes,
    );
    if (session.pendingBytes + availableBytes > this.maxBacklogBytes) {
      this.requestStop(session, 'backlog-limit');
      return;
    }
    let data: Uint8Array;
    if (session.pendingLowByte !== null) {
      data = new Uint8Array(Math.min(combinedLength, availableBytes));
      data[0] = session.pendingLowByte;
      data.set(input.subarray(0, Math.max(0, data.length - 1)), 1);
    } else {
      data = input.subarray(0, availableBytes);
    }
    session.pendingLowByte =
      combinedLength % 2 === 1 ? input[input.length - 1]! : null;
    if (availableBytes > 0) {
      session.acceptedBytes += availableBytes;
      session.pendingBytes += availableBytes;
      session.queue = session.queue
        .then(async () => {
          if (
            !session.cancelled &&
            session.failure?.reason !== 'write-failed'
          ) {
            await this.writeData(session, data);
          }
        })
        .catch(error => {
          this.fail(session, 'write-failed', messageFor(error));
        })
        .finally(() => {
          session.pendingBytes -= availableBytes;
        });
    }
    if (session.acceptedBytes >= this.maxBytes) {
      this.requestStop(session, 'duration-limit');
    }
  }

  private async writeData(
    session: RecordingSession,
    data: Uint8Array,
  ): Promise<void> {
    let offset = 0;
    while (offset < data.length) {
      if (!session.current) {
        const segment: WavSegment = {
          path: `${session.directory}/recording-${String(session.segments.length + 1).padStart(3, '0')}.wav`,
          bytes: 0,
          finalized: false,
        };
        if (await this.fs.exists(segment.path)) {
          throw new Error(
            'Recording output already exists. Start in a new recording directory.',
          );
        }
        session.segments.push(segment);
        session.current = segment;
        await this.fs.writeFile(segment.path, wavHeader(0), 'base64');
      }
      const segment = session.current;
      const count = Math.min(
        this.segmentBytes - segment.bytes,
        data.length - offset,
      );
      await this.fs.appendFile(
        segment.path,
        toBase64(data.subarray(offset, offset + count)),
        'base64',
      );
      segment.bytes += count;
      offset += count;
      if (segment.bytes >= this.segmentBytes) {
        await this.finalizeSegment(segment);
        session.current = null;
      }
    }
  }

  private async finalizeSegment(segment: WavSegment): Promise<void> {
    if (!segment.finalized) {
      await this.fs.write(segment.path, wavHeader(segment.bytes), 0, 'base64');
      segment.finalized = true;
    }
  }

  private fail(
    session: RecordingSession,
    reason: MeetingRecordingStopReason,
    message: string,
  ): void {
    if (!session.failure) {
      session.failure = {reason, message};
    }
    this.requestStop(session, reason);
  }

  private requestStop(
    session: RecordingSession,
    reason: MeetingRecordingStopReason,
  ): void {
    if (session.stopReason || session.cancelled || session.finished) {
      return;
    }
    session.stopReason = reason;
    // Stop admission synchronously so neither callback behavior nor native stop timing can bypass limits.
    session.accepting = false;
    this.stopSession(session).catch(() => {});
    session.onStopRequired?.(reason);
  }

  stop(): Promise<MeetingRecording> {
    return this.session
      ? this.stopSession(this.session)
      : Promise.resolve({segments: [], durationMs: 0});
  }

  private stopSession(session: RecordingSession): Promise<MeetingRecording> {
    session.accepting = false;
    session.stopRequested = true;
    if (session.timer !== null) {
      this.clearTimeoutFn(session.timer);
      session.timer = null;
    }
    if (!session.stopPromise) {
      session.stopPromise = this.finishSession(session);
    }
    return session.stopPromise;
  }

  private async finishSession(
    session: RecordingSession,
  ): Promise<MeetingRecording> {
    try {
      await session.startPromise;
      await this.closeStream(session);
      await session.queue;
      for (const segment of session.segments) {
        if (segment.bytes > 0) {
          try {
            await this.finalizeSegment(segment);
          } catch (error) {
            session.failure ??= {
              reason: 'write-failed',
              message: messageFor(error),
            };
          }
        } else {
          try {
            if (await this.fs.exists(segment.path)) {
              await this.fs.unlink(segment.path);
            }
          } catch (error) {
            session.failure ??= {
              reason: 'write-failed',
              message: messageFor(error),
            };
          }
        }
      }
      const finalized = session.segments.filter(
        segment => segment.bytes > 0 && segment.finalized,
      );
      const recording = {
        segments: finalized.map(segment => segment.path),
        durationMs:
          finalized.reduce((bytes, segment) => bytes + segment.bytes, 0) /
          BYTES_PER_MS,
      };
      if (session.failure) {
        throw new MeetingRecordingError(
          session.failure.message,
          session.failure.reason,
          recording,
        );
      }
      if (!session.cancelled && recording.segments.length === 0) {
        throw new MeetingRecordingError(
          'No audio was received from the microphone. Check microphone access and try recording again.',
          'no-audio',
          recording,
        );
      }
      return recording;
    } finally {
      session.finished = true;
      session.releaseMicrophone();
    }
  }

  private async closeStream(session: RecordingSession): Promise<void> {
    if (session.stream) {
      try {
        await session.stream.stop();
      } catch (error) {
        session.failure ??= {
          reason: 'stream-error',
          message: messageFor(error),
        };
      }
      try {
        await session.stream.release();
      } catch (error) {
        session.failure ??= {
          reason: 'stream-error',
          message: messageFor(error),
        };
      }
      session.stream = null;
    }
    session.releaseMicrophone();
  }

  async cancel(): Promise<void> {
    const session = this.session;
    if (!session) {
      return;
    }
    session.cancelled = true;
    session.accepting = false;
    try {
      await this.stopSession(session);
    } catch {
      /* Discard explicitly cancels recoverable audio too. */
    }
    const errors: unknown[] = [];
    for (const segment of session.segments) {
      try {
        if (await this.fs.exists(segment.path)) {
          await this.fs.unlink(segment.path);
        }
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length) {
      throw new Error(`Could not delete recording: ${messageFor(errors[0])}`);
    }
    if (this.session === session) {
      this.session = null;
    }
  }
}

export const meetingPcmRecorder = new MeetingPcmRecorder();
