import {
  buildBrowserScript,
  parseBrowserMessage,
  truncateBrowserResult,
} from '../protocol';
import {BROWSER_MESSAGE_TYPE, MAX_PAGE_TEXT_CHARS} from '../types';

describe('buildBrowserScript', () => {
  it('builds a click script that resolves the target and posts one result', () => {
    const script = buildBrowserScript('run-1', {
      kind: 'click',
      target: 'Sign in',
    });
    expect(script).toContain('var __bmId = "run-1"');
    expect(script).toContain('__bmResolve(target)');
    expect(script).toContain('"Sign in"');
    expect(script).toContain('window.ReactNativeWebView.postMessage');
    expect(script).toContain(`"${BROWSER_MESSAGE_TYPE}"`);
  });

  it('builds a type script carrying target and text', () => {
    const script = buildBrowserScript('run-2', {
      kind: 'type',
      target: 'Search',
      text: 'hotels in Lisbon',
    });
    expect(script).toContain('"Search"');
    expect(script).toContain('"hotels in Lisbon"');
    expect(script).toContain('passwordField');
  });

  it('builds an extract script with and without a selector', () => {
    const withSelector = buildBrowserScript('run-3', {
      kind: 'extract',
      selector: 'main article',
    });
    expect(withSelector).toContain('"main article"');
    expect(withSelector).toContain('__bmSnapshot(selector)');
    const without = buildBrowserScript('run-4', {kind: 'extract'});
    expect(without).toContain('var selector = null');
  });

  it('escapes payloads so a hostile target/text cannot break the script', () => {
    const script = buildBrowserScript('run-5', {
      kind: 'type',
      target: 'x',
      text: 'a"b</script><script>alert(1)</script>',
    });
    expect(script).not.toContain('</script');
    expect(script).toContain('\\u003c/script');
  });
});

describe('parseBrowserMessage', () => {
  const wrap = (payload: Record<string, unknown>) =>
    JSON.stringify({type: BROWSER_MESSAGE_TYPE, id: 'run-1', ...payload});

  it('parses a valid page result and normalizes fields', () => {
    const result = parseBrowserMessage(
      wrap({
        ok: true,
        page: {url: 'https://a.b', title: 'T', text: 'body', truncated: false},
      }),
      'run-1',
    );
    expect(result).toEqual({
      ok: true,
      page: {url: 'https://a.b', title: 'T', text: 'body', truncated: false},
    });
  });

  it('parses an action result with element label and password flag', () => {
    const result = parseBrowserMessage(
      wrap({ok: true, elementLabel: 'Password', passwordField: true}),
      'run-1',
    );
    expect(result).toEqual({
      ok: true,
      elementLabel: 'Password',
      passwordField: true,
    });
  });

  it('keeps an error message, and defaults one when missing', () => {
    expect(
      parseBrowserMessage(wrap({ok: false, error: 'no match'}), 'run-1'),
    ).toEqual({ok: false, error: 'no match'});
    expect(parseBrowserMessage(wrap({ok: false}), 'run-1')).toEqual({
      ok: false,
      error: 'browser action failed',
    });
  });

  it('rejects wrong id, wrong type, malformed JSON, and non-strings', () => {
    expect(parseBrowserMessage(wrap({ok: true}), 'other-id')).toBeNull();
    expect(
      parseBrowserMessage(
        JSON.stringify({type: 'sandbox-result', id: 'run-1', ok: true}),
        'run-1',
      ),
    ).toBeNull();
    expect(parseBrowserMessage('not json', 'run-1')).toBeNull();
    expect(parseBrowserMessage('', 'run-1')).toBeNull();
    expect(parseBrowserMessage(42 as any, 'run-1')).toBeNull();
    expect(parseBrowserMessage(wrap({ok: 'yes'}), 'run-1')).toBeNull();
  });

  it('rejects oversized payloads', () => {
    const big = wrap({ok: true, page: {text: 'x'.repeat(40_000)}});
    expect(parseBrowserMessage(big, 'run-1')).toBeNull();
  });

  it('truncates page text to the cap and flags it', () => {
    const result = parseBrowserMessage(
      wrap({
        ok: true,
        page: {
          url: 'https://a.b',
          title: '',
          text: 'y'.repeat(MAX_PAGE_TEXT_CHARS + 500),
          truncated: false,
        },
      }),
      'run-1',
    );
    expect(result?.page?.text.length).toBe(MAX_PAGE_TEXT_CHARS);
    expect(result?.page?.truncated).toBe(true);
  });
});

describe('truncateBrowserResult', () => {
  it('leaves results without a page untouched', () => {
    const result = {ok: true, elementLabel: 'OK'};
    expect(truncateBrowserResult(result)).toBe(result);
  });

  it('leaves short page text untouched', () => {
    const result = {
      ok: true,
      page: {url: 'u', title: 't', text: 'short', truncated: false},
    };
    expect(truncateBrowserResult(result)).toBe(result);
  });
});
