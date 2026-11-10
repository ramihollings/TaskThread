import axios from 'axios';
import {submitBenchmark} from '../benchmark';
import {DeviceInfo, BenchmarkResult} from '../../utils/types';

jest.mock('axios');

const mockedAxios = axios as jest.Mocked<typeof axios>;

// M1: server-free fork. submitBenchmark is a local stub — it must resolve
// without any network call (the proprietary Firebase Functions backend and
// App Check attestation were removed).
describe('submitBenchmark (server-free stub)', () => {
  const mockDeviceInfo: DeviceInfo = {
    model: 'Test Phone',
    systemName: 'iOS',
    systemVersion: '16.0',
    brand: 'Apple',
    cpuArch: ['arm64'],
    isEmulator: false,
    version: '16.0',
    buildNumber: '20A362',
    device: 'iPhone14,2',
    deviceId: 'test-device-id',
    totalMemory: 6144,
    chipset: 'Apple A15',
    cpu: 'hexa-core',
    cpuDetails: {
      cores: 6,
      processors: [
        {
          processor: '0',
          'model name': 'Apple A15',
          'cpu MHz': '3200',
          vendor_id: 'Apple A15',
        },
      ],
      socModel: 'Apple A15',
      features: ['fp16', 'neon'],
      hasFp16: true,
      hasDotProd: true,
      hasSve: false,
      hasI8mm: true,
    },
  };

  const mockBenchmarkResult: BenchmarkResult = {
    config: {
      pp: 1,
      tg: 1,
      pl: 512,
      nr: 3,
      label: 'Test Config',
    },
    modelDesc: 'Test Model',
    modelSize: 1000000,
    modelNParams: 7000000000,
    ppAvg: 20.5,
    ppStd: 1.2,
    tgAvg: 30.5,
    tgStd: 2.1,
    timestamp: new Date().toISOString(),
    modelId: 'test-model-id',
    modelName: 'Test Model',
    filename: 'test-model.gguf',
    uuid: 'test-uuid',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('resolves with a stub response and makes no network call', async () => {
    const result = await submitBenchmark(mockDeviceInfo, mockBenchmarkResult);

    expect(result).toEqual({message: 'ok', id: 0});
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('never rejects, even without connectivity', async () => {
    await expect(
      submitBenchmark(mockDeviceInfo, mockBenchmarkResult),
    ).resolves.toEqual({message: 'ok', id: 0});
  });
});
