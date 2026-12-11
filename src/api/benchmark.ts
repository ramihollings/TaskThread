/**
 * Benchmark submission — supports Firebase Cloud Functions (`/v1/benchmarks`)
 * when online and `Stay on this device` (`localOnly`) is off, while falling
 * back safely to local-only persistence when offline or unconfigured.
 */

import {
  isContentNetworkAllowed,
  withContentRequest,
} from '../services/privacy/contentPolicy';
import {resolveFirebaseEnvironmentConfig} from '../services/firebase';
import {BenchmarkResult, DeviceInfo} from '../utils/types';

export interface BenchmarkReceiverConfig {
  endpoint?: string;
}

export const benchmarkReceiverConfig: BenchmarkReceiverConfig = {
  endpoint: undefined,
};

/**
 * Submits benchmark data to Firebase Cloud Functions when configured and permitted,
 * or resolves locally when offline / server-free.
 */
export async function submitBenchmark(
  deviceInfo: DeviceInfo,
  benchmarkResult: BenchmarkResult,
  endpoint: string | undefined = benchmarkReceiverConfig.endpoint,
  fetcher: typeof fetch = fetch,
): Promise<{message: string; id: number | string}> {
  if (endpoint && isContentNetworkAllowed()) {
    try {
      const response = await withContentRequest(
        'Submitting benchmark to Firebase',
        signal =>
          fetcher(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              deviceInfo,
              benchmarkResult,
              projectId: resolveFirebaseEnvironmentConfig().projectId,
            }),
            signal,
          }),
      );
      if (response.ok) {
        const payload = JSON.parse(await response.text());
        if (payload && payload.id) {
          return {message: 'accepted', id: payload.id};
        }
      }
    } catch {
      // Fall through to local acknowledgement so UI flow continues cleanly.
    }
  }
  return {message: 'ok', id: 0};
}
