import {SandboxHostHandle, SandboxHostRun, WebViewSandboxRunner} from '../WebViewSandboxRunner';
import {SANDBOX_MESSAGE_TYPE} from '../types';

class FakeHost implements SandboxHostHandle {
  runs: SandboxHostRun[] = [];
  stopped: string[] = [];
  start = jest.fn((run: SandboxHostRun) => {
    this.runs.push(run);
  });
  stop = jest.fn((id: string) => {
    this.stopped.push(id);
  });
  get current(): SandboxHostRun {
    return this.runs[this.runs.length - 1];
  }
  deliver(payload: Record<string, any>) {
    this.current.onMessage(JSON.stringify(payload));
  }
}

/** Flush the runner's internal queue microtasks so a run reaches the host. */
const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

describe('WebViewSandboxRunner', () => {
  it('resolves an error result when no host is mounted', async () => {
    const runner = new WebViewSandboxRunner();
    const result = await runner.run({language: 'javascript', code: 'return 1'});
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/host is not mounted/);
  });

  it('settles a run from a valid host message and stops the host', async () => {
    const runner = new WebViewSandboxRunner();
    const host = new FakeHost();
    runner.registerHost(host);

    const pending = runner.run({language: 'javascript', code: 'return 42'});
    await flush();
    expect(host.start).toHaveBeenCalledTimes(1);
    expect(host.current.html).toContain('return 42');
    expect(host.current.html).toContain("default-src 'none'");

    host.deliver({
      type: SANDBOX_MESSAGE_TYPE,
      id: host.current.id,
      ok: true,
      value: '42',
      logs: [{level: 'log', text: 'hi'}],
    });

    const result = await pending;
    expect(result.ok).toBe(true);
    expect(result.value).toBe('42');
    expect(result.logs).toEqual([{level: 'log', text: 'hi'}]);
    expect(host.stop).toHaveBeenCalledWith(host.current.id);
  });

  it('ignores messages for other runs and malformed payloads', async () => {
    const runner = new WebViewSandboxRunner();
    const host = new FakeHost();
    runner.registerHost(host);

    const pending = runner.run({language: 'javascript', code: 'return 1'});
    await flush();

    host.deliver({
      type: SANDBOX_MESSAGE_TYPE,
      id: 'someone-else',
      ok: true,
      value: 'wrong',
      logs: [],
    });
    host.current.onMessage('{broken json');
    host.current.onMessage('x'.repeat(40000));

    let settled = false;
    void pending.then(() => {
      settled = true;
    });
    await flush();
    expect(settled).toBe(false);

    host.deliver({
      type: SANDBOX_MESSAGE_TYPE,
      id: host.current.id,
      ok: true,
      value: '1',
      logs: [],
    });
    await expect(pending).resolves.toMatchObject({ok: true, value: '1'});
  });

  it('settles with the harness error payload', async () => {
    const runner = new WebViewSandboxRunner();
    const host = new FakeHost();
    runner.registerHost(host);

    const pending = runner.run({language: 'javascript', code: 'throw 1'});
    await flush();
    host.deliver({
      type: SANDBOX_MESSAGE_TYPE,
      id: host.current.id,
      ok: false,
      value: '',
      logs: [],
      error: 'TypeError: boom',
    });
    await expect(pending).resolves.toMatchObject({
      ok: false,
      error: 'TypeError: boom',
    });
  });

  it('settles with an error when the host reports a WebView error', async () => {
    const runner = new WebViewSandboxRunner();
    const host = new FakeHost();
    runner.registerHost(host);

    const pending = runner.run({language: 'javascript', code: 'return 1'});
    await flush();
    host.current.onError(new Error('load failed'));
    await expect(pending).resolves.toMatchObject({
      ok: false,
      error: expect.stringContaining('load failed'),
    });
  });

  it('times out, stops the host, and reports a timeout error (fake timers)', async () => {
    jest.useFakeTimers();
    try {
      const runner = new WebViewSandboxRunner();
      const host = new FakeHost();
      runner.registerHost(host);

      const pending = runner.run({
        language: 'javascript',
        code: 'while (true) {}',
        timeoutMs: 3000,
      });
      await flush();
      expect(host.start).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(3000);
      const result = await pending;
      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/timed out after 3000ms/);
      expect(host.stop).toHaveBeenCalledWith(host.current.id);
    } finally {
      jest.useRealTimers();
    }
  });

  it('serializes concurrent runs', async () => {
    const runner = new WebViewSandboxRunner();
    const host = new FakeHost();
    runner.registerHost(host);

    const first = runner.run({language: 'javascript', code: 'return 1'});
    const second = runner.run({language: 'javascript', code: 'return 2'});
    await flush();
    // Only the first run has reached the host.
    expect(host.start).toHaveBeenCalledTimes(1);

    host.deliver({
      type: SANDBOX_MESSAGE_TYPE,
      id: host.current.id,
      ok: true,
      value: '1',
      logs: [],
    });
    await expect(first).resolves.toMatchObject({value: '1'});

    await flush();
    expect(host.start).toHaveBeenCalledTimes(2);
    host.deliver({
      type: SANDBOX_MESSAGE_TYPE,
      id: host.current.id,
      ok: true,
      value: '2',
      logs: [],
    });
    await expect(second).resolves.toMatchObject({value: '2'});
  });

  it('unregistering the host restores the no-host error', async () => {
    const runner = new WebViewSandboxRunner();
    const host = new FakeHost();
    const unregister = runner.registerHost(host);
    expect(runner.hasHost()).toBe(true);
    unregister();
    expect(runner.hasHost()).toBe(false);
    const result = await runner.run({language: 'javascript', code: 'return 1'});
    expect(result.ok).toBe(false);
  });
});
