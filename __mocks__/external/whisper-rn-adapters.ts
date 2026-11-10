/**
 * Jest mock for `whisper.rn/realtime-transcription/adapters`
 * (`AudioPcmStreamAdapter`). Tests drive PCM chunks in through
 * `__emitMockPcmChunk` and assert start/stop calls.
 */
export const __mockAudioStreamState: {
  recording: boolean;
  dataCallback: ((data: {data: Uint8Array; sampleRate: number; channels: number; timestamp: number}) => void) | null;
} = {recording: false, dataCallback: null};

export function __emitMockPcmChunk(bytes: Uint8Array): void {
  __mockAudioStreamState.dataCallback?.({
    data: bytes,
    sampleRate: 16000,
    channels: 1,
    timestamp: Date.now(),
  });
}

export function __resetMockAudioStream(): void {
  __mockAudioStreamState.recording = false;
  __mockAudioStreamState.dataCallback = null;
}

export class AudioPcmStreamAdapter {
  initialize = jest.fn().mockResolvedValue(undefined);
  start = jest.fn(async () => {
    __mockAudioStreamState.recording = true;
  });
  stop = jest.fn(async () => {
    __mockAudioStreamState.recording = false;
  });
  isRecording = jest.fn(() => __mockAudioStreamState.recording);
  onData = jest.fn((callback: (data: any) => void) => {
    __mockAudioStreamState.dataCallback = callback;
  });
  onError = jest.fn();
  onStatusChange = jest.fn();
  release = jest.fn().mockResolvedValue(undefined);
}
