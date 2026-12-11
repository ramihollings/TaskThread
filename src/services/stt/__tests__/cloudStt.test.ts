import {
  normalizeMeteringDb,
  startCloudRecording,
  stopCloudRecording,
  transcribeCloudAudio,
} from '../cloudStt';
import {CLOUD_RECORDER_AUDIO_SET} from '../constants';
import * as RNFS from '@dr.pogodin/react-native-fs';

describe('cloud STT', () => {
  const target = {serverUrl: 'https://api.example.com/v1/', apiKey: 'sk-test'};

  it('uses a prepared private directory when no path override is supplied', async () => {
    const recorder = {
      startRecorder: jest.fn(async (path?: string) => path ?? ''),
      stopRecorder: jest.fn(async () => ''),
    };
    await startCloudRecording({recorder});
    expect(RNFS.mkdir).toHaveBeenCalledWith(
      `${RNFS.DocumentDirectoryPath}/stt`,
      {NSURLIsExcludedFromBackupKey: true},
    );
    expect(recorder.startRecorder.mock.calls[0][0]).toBe(
      `${RNFS.DocumentDirectoryPath}/stt/recording.m4a`,
    );
  });

  it('records to an .m4a file and stops it', async () => {
    const recorder = {
      startRecorder: jest.fn().mockResolvedValue('/docs/stt/recording.m4a'),
      stopRecorder: jest.fn().mockResolvedValue('/docs/stt/recording.m4a'),
    };
    const uri = await startCloudRecording({
      recorder,
      documentDirectoryPath: '/docs',
    });
    expect(uri).toBe('/docs/stt/recording.m4a');
    // The recorder gets the platform audio set (AAC on iOS in Jest,
    // MPEG_4/AAC on Android) — assert the wiring, not one platform.
    expect(recorder.startRecorder).toHaveBeenCalledWith(
      '/docs/stt/recording.m4a',
      CLOUD_RECORDER_AUDIO_SET,
    );
    await expect(stopCloudRecording({recorder})).resolves.toBe(
      '/docs/stt/recording.m4a',
    );
  });

  it('posts the recording to the provider transcription endpoint', async () => {
    const fetchFn = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({text: '  hello from the cloud  '}),
    });
    const text = await transcribeCloudAudio('/docs/stt/recording.m4a', target, {
      fetchFn: fetchFn as any,
    });
    expect(text).toBe('hello from the cloud');
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://api.example.com/v1/audio/transcriptions');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer sk-test');
    expect(init.body).toBeInstanceOf(FormData);
  });

  it('works without an API key (keyless local server)', async () => {
    const fetchFn = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({text: 'ok'}),
    });
    await transcribeCloudAudio(
      '/docs/stt/recording.m4a',
      {serverUrl: 'http://localhost:8080/v1', apiKey: undefined},
      {fetchFn: fetchFn as any},
    );
    expect(fetchFn.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it('throws on a non-200 provider response', async () => {
    const fetchFn = jest.fn().mockResolvedValue({ok: false, status: 401});
    await expect(
      transcribeCloudAudio('/docs/stt/recording.m4a', target, {
        fetchFn: fetchFn as any,
      }),
    ).rejects.toThrow('HTTP 401');
  });

  it('throws when the provider returns no text', async () => {
    const fetchFn = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });
    await expect(
      transcribeCloudAudio('/docs/stt/recording.m4a', target, {
        fetchFn: fetchFn as any,
      }),
    ).rejects.toThrow('no text');
  });

  it('propagates network failures', async () => {
    const fetchFn = jest
      .fn()
      .mockRejectedValue(new TypeError('Network request failed'));
    await expect(
      transcribeCloudAudio('/docs/stt/recording.m4a', target, {
        fetchFn: fetchFn as any,
      }),
    ).rejects.toThrow('Network request failed');
  });

  it('normalizes decibel metering values into [0, 1]', () => {
    expect(normalizeMeteringDb(undefined)).toBeUndefined();
    expect(normalizeMeteringDb(Number.NaN)).toBeUndefined();
    expect(normalizeMeteringDb(-80)).toBe(0);
    expect(normalizeMeteringDb(-60)).toBe(0);
    expect(normalizeMeteringDb(-30)).toBeCloseTo(0.5, 4);
    expect(normalizeMeteringDb(0)).toBe(1);
    expect(normalizeMeteringDb(10)).toBe(1);
  });

  it('enables metering when onAmplitude is supplied and cleans up on stop', async () => {
    let listener: ((meta: {currentMetering?: number}) => void) | undefined;
    const recorder = {
      startRecorder: jest.fn().mockResolvedValue('/docs/stt/recording.m4a'),
      stopRecorder: jest.fn().mockResolvedValue('/docs/stt/recording.m4a'),
      addRecordBackListener: jest.fn(cb => {
        listener = cb;
      }),
      removeRecordBackListener: jest.fn(),
    };
    const onAmplitude = jest.fn();
    await startCloudRecording({
      recorder,
      documentDirectoryPath: '/docs',
      onAmplitude,
    });
    expect(recorder.startRecorder).toHaveBeenCalledWith(
      '/docs/stt/recording.m4a',
      CLOUD_RECORDER_AUDIO_SET,
      true,
    );
    listener?.({currentMetering: -30});
    expect(onAmplitude).toHaveBeenCalledWith(0.5);
    await stopCloudRecording({recorder});
    expect(recorder.removeRecordBackListener).toHaveBeenCalledTimes(1);
  });
});
