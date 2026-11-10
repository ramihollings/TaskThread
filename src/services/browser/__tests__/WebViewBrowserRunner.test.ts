import {
  BrowserHostHandle,
  WebViewBrowserRunner,
} from '../WebViewBrowserRunner';
import {ACTION_SETTLE_MS, BROWSER_MESSAGE_TYPE} from '../types';

class FakeHost implements BrowserHostHandle {
  loadedUrls: string[] = [];
  injected: string[] = [];
  loadUrl(url: string): void {
    this.loadedUrls.push(url);
  }
  injectJavaScript(script: string): void {
    this.injected.push(script);
  }
}

/** Extract the run id baked into an injected script. */
const scriptId = (script: string): string => {
  const match = /var __bmId = "([^"]+)"/.exec(script);
  if (!match) {
    throw new Error('script carries no run id');
  }
  return match[1];
};

const page = {
  url: 'https://example.com/',
  title: 'Example',
  text: 'hello page',
  truncated: false,
};

describe('WebViewBrowserRunner', () => {
  let runner: WebViewBrowserRunner;
  let host: FakeHost;

  beforeEach(() => {
    jest.useFakeTimers();
    runner = new WebViewBrowserRunner();
    host = new FakeHost();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const flush = () => jest.advanceTimersByTimeAsync(0);

  /** Respond to the i-th injected script as the page would. */
  const respond = (index: number, payload: Record<string, unknown>) => {
    runner.handleMessage(
      JSON.stringify({
        type: BROWSER_MESSAGE_TYPE,
        id: scriptId(host.injected[index]),
        ...payload,
      }),
    );
  };

  /** Drive a full successful navigate; leaves the session on the page. */
  const navigateOk = async () => {
    const pending = runner.navigate('https://example.com');
    await flush();
    runner.notifyLoadEnd();
    await flush();
    respond(host.injected.length - 1, {ok: true, page});
    return pending;
  };

  it('reports an error when no host is mounted', async () => {
    const orphan = new WebViewBrowserRunner();
    await expect(orphan.navigate('https://example.com')).resolves.toMatchObject(
      {ok: false, error: expect.stringContaining('not mounted')},
    );
    await expect(orphan.click('x')).resolves.toMatchObject({
      ok: false,
      error: expect.stringContaining('not mounted'),
    });
  });

  it('navigate loads the URL, snapshots the page, and tracks it', async () => {
    runner.registerHost(host);
    const result = await navigateOk();
    expect(host.loadedUrls).toEqual(['https://example.com']);
    expect(result).toMatchObject({ok: true, page});
    // The snapshot's URL (post-redirect form) wins over the requested one.
    expect(runner.getCurrentUrl()).toBe('https://example.com/');
  });

  it('navigate surfaces a load error', async () => {
    runner.registerHost(host);
    const pending = runner.navigate('https://missing.example');
    await flush();
    runner.notifyLoadError(new Error('net::ERR_NAME_NOT_RESOLVED'));
    await expect(pending).resolves.toMatchObject({
      ok: false,
      error: expect.stringContaining('ERR_NAME_NOT_RESOLVED'),
    });
  });

  it('navigate times out when the load never finishes', async () => {
    runner.registerHost(host);
    const pending = runner.navigate('https://slow.example');
    await flush();
    await jest.advanceTimersByTimeAsync(30_001);
    await expect(pending).resolves.toMatchObject({
      ok: false,
      error: expect.stringContaining('timed out'),
    });
  });

  it('click/type/extract refuse before any page is loaded', async () => {
    runner.registerHost(host);
    for (const call of [
      () => runner.click('Sign in'),
      () => runner.type('Search', 'x'),
      () => runner.extract(),
    ]) {
      await expect(call()).resolves.toMatchObject({
        ok: false,
        error: expect.stringContaining('browser_navigate first'),
      });
    }
    expect(host.injected).toHaveLength(0);
  });

  it('click acts, settles, and returns a fresh snapshot', async () => {
    runner.registerHost(host);
    await navigateOk();
    const before = host.injected.length;

    const pending = runner.click('Sign in');
    await flush();
    expect(host.injected.length).toBe(before + 1);
    expect(host.injected[before]).toContain('"Sign in"');
    respond(before, {ok: true, elementLabel: 'Sign in'});

    await jest.advanceTimersByTimeAsync(ACTION_SETTLE_MS);
    expect(host.injected.length).toBe(before + 2);
    respond(before + 1, {
      ok: true,
      page: {...page, url: 'https://example.com/home', text: 'welcome'},
    });

    await expect(pending).resolves.toMatchObject({
      ok: true,
      elementLabel: 'Sign in',
      page: {url: 'https://example.com/home', text: 'welcome'},
    });
  });

  it('type passes the text through the injected script', async () => {
    runner.registerHost(host);
    await navigateOk();
    const before = host.injected.length;

    const pending = runner.type('Password', 'hunter2');
    await flush();
    expect(host.injected[before]).toContain('"hunter2"');
    respond(before, {ok: true, elementLabel: 'Password', passwordField: true});
    await jest.advanceTimersByTimeAsync(ACTION_SETTLE_MS);
    respond(before + 1, {ok: true, page});

    await expect(pending).resolves.toMatchObject({
      ok: true,
      elementLabel: 'Password',
      passwordField: true,
    });
  });

  it('extract reads the active page (with selector when given)', async () => {
    runner.registerHost(host);
    await navigateOk();
    const before = host.injected.length;

    const pending = runner.extract('main');
    await flush();
    expect(host.injected[before]).toContain('"main"');
    respond(before, {ok: true, page});
    await expect(pending).resolves.toMatchObject({ok: true, page});
  });

  it('ignores messages for other runs, then settles on its own', async () => {
    runner.registerHost(host);
    await navigateOk();
    const before = host.injected.length;

    const pending = runner.extract();
    await flush();
    runner.handleMessage(
      JSON.stringify({
        type: BROWSER_MESSAGE_TYPE,
        id: 'someone-else',
        ok: true,
        page,
      }),
    );
    respond(before, {ok: true, page: {...page, text: 'mine'}});
    await expect(pending).resolves.toMatchObject({
      ok: true,
      page: {text: 'mine'},
    });
  });

  it('an action that never replies times out', async () => {
    runner.registerHost(host);
    await navigateOk();
    const pending = runner.click('Ghost');
    await flush();
    await jest.advanceTimersByTimeAsync(15_001);
    await expect(pending).resolves.toMatchObject({
      ok: false,
      error: expect.stringContaining('timed out'),
    });
  });

  it('serializes concurrent actions', async () => {
    runner.registerHost(host);
    await navigateOk();
    const before = host.injected.length;

    const first = runner.click('One');
    const second = runner.click('Two');
    await flush();
    // Only the first action's script is in flight.
    expect(host.injected.length).toBe(before + 1);
    respond(before, {ok: true, elementLabel: 'One'});
    await jest.advanceTimersByTimeAsync(ACTION_SETTLE_MS);
    respond(before + 1, {ok: true, page});
    await first;

    await flush();
    expect(host.injected.length).toBe(before + 3);
    respond(before + 2, {ok: true, elementLabel: 'Two'});
    await jest.advanceTimersByTimeAsync(ACTION_SETTLE_MS);
    respond(before + 3, {ok: true, page});
    await expect(second).resolves.toMatchObject({
      ok: true,
      elementLabel: 'Two',
    });
  });
});
