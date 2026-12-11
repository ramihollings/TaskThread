import {
  WhisperEngine,
  computePcmRmsAmplitude,
  pcmChunksToFloat32,
} from '../whisperEngine';
import {WHISPER_MODEL_BYTES, WHISPER_MODEL_SHA256} from '../constants';

function int16Chunk(values: number[]): Uint8Array {
  const bytes = new Uint8Array(values.length * 2);
  const view = new DataView(bytes.buffer);
  values.forEach((v, i) => view.setInt16(i * 2, v, true));
  return bytes;
}

describe('pcmChunksToFloat32', () => {
  it('converts int16 LE samples to float32 in [-1, 1]', () => {
    const out = pcmChunksToFloat32([
      int16Chunk([0, 16384, -16384]),
      int16Chunk([32767, -32768]),
    ]);
    expect(Array.from(out)).toEqual([0, 0.5, -0.5, 32767 / 32768, -1]);
  });

  it('decodes a sample split across two chunks', () => {
    const bytes = int16Chunk([12345]);
    const out = pcmChunksToFloat32([bytes.slice(0, 1), bytes.slice(1)]);
    expect(out.length).toBe(1);
    expect(out[0]).toBeCloseTo(12345 / 32768);
  });

  it('drops a trailing odd byte', () => {
    const out = pcmChunksToFloat32([new Uint8Array([1])]);
    expect(out.length).toBe(0);
  });
});

describe('computePcmRmsAmplitude', () => {
  it('returns 0 for empty, odd-byte, or silent PCM chunks', () => {
    expect(computePcmRmsAmplitude(new Uint8Array([]))).toBe(0);
    expect(computePcmRmsAmplitude(new Uint8Array([42]))).toBe(0);
    expect(computePcmRmsAmplitude(int16Chunk([0, 0, 0, 0]))).toBe(0);
  });

  it('computes normalized RMS amplitude in [0, 1]', () => {
    expect(computePcmRmsAmplitude(int16Chunk([16384, -16384]))).toBeCloseTo(
      0.5,
      4,
    );
    expect(computePcmRmsAmplitude(int16Chunk([-32768, -32768]))).toBe(1);
    expect(computePcmRmsAmplitude(int16Chunk([32767, -32767]))).toBeCloseTo(
      32767 / 32768,
      4,
    );
  });
});

describe('WhisperEngine', () => {
  const modelPath = '/docs/stt/ggml-tiny.en.bin';
  let mockFs: any;
  let mockContext: any;
  let mockStream: any;
  let engine: WhisperEngine;

  beforeEach(() => {
    jest.useFakeTimers();
    mockFs = {
      exists: jest.fn(async (path: string) => path.includes('.part-')),
      mkdir: jest.fn().mockResolvedValue(undefined),
      unlink: jest.fn().mockResolvedValue(undefined),
      stat: jest.fn().mockResolvedValue({size: WHISPER_MODEL_BYTES}),
      hash: jest.fn().mockResolvedValue(WHISPER_MODEL_SHA256),
      moveFile: jest.fn().mockResolvedValue(undefined),
      stopDownload: jest.fn(),
      downloadFile: jest.fn(() => ({
        jobId: 1,
        promise: Promise.resolve({statusCode: 200}),
      })),
      DocumentDirectoryPath: '/docs',
    };
    mockContext = {
      transcribeData: jest.fn(() => ({
        stop: jest.fn(),
        promise: Promise.resolve({result: ' hello world ', segments: []}),
      })),
      release: jest.fn().mockResolvedValue(undefined),
    };
    mockStream = {
      initialize: jest.fn().mockResolvedValue(undefined),
      start: jest.fn().mockResolvedValue(undefined),
      stop: jest.fn().mockResolvedValue(undefined),
      release: jest.fn().mockResolvedValue(undefined),
      onData: jest.fn(),
      onError: jest.fn(),
      onStatusChange: jest.fn(),
    };
    engine = new WhisperEngine({
      initWhisperFn: jest.fn().mockResolvedValue(mockContext) as any,
      createAudioStream: () => mockStream,
      fs: mockFs,
      setTimeoutFn: setTimeout as any,
      clearTimeoutFn: clearTimeout as any,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('reports the model path under the documents dir', () => {
    expect(engine.getModelPath()).toBe(modelPath);
  });

  it('isModelInstalled reflects the file on disk', async () => {
    await expect(engine.isModelInstalled()).resolves.toBe(false);
    mockFs.exists.mockResolvedValue(true);
    await expect(engine.isModelInstalled()).resolves.toBe(true);
  });

  it('downloads the model and reports progress', async () => {
    mockFs.downloadFile.mockImplementation((opts: any) => {
      opts.progress?.({bytesWritten: 50, contentLength: 100});
      return {jobId: 1, promise: Promise.resolve({statusCode: 200})};
    });
    const onProgress = jest.fn();
    await engine.downloadModel(onProgress);
    expect(mockFs.mkdir).toHaveBeenCalledWith('/docs/stt');
    expect(mockFs.downloadFile).toHaveBeenCalledWith(
      expect.objectContaining({
        fromUrl: expect.stringContaining('ggml-tiny.en.bin'),
        toFile: expect.stringContaining(`${modelPath}.part-`),
      }),
    );
    expect(onProgress).toHaveBeenCalledWith(0.5);
    expect(onProgress).toHaveBeenCalledWith(1);
    expect(mockFs.moveFile).toHaveBeenCalledWith(
      expect.stringContaining('.part-'),
      modelPath,
    );
  });

  it('does not treat a partial or corrupt model as installed', async () => {
    mockFs.exists.mockResolvedValue(true);
    mockFs.stat.mockResolvedValue({size: 1024});
    await expect(engine.isModelInstalled()).resolves.toBe(false);
    mockFs.stat.mockResolvedValue({size: WHISPER_MODEL_BYTES});
    mockFs.hash.mockResolvedValue('wrong');
    await expect(engine.isModelInstalled()).resolves.toBe(false);
  });

  it('stops a model download and never publishes its cancelled partial file', async () => {
    let resolve!: (value: any) => void;
    mockFs.downloadFile.mockReturnValue({
      jobId: 17,
      promise: new Promise(r => {
        resolve = r;
      }),
    });
    const downloading = engine.downloadModel();
    await Promise.resolve();
    await Promise.resolve();
    engine.cancelModelDownload();
    resolve({statusCode: 200});
    await expect(downloading).rejects.toThrow('cancelled');
    expect(mockFs.stopDownload).toHaveBeenCalledWith(17);
    expect(mockFs.moveFile).not.toHaveBeenCalled();
  });

  it('releases the context when microphone initialization fails', async () => {
    mockStream.initialize.mockRejectedValueOnce(new Error('Mic unavailable'));
    await expect(engine.startCapture()).rejects.toThrow('Mic unavailable');
    expect(mockContext.release).toHaveBeenCalledTimes(1);
  });

  it('waits for a cancelled capture initialization before releasing ownership', async () => {
    let initialize!: () => void;
    mockStream.initialize.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          initialize = resolve;
        }),
    );
    const starting = engine.startCapture();
    await Promise.resolve();
    await Promise.resolve();
    const cancelling = engine.cancelCapture();
    initialize();
    await expect(starting).rejects.toThrow('cancelled');
    await cancelling;
    expect(mockStream.start).not.toHaveBeenCalled();
    expect(mockContext.release).toHaveBeenCalledTimes(1);
  });

  it('cancels a file transcription and waits before releasing its context', async () => {
    let resolve!: (value: any) => void;
    const stop = jest.fn().mockResolvedValue(undefined);
    mockContext.transcribe = jest.fn(() => ({
      stop,
      promise: new Promise(r => {
        resolve = r;
      }),
    }));
    const controller = new AbortController();
    const transcribing = engine.transcribeFile('/docs/meeting.wav', {
      signal: controller.signal,
    });
    await Promise.resolve();
    await Promise.resolve();
    controller.abort();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(mockContext.release).not.toHaveBeenCalled();
    resolve({result: 'partial', isAborted: true});
    await expect(transcribing).rejects.toThrow('cancelled');
    expect(mockContext.release).toHaveBeenCalledTimes(1);
  });

  it('throws when the model download is not HTTP 200', async () => {
    mockFs.downloadFile.mockReturnValue({
      jobId: 1,
      promise: Promise.resolve({statusCode: 404}),
    });
    await expect(engine.downloadModel()).rejects.toThrow('HTTP 404');
  });

  it('captures PCM and transcribes it on stop', async () => {
    let dataCallback: (data: {data: Uint8Array}) => void = () => {};
    mockStream.onData.mockImplementation((cb: any) => {
      dataCallback = cb;
    });
    await engine.startCapture();
    expect(mockStream.start).toHaveBeenCalled();
    dataCallback({data: int16Chunk([1000, -1000, 2000, -2000])});
    // Simulate >400ms of capture so the minimum-duration gate passes.
    jest.setSystemTime(Date.now() + 1000);
    const text = await engine.stopAndTranscribe();
    expect(text).toBe('hello world');
    expect(mockContext.transcribeData).toHaveBeenCalledTimes(1);
    const [buffer, options] = mockContext.transcribeData.mock.calls[0];
    // Byte-length check, not toBeInstanceOf: the buffer crosses the
    // Jest sandbox boundary, so its ArrayBuffer constructor differs.
    expect(buffer.byteLength).toBe(16);
    expect(new Float32Array(buffer).length).toBe(4);
    expect(options).toEqual({language: 'en'});
    expect(mockContext.release).toHaveBeenCalled();
  });

  it('returns empty text for a too-short capture', async () => {
    await engine.startCapture();
    const text = await engine.stopAndTranscribe();
    expect(text).toBe('');
    expect(mockContext.transcribeData).not.toHaveBeenCalled();
  });

  it('cancelCapture discards audio without transcribing', async () => {
    await engine.startCapture();
    await engine.cancelCapture();
    expect(mockContext.transcribeData).not.toHaveBeenCalled();
    expect(mockContext.release).toHaveBeenCalled();
    expect(engine.isCapturing()).toBe(false);
  });

  it('emits throttled RMS amplitude updates during capture', async () => {
    let dataCallback: (data: {data: Uint8Array}) => void = () => {};
    mockStream.onData.mockImplementation((cb: any) => {
      dataCallback = cb;
    });
    const onAmplitude = jest.fn();
    await engine.startCapture(undefined, onAmplitude);

    const start = Date.now();
    dataCallback({data: int16Chunk([16384, -16384])});
    expect(onAmplitude).toHaveBeenCalledTimes(1);
    expect(onAmplitude).toHaveBeenLastCalledWith(0.5);

    // Within throttle window (40ms later): suppressed.
    jest.setSystemTime(start + 40);
    dataCallback({data: int16Chunk([32767, -32767])});
    expect(onAmplitude).toHaveBeenCalledTimes(1);

    // Past throttle window (90ms later): emitted.
    jest.setSystemTime(start + 90);
    dataCallback({data: int16Chunk([-32768, -32768])});
    expect(onAmplitude).toHaveBeenCalledTimes(2);
    expect(onAmplitude).toHaveBeenLastCalledWith(1);

    await engine.cancelCapture();
  });
});
