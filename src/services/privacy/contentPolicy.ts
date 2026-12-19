/**
 * Content egress guard. Model/catalog downloads and account setup are outside
 * this boundary: they do not receive conversation/document/audio content.
 * The default is deliberately closed until persisted preferences hydrate.
 */
export type ContentPolicyState = {hydrated: boolean; localOnly: boolean};
let state: ContentPolicyState = {hydrated: false, localOnly: true};
const listeners = new Set<() => void>();

export class ContentNetworkBlockedError extends Error {
  constructor(operation: string) {
    super(
      state.hydrated
        ? `${operation} is paused by Stay on this device. Use a downloaded model or change this setting in Settings.`
        : `${operation} is paused until your privacy preference has loaded. Open Settings to retry.`,
    );
    this.name = 'ContentNetworkBlockedError';
  }
}

export function isContentNetworkAllowed(): boolean {
  return state.hydrated && !state.localOnly;
}

export function assertContentNetworkAllowed(operation: string): void {
  if (!isContentNetworkAllowed()) {
    throw new ContentNetworkBlockedError(operation);
  }
}

/** Store-only publication point; also allows isolated policy tests. */
export function applyContentPolicy(next: ContentPolicyState): void {
  state = {...next};
  if (state.localOnly || !state.hydrated) {
    // Revoke the native schedule too, even if Inbox has never mounted.
    try {
      const feed = require('../../specs/NativeInterestFeed')
        .default as typeof import('../../specs/NativeInterestFeed').default;
      void feed?.setScheduled?.([])?.catch(() => {});
    } catch {
      /* Native scheduling unavailable on this platform. */
    }
    // Resolve the optional bridge only after the policy is set. An empty
    // identifier cancels all pending reminders on this phone.
    try {
      const bridge = require('../../specs/NativeFirebaseBridge')
        .default as typeof import('../../specs/NativeFirebaseBridge').default;
      bridge?.cancelAgreementReminder?.('')?.catch(() => {});
    } catch {
      // Keep cancelling other requests if the optional bridge is unavailable.
    }
  }
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      // One broken native cancellation cannot prevent other requests closing.
    }
  }
}

export function subscribeContentPolicy(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Register before dispatch; enabling local-only cancels in-flight work. */
export function registerContentRequest(
  operation: string,
  cancel: () => void,
): () => void {
  assertContentNetworkAllowed(operation);
  return subscribeContentPolicy(() => {
    if (!isContentNetworkAllowed()) {
      cancel();
    }
  });
}

/** Guard both dispatch and response, and pass cancellation to native fetch. */
export async function withContentRequest<T>(
  operation: string,
  request: (signal: AbortSignal) => Promise<T>,
  parentSignal?: AbortSignal | null,
): Promise<T> {
  const controller = new AbortController();
  const dispose = registerContentRequest(operation, () => controller.abort());
  const abort = () => controller.abort();
  parentSignal?.addEventListener('abort', abort, {once: true});
  try {
    if (parentSignal?.aborted) {
      controller.abort();
    }
    if (controller.signal.aborted) {
      throw new Error(`${operation} cancelled`);
    }
    const result = await request(controller.signal);
    assertContentNetworkAllowed(operation);
    if (controller.signal.aborted) {
      throw new Error(`${operation} cancelled`);
    }
    return result;
  } finally {
    dispose();
    parentSignal?.removeEventListener('abort', abort);
  }
}
