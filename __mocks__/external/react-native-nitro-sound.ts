/**
 * Jest mock for `react-native-nitro-sound` (cloud-path recorder).
 * `startRecorder`/`stopRecorder` resolve with a fake file uri; tests can
 * override the recorded uri via `__setMockRecordedUri`.
 */
let recordedUri = '/path/to/documents/stt/recording.m4a';

export function __setMockRecordedUri(uri: string): void {
  recordedUri = uri;
}

export const startRecorder = jest.fn(async () => recordedUri);
export const stopRecorder = jest.fn(async () => recordedUri);
export const startPlayer = jest.fn(async () => 'playing');
export const stopPlayer = jest.fn(async () => 'stopped');

const Sound = {
  startRecorder,
  stopRecorder,
  startPlayer,
  stopPlayer,
};

export function createSound() {
  return Sound;
}

export default Sound;
export {Sound};
