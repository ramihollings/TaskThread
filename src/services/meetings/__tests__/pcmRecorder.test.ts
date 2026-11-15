import type {AudioStreamData} from 'whisper.rn/realtime-transcription';
import {Buffer} from 'buffer';
import {
  MeetingPcmRecorder,
  MeetingRecordingError,
  type MeetingRecorderFs,
} from '../pcmRecorder';
import {MicrophoneOwnership} from '../microphoneOwnership';

function fixture(
  options: {
    segmentDurationMs?: number;
    maxDurationMs?: number;
    maxBacklogBytes?: number;
  } = {},
) {
  const files = new Map<string, Buffer>();
  const fs: MeetingRecorderFs = {
    mkdir: async () => {},
    exists: async path => files.has(path),
    writeFile: async (path, data) => {
      files.set(path, Buffer.from(data, 'base64'));
    },
    appendFile: async (path, data) => {
      files.set(
        path,
        Buffer.concat([files.get(path)!, Buffer.from(data, 'base64')]),
      );
    },
    write: async (path, data, position) => {
      Buffer.from(data, 'base64').copy(files.get(path)!, position);
    },
    unlink: async path => {
      files.delete(path);
    },
  };
  let onData: (data: AudioStreamData) => void = () => {};
  let onError: (error: string) => void = () => {};
  let recording = false;
  const stream = {
    initialize: async () => {},
    start: async () => {
      recording = true;
    },
    stop: async () => {
      recording = false;
    },
    release: async () => {},
    isRecording: () => recording,
    onData: (callback: typeof onData) => {
      onData = callback;
    },
    onError: (callback: typeof onError) => {
      onError = callback;
    },
    onStatusChange: () => {},
  };
  const ownership = new MicrophoneOwnership();
  const recorder = new MeetingPcmRecorder({
    fs,
    createAudioStream: () => stream,
    ownership,
    ...options,
  });
  return {
    recorder,
    fs,
    stream,
    files,
    ownership,
    emit: (bytes: number[]) =>
      onData({
        data: new Uint8Array(bytes),
        sampleRate: 16000,
        channels: 1,
        timestamp: Date.now(),
      }),
    streamError: (message: string) => onError(message),
  };
}

describe('meeting PCM recording', () => {
  it('writes actual PCM16 WAV files in bounded segments without restarting the microphone', async () => {
    // 1 ms at 16 kHz mono PCM16 is exactly 32 bytes per WAV segment.
    const {recorder, files, emit} = fixture({segmentDurationMs: 1});
    await recorder.start('/capture');
    emit(Array.from({length: 66}, (_, i) => i));
    const result = await recorder.stop();
    expect(result.durationMs).toBe(2.0625);
    expect(result.segments).toHaveLength(3);
    const output = result.segments.map(path => files.get(path)!);
    expect(output.map(file => file.length)).toEqual([76, 76, 46]);
    expect(output[0]!.toString('ascii', 0, 4)).toBe('RIFF');
    expect(output[0]!.toString('ascii', 8, 12)).toBe('WAVE');
    expect(output[0]!.readUInt16LE(20)).toBe(1);
    expect(output[0]!.readUInt16LE(22)).toBe(1);
    expect(output[0]!.readUInt32LE(24)).toBe(16000);
    expect(output[0]!.readUInt16LE(34)).toBe(16);
    expect(output.map(file => file.readUInt32LE(40))).toEqual([32, 32, 2]);
    expect(Buffer.concat(output.map(file => file.subarray(44)))).toEqual(
      Buffer.from(Array.from({length: 66}, (_, i) => i)),
    );
  });

  it('serializes writes and keeps split PCM samples intact', async () => {
    const {recorder, fs, files, emit} = fixture();
    let unblock: () => void = () => {};
    const blocked = new Promise<void>(resolve => {
      unblock = resolve;
    });
    const append = fs.appendFile;
    let first = true;
    fs.appendFile = async (...args) => {
      if (first) {
        first = false;
        await blocked;
      }
      await append(...args);
    };
    await recorder.start('/ordered');
    emit([1]);
    emit([2, 3, 4]);
    emit([5, 6]);
    const stop = recorder.stop();
    unblock();
    const result = await stop;
    expect([...files.get(result.segments[0]!)!.subarray(44)]).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
  });

  it('stops at the audio duration limit and preserves the captured prefix', async () => {
    const {recorder, files, emit, ownership} = fixture({maxDurationMs: 1});
    const reasons: string[] = [];
    await recorder.start('/limit', reason => reasons.push(reason));
    emit(Array.from({length: 48}, (_, i) => i));
    emit([99, 99]);
    const result = await recorder.stop();
    expect(reasons).toEqual(['duration-limit']);
    expect(result.durationMs).toBe(1);
    expect(files.get(result.segments[0]!)!.length).toBe(76);
    expect(ownership.currentOwner).toBeNull();
  });

  it('stops accepting data when disk backlog would exceed the bound', async () => {
    const {recorder, fs, files, emit} = fixture({maxBacklogBytes: 4});
    let unblock: () => void = () => {};
    const blocked = new Promise<void>(resolve => {
      unblock = resolve;
    });
    const append = fs.appendFile;
    fs.appendFile = async (...args) => {
      await blocked;
      await append(...args);
    };
    const reasons: string[] = [];
    await recorder.start('/backlog', reason => reasons.push(reason));
    emit([1, 2, 3, 4]);
    emit([5, 6]);
    const stopping = recorder.stop();
    unblock();
    const result = await stopping;
    expect(reasons).toEqual(['backlog-limit']);
    expect([...files.get(result.segments[0]!)!.subarray(44)]).toEqual([
      1, 2, 3, 4,
    ]);
  });

  it('reports a write failure with recoverable finalized audio', async () => {
    const {recorder, fs, files, emit, ownership} = fixture();
    const append = fs.appendFile;
    let appendCount = 0;
    fs.appendFile = async (...args) => {
      appendCount++;
      if (appendCount === 2) {
        throw new Error('Disk full');
      }
      await append(...args);
    };
    await recorder.start('/failure');
    emit([1, 2]);
    emit([3, 4]);
    const error = await recorder.stop().catch(failure => failure);
    expect(error).toBeInstanceOf(MeetingRecordingError);
    expect(error.reason).toBe('write-failed');
    expect(error.recording.segments).toHaveLength(1);
    expect([...files.get(error.recording.segments[0])!.subarray(44)]).toEqual([
      1, 2,
    ]);
    expect(ownership.currentOwner).toBeNull();
  });

  it('cancel discards all owned files and permits the next microphone owner', async () => {
    const {recorder, files, emit, ownership} = fixture({segmentDurationMs: 1});
    await recorder.start('/cancel');
    emit(Array.from({length: 48}, () => 1));
    await recorder.cancel();
    expect(files.size).toBe(0);
    const release = ownership.acquire('dictation');
    release();
  });

  it('releases microphone ownership if initialization fails', async () => {
    const {recorder, stream, ownership} = fixture();
    stream.initialize = async () => {
      throw new Error('Mic unavailable');
    };
    await expect(recorder.start('/init')).rejects.toThrow('Mic unavailable');
    expect(ownership.currentOwner).toBeNull();
  });

  it('cancels a pending microphone initialization without starting capture afterward', async () => {
    const {recorder, stream, ownership} = fixture();
    let finishInitialization: () => void = () => {};
    const pending = new Promise<void>(resolve => {
      finishInitialization = resolve;
    });
    stream.initialize = async () => pending;
    const starting = recorder.start('/pending');
    const cancelling = recorder.cancel();
    finishInitialization();
    await starting;
    await cancelling;
    expect(stream.isRecording()).toBe(false);
    expect(ownership.currentOwner).toBeNull();
  });

  it('stops a pending initialization without admitting capture afterward', async () => {
    const {recorder, stream} = fixture();
    let finishInitialization: () => void = () => {};
    let starts = 0;
    const pending = new Promise<void>(resolve => {
      finishInitialization = resolve;
    });
    stream.initialize = async () => pending;
    stream.start = async () => {
      starts++;
    };
    const starting = recorder.start('/pending-stop');
    await Promise.resolve();
    const stopping = recorder.stop();
    finishInitialization();
    await starting;
    await expect(stopping).rejects.toMatchObject({reason: 'no-audio'});
    expect(starts).toBe(0);
  });

  it('preserves recorded audio after a microphone error and reports that error', async () => {
    const {recorder, emit, streamError, files} = fixture();
    await recorder.start('/stream-failure');
    emit([1, 2, 3, 4]);
    await Promise.resolve();
    await Promise.resolve();
    streamError('Microphone disconnected');
    const error = await recorder.stop().catch(failure => failure);
    expect(error.message).toBe('Microphone disconnected');
    expect(error.reason).toBe('stream-error');
    expect(error.recording.segments).toHaveLength(1);
    expect(files.get(error.recording.segments[0])!.length).toBe(48);
  });

  it('surfaces failed deletion rather than silently discarding its recording reference', async () => {
    const {recorder, fs, emit} = fixture();
    await recorder.start('/cannot-delete');
    emit([1, 2]);
    await recorder.stop();
    fs.unlink = async () => {
      throw new Error('Permission denied');
    };
    await expect(recorder.cancel()).rejects.toThrow('Permission denied');
  });

  it('reports silent native initialization failure when stopping without PCM data', async () => {
    const {recorder, ownership} = fixture();
    await recorder.start('/silent-native');
    const error = await recorder.stop().catch(failure => failure);
    expect(error.reason).toBe('no-audio');
    expect(error.message).toMatch(/no audio/i);
    expect(error.recording).toEqual({segments: [], durationMs: 0});
    expect(ownership.currentOwner).toBeNull();
  });

  it('enforces wall-clock recording limits even when no audio events arrive', async () => {
    jest.useFakeTimers();
    try {
      const {recorder} = fixture({maxDurationMs: 1000});
      const reasons: string[] = [];
      await recorder.start('/silent-limit', reason => reasons.push(reason));
      jest.advanceTimersByTime(1000);
      expect(recorder.isRecording()).toBe(false);
      expect(reasons).toEqual(['duration-limit']);
      await expect(recorder.stop()).rejects.toMatchObject({reason: 'no-audio'});
    } finally {
      jest.useRealTimers();
    }
  });

  it('refuses to overwrite audio from an earlier capture in the same directory', async () => {
    const {recorder, emit, files} = fixture();
    await recorder.start('/same-directory');
    emit([1, 2]);
    const first = await recorder.stop();
    await recorder.start('/same-directory');
    emit([3, 4]);
    await expect(recorder.stop()).rejects.toThrow(/already exists/i);
    expect([...files.get(first.segments[0]!)!.subarray(44)]).toEqual([1, 2]);
  });
});
