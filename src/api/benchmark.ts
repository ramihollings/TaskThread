/**
 * Benchmark submission — M1 server-free stub.
 *
 * The original implementation POSTed benchmark results to NovaMind's
 * proprietary Firebase Functions backend (with Firebase App Check
 * attestation). That backend is gone in the server-free fork, so this
 * function is a local no-op that logs and resolves. The BenchmarkScreen
 * flow (marking a result as submitted locally) keeps working without
 * network calls.
 */

import {BenchmarkResult, DeviceInfo} from '../utils/types';

/**
 * Submits benchmark data — server-free stub (no-op).
 */
export async function submitBenchmark(
  deviceInfo: DeviceInfo,
  benchmarkResult: BenchmarkResult,
): Promise<{message: string; id: number}> {
  // Server-free fork: no backend to receive this. Log locally and resolve
  // so the benchmark UI flow behaves as before.
  console.log('[server-free] benchmark result not sent (no backend):', {
    deviceInfo,
    benchmarkResult,
  });
  return {message: 'ok', id: 0};
}
