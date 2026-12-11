import {DEFAULT_CONCURRENCY_LIMIT, runWithConcurrency} from '../concurrency';

const delay = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms));

describe('runWithConcurrency', () => {
  it('returns an empty array for empty input', async () => {
    const worker = jest.fn();
    const results = await runWithConcurrency([], worker);
    expect(results).toEqual([]);
    expect(worker).not.toHaveBeenCalled();
  });

  it('caps in-flight tasks at DEFAULT_CONCURRENCY_LIMIT (4) by default', async () => {
    let inFlight = 0;
    let peakInFlight = 0;
    const items = [0, 1, 2, 3, 4, 5, 6, 7];

    const results = await runWithConcurrency(items, async item => {
      inFlight++;
      peakInFlight = Math.max(peakInFlight, inFlight);
      await delay(20);
      inFlight--;
      return item * 2;
    });

    expect(DEFAULT_CONCURRENCY_LIMIT).toBe(4);
    expect(peakInFlight).toBe(4);
    expect(results).toEqual(
      items.map(item => ({status: 'fulfilled', value: item * 2})),
    );
  });

  it('preserves original item order even when tasks complete out of order', async () => {
    const delays = [60, 10, 40, 5];
    const results = await runWithConcurrency(
      delays,
      async (ms, idx) => {
        await delay(ms);
        return `item-${idx}`;
      },
      4,
    );

    expect(results).toEqual([
      {status: 'fulfilled', value: 'item-0'},
      {status: 'fulfilled', value: 'item-1'},
      {status: 'fulfilled', value: 'item-2'},
      {status: 'fulfilled', value: 'item-3'},
    ]);
  });

  it('isolates task failures via Promise.allSettled semantics without cancelling siblings', async () => {
    const completed: number[] = [];
    const results = await runWithConcurrency(
      [1, 2, 3, 4, 5],
      async item => {
        await delay(10);
        if (item === 2) {
          throw new Error('boom-2');
        }
        completed.push(item);
        return item;
      },
      3,
    );

    expect(completed.sort()).toEqual([1, 3, 4, 5]);
    expect(results[0]).toEqual({status: 'fulfilled', value: 1});
    expect(results[1].status).toBe('rejected');
    expect((results[1] as PromiseRejectedResult).reason).toBeInstanceOf(Error);
    expect((results[1] as PromiseRejectedResult).reason.message).toBe('boom-2');
    expect(results[2]).toEqual({status: 'fulfilled', value: 3});
    expect(results[3]).toEqual({status: 'fulfilled', value: 4});
    expect(results[4]).toEqual({status: 'fulfilled', value: 5});
  });
});
