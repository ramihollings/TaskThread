import {
  buildPythonSandboxHtml,
  buildSandboxHtml,
  buildSandboxHtmlForLanguage,
  parseSandboxMessage,
  truncateSandboxResult,
  withTimeout,
} from '../protocol';
import {
  MAX_MESSAGE_CHARS,
  SANDBOX_MESSAGE_TYPE,
  SandboxResult,
  SandboxTimeoutError,
} from '../types';

const okPayload = (overrides: Record<string, any> = {}) =>
  JSON.stringify({
    type: SANDBOX_MESSAGE_TYPE,
    id: 'run-1',
    ok: true,
    value: '42',
    logs: [{level: 'log', text: 'hello'}],
    ...overrides,
  });

describe('parseSandboxMessage', () => {
  it('accepts a valid ok payload', () => {
    const result = parseSandboxMessage(okPayload(), 'run-1');
    expect(result).not.toBeNull();
    expect(result!.ok).toBe(true);
    expect(result!.value).toBe('42');
    expect(result!.logs).toEqual([{level: 'log', text: 'hello'}]);
    expect(result!.error).toBeUndefined();
    expect(result!.truncated).toBe(false);
  });

  it('accepts a valid error payload', () => {
    const result = parseSandboxMessage(
      okPayload({
        ok: false,
        value: '',
        error: 'ReferenceError: x is not defined',
      }),
      'run-1',
    );
    expect(result).not.toBeNull();
    expect(result!.ok).toBe(false);
    expect(result!.error).toBe('ReferenceError: x is not defined');
  });

  it('fills a default error message when an error payload omits one', () => {
    const result = parseSandboxMessage(
      okPayload({ok: false, error: ''}),
      'run-1',
    );
    expect(result!.ok).toBe(false);
    expect(result!.error).toMatch(/sandbox execution failed/);
  });

  it('rejects a mismatched run id', () => {
    expect(parseSandboxMessage(okPayload(), 'other-run')).toBeNull();
    expect(parseSandboxMessage(okPayload({id: 'run-2'}), 'run-1')).toBeNull();
  });

  it('rejects a wrong message type', () => {
    expect(
      parseSandboxMessage(okPayload({type: 'something-else'}), 'run-1'),
    ).toBeNull();
  });

  it('rejects malformed JSON', () => {
    expect(parseSandboxMessage('{not json', 'run-1')).toBeNull();
    expect(parseSandboxMessage('', 'run-1')).toBeNull();
  });

  it('rejects non-string input', () => {
    expect(parseSandboxMessage(null, 'run-1')).toBeNull();
    expect(parseSandboxMessage(undefined, 'run-1')).toBeNull();
    expect(
      parseSandboxMessage({type: SANDBOX_MESSAGE_TYPE}, 'run-1'),
    ).toBeNull();
    expect(parseSandboxMessage(42, 'run-1')).toBeNull();
  });

  it('rejects oversized payloads before parsing', () => {
    expect(
      parseSandboxMessage('x'.repeat(MAX_MESSAGE_CHARS + 1), 'run-1'),
    ).toBeNull();
    const bigJson = okPayload({value: 'v'.repeat(MAX_MESSAGE_CHARS)});
    expect(bigJson.length).toBeGreaterThan(MAX_MESSAGE_CHARS);
    expect(parseSandboxMessage(bigJson, 'run-1')).toBeNull();
  });

  it('rejects a non-boolean ok field', () => {
    expect(parseSandboxMessage(okPayload({ok: 'true'}), 'run-1')).toBeNull();
  });

  it('coerces unknown log levels and non-string values', () => {
    const result = parseSandboxMessage(
      okPayload({
        value: 42,
        logs: [
          {level: 'shout', text: 'a'},
          {level: 'warn', text: 7},
          'not-an-object',
          null,
        ],
      }),
      'run-1',
    );
    expect(result!.value).toBe('');
    expect(result!.logs).toEqual([
      {level: 'log', text: 'a'},
      {level: 'warn', text: ''},
    ]);
  });

  it('preserves the harness truncated flag', () => {
    const result = parseSandboxMessage(okPayload({truncated: true}), 'run-1');
    expect(result!.truncated).toBe(true);
  });
});

describe('truncateSandboxResult', () => {
  const base = (overrides: Partial<SandboxResult> = {}): SandboxResult => ({
    ok: true,
    value: '',
    logs: [],
    truncated: false,
    ...overrides,
  });

  it('leaves under-cap output untouched', () => {
    const result = base({value: '42', logs: [{level: 'log', text: 'hi'}]});
    const out = truncateSandboxResult(result, 8000);
    expect(out).toEqual(result);
    expect(out.truncated).toBe(false);
  });

  it('truncates an oversized value to the cap and flags it', () => {
    const out = truncateSandboxResult(base({value: 'v'.repeat(500)}), 100);
    expect(out.value.length).toBeLessThanOrEqual(100);
    expect(out.value).toContain('[truncated]');
    expect(out.truncated).toBe(true);
  });

  it('truncates oversized logs and drops entries past the budget', () => {
    const logs = Array.from({length: 10}, (_, i) => ({
      level: 'log' as const,
      text: `entry-${i}-${'x'.repeat(40)}`,
    }));
    const out = truncateSandboxResult(base({logs}), 100);
    const total =
      out.logs.reduce((sum, e) => sum + e.text.length, 0) + out.value.length;
    expect(total).toBeLessThanOrEqual(100);
    expect(out.logs.length).toBeLessThan(10);
    expect(out.truncated).toBe(true);
  });

  it('keeps combined logs + value within the cap', () => {
    const out = truncateSandboxResult(
      base({
        value: 'v'.repeat(300),
        logs: [{level: 'log', text: 'l'.repeat(300)}],
      }),
      200,
    );
    const total =
      out.logs.reduce((sum, e) => sum + e.text.length, 0) + out.value.length;
    expect(total).toBeLessThanOrEqual(200);
    expect(out.truncated).toBe(true);
  });
});

describe('buildSandboxHtml', () => {
  const html = buildSandboxHtml('return 1 + 1;', 'run-9');

  it('contains the strict CSP', () => {
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("script-src 'unsafe-inline'");
    expect(html).toContain("connect-src 'none'");
  });

  it('does not allow eval', () => {
    expect(html).not.toContain('unsafe-eval');
  });

  it('contains no external URLs', () => {
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toMatch(/src\s*=\s*"http/);
  });

  it('inlines the user code, the run id, and the result protocol', () => {
    expect(html).toContain('return 1 + 1;');
    expect(html).toContain('"run-9"');
    expect(html).toContain('sandbox-result');
    expect(html).toContain('ReactNativeWebView.postMessage');
    expect(html).toContain('console');
  });

  it('escapes a closing script tag inside user code', () => {
    const withTag = buildSandboxHtml('return "</script><b>x</b>";', 'run-1');
    // Only the harness's own closing tag remains unescaped.
    expect(withTag.match(/<\/script>/g)).toHaveLength(1);
    expect(withTag).toContain('<\\/script>');
  });

  it('builds a Python stub harness that settles with an error', () => {
    const py = buildPythonSandboxHtml('print(1)', 'run-2');
    expect(py).toContain("default-src 'none'");
    expect(py).toContain('sandbox-result');
    expect(py).toContain('not available in this build');
    expect(buildSandboxHtmlForLanguage('python', 'print(1)', 'run-2')).toBe(py);
    expect(
      buildSandboxHtmlForLanguage('javascript', 'return 1;', 'run-2'),
    ).toContain('return 1;');
  });
});

describe('withTimeout', () => {
  it('resolves when the promise settles first', async () => {
    await expect(withTimeout(Promise.resolve('done'), 1000)).resolves.toBe(
      'done',
    );
  });

  it('passes through a rejection that beats the timeout', async () => {
    await expect(
      withTimeout(Promise.reject(new Error('boom')), 1000),
    ).rejects.toThrow('boom');
  });

  it('rejects with SandboxTimeoutError after the deadline (fake timers)', async () => {
    jest.useFakeTimers();
    try {
      const never = new Promise<string>(() => {});
      const wrapped = withTimeout(never, 5000);
      // Attach the rejection assertion before advancing time, then await both.
      await Promise.all([
        expect(wrapped).rejects.toBeInstanceOf(SandboxTimeoutError),
        jest.advanceTimersByTimeAsync(5000),
      ]);
    } finally {
      jest.useRealTimers();
    }
  });
});
