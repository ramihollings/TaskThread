import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

/**
 * Loopback redirect listener for the sideload-only OSS "Sign in with
 * ChatGPT" test (see ossLoopback.ts). Android-only in practice: the
 * native module binds 127.0.0.1 only and serves a single callback.
 * The spec is codegen'd (TaskThreadSpecs, com.taskthread.app.specs) like
 * NativeKeepAwake; the Kotlin implementation is LoopbackModule.kt.
 * JS must lazy-require this module (see ossLoopback.ts) so Jest and
 * prod imports never touch the native registry.
 */
export interface LoopbackCallbackResult {
  code?: string;
  state?: string;
  client_id?: string;
  error?: string;
  error_description?: string;
}

export interface Spec extends TurboModule {
  /** Bind 127.0.0.1 on an ephemeral port; resolves with the port. */
  startListener(): Promise<number>;
  /**
   * Wait for the first request to /auth/callback (other paths get a
   * 404 and keep waiting). Resolves once, then the listener stops.
   * Rejects on timeout or on stopListener() cancellation.
   */
  waitForCallback(timeoutMs: number): Promise<LoopbackCallbackResult>;
  /** Stop the listener; idempotent. Resolves true when stopped. */
  stopListener(): Promise<boolean>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('LoopbackModule');
