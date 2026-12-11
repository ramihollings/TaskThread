export const DEFAULT_CONCURRENCY_LIMIT = 4;

/**
 * Runs an async worker across `items` with a bounded number of in-flight tasks
 * and `Promise.allSettled` isolation so one failure never cancels sibling tasks.
 * Returned results preserve the exact index order of `items`.
 */
export async function runWithConcurrency<T, R>(
  items: readonly T[],
  worker: (item: T, index: number) => Promise<R>,
  concurrency: number = DEFAULT_CONCURRENCY_LIMIT,
): Promise<PromiseSettledResult<R>[]> {
  if (items.length === 0) {
    return [];
  }
  const normalized =
    Number.isFinite(concurrency) && concurrency >= 1
      ? Math.floor(concurrency)
      : DEFAULT_CONCURRENCY_LIMIT;
  const limit = Math.min(normalized, items.length);
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let nextIndex = 0;

  const runWorker = async (): Promise<void> => {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex++;
      try {
        const value = await worker(items[currentIndex], currentIndex);
        results[currentIndex] = {status: 'fulfilled', value};
      } catch (reason) {
        results[currentIndex] = {status: 'rejected', reason};
      }
    }
  };

  await Promise.allSettled(Array.from({length: limit}, () => runWorker()));
  return results;
}
