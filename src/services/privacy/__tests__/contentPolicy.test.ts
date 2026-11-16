import {
  applyContentPolicy,
  assertContentNetworkAllowed,
  isContentNetworkAllowed,
  registerContentRequest,
  withContentRequest,
} from '../contentPolicy';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => {
    resolve = done;
  });
  return {promise, resolve};
};

describe('content privacy boundary', () => {
  it('is closed until hydration, including when the provisional setting is off', () => {
    applyContentPolicy({hydrated: false, localOnly: false});
    expect(isContentNetworkAllowed()).toBe(false);
    expect(() => assertContentNetworkAllowed('Cloud chat')).toThrow(
      'preference has loaded',
    );
  });

  it('does not dispatch when local-only is enabled', async () => {
    applyContentPolicy({hydrated: true, localOnly: true});
    const dispatch = jest.fn();
    await expect(withContentRequest('Audio upload', dispatch)).rejects.toThrow(
      'Stay on this device',
    );
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('cancels all active requests even if a native cancellation throws', () => {
    const broken = registerContentRequest('First request', () => {
      throw new Error('native error');
    });
    const cancelled = jest.fn();
    const second = registerContentRequest('Second request', cancelled);
    applyContentPolicy({hydrated: true, localOnly: true});
    expect(cancelled).toHaveBeenCalledTimes(1);
    broken();
    second();
  });

  it('aborts an in-flight request and rejects stale results even after switching back online', async () => {
    const response = deferred<string>();
    let signal: AbortSignal | undefined;
    const result = withContentRequest('Search', async s => {
      signal = s;
      return response.promise;
    });
    applyContentPolicy({hydrated: true, localOnly: true});
    expect(signal?.aborted).toBe(true);
    applyContentPolicy({hydrated: true, localOnly: false});
    response.resolve('stale answer');
    await expect(result).rejects.toThrow('cancelled');
  });

  it('propagates caller cancellation and removes listeners after completion', async () => {
    const controller = new AbortController();
    controller.abort();
    const dispatch = jest.fn();
    await expect(
      withContentRequest('Page', dispatch, controller.signal),
    ).rejects.toThrow('cancelled');
    expect(dispatch).not.toHaveBeenCalled();
    let signal: AbortSignal | undefined;
    expect(
      await withContentRequest('Page', async s => {
        signal = s;
        return 42;
      }),
    ).toBe(42);
    applyContentPolicy({hydrated: true, localOnly: true});
    expect(signal?.aborted).toBe(false);
  });
});
