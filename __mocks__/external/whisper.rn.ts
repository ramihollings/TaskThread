/**
 * Jest mock for `whisper.rn`.
 *
 * Mirrors the library's own `whisper.rn/jest/mock` result shape
 * (`' Test'`) but exposes the spies so tests can drive outcomes:
 * `__setMockTranscribeResult` changes what `transcribeData` resolves to,
 * `__setMockInitError` makes `initWhisper` reject.
 */
export const __mockTranscribeState: {
  result: string;
  initError: Error | null;
} = {result: ' Test', initError: null};

export function __setMockTranscribeResult(result: string): void {
  __mockTranscribeState.result = result;
}

export function __setMockInitError(error: Error | null): void {
  __mockTranscribeState.initError = error;
}

export const initWhisper = jest.fn(async () => {
  if (__mockTranscribeState.initError) {
    throw __mockTranscribeState.initError;
  }
  return {
    transcribeData: jest.fn(() => ({
      stop: jest.fn().mockResolvedValue(undefined),
      promise: Promise.resolve({
        result: __mockTranscribeState.result,
        language: 'en',
        segments: [],
        isAborted: false,
      }),
    })),
    transcribe: jest.fn(() => ({
      stop: jest.fn().mockResolvedValue(undefined),
      promise: Promise.resolve({
        result: __mockTranscribeState.result,
        language: 'en',
        segments: [],
        isAborted: false,
      }),
    })),
    release: jest.fn().mockResolvedValue(undefined),
  };
});

export const releaseAllWhisper = jest.fn().mockResolvedValue(undefined);
export const libVersion = 'mock';
export const isUseCoreML = false;
export const isCoreMLAllowFallback = false;
