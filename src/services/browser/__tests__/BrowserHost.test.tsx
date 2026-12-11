import {applyContentPolicy} from '../../privacy/contentPolicy';
import React from 'react';
import {act, render} from '@testing-library/react-native';

import {BrowserHost} from '../BrowserHost';
import * as browserProtocol from '../protocol';
import {BROWSER_MESSAGE_TYPE} from '../types';
import {
  getDefaultBrowserRunner,
  resetDefaultBrowserRunner,
} from '../WebViewBrowserRunner';

jest.mock('react-native-webview', () => {
  const MockReact = require('react');
  const {View} = require('react-native');
  // Keep the native bridge's ref contract so these host tests can complete
  // an injected action, instead of failing because a View has no bridge.
  const WebView = MockReact.forwardRef(function MockWebView(
    props: any,
    ref: any,
  ) {
    MockReact.useImperativeHandle(ref, () => ({
      injectJavaScript: jest.fn(),
      stopLoading: jest.fn(),
    }));
    return MockReact.createElement(View, props);
  });
  return {__esModule: true, WebView, default: WebView};
});

describe('BrowserHost', () => {
  beforeEach(() => {
    resetDefaultBrowserRunner();
  });

  afterEach(() => {
    resetDefaultBrowserRunner();
  });

  it('renders nothing until the first navigate', () => {
    const {queryByTestId} = render(<BrowserHost />);
    expect(queryByTestId('browser-host')).toBeNull();
    expect(queryByTestId('browser-webview')).toBeNull();
    expect(getDefaultBrowserRunner().hasHost()).toBe(true);
  });

  it('mounts the session WebView on navigate with the browser envelope', async () => {
    const {queryByTestId} = render(<BrowserHost />);
    const runner = getDefaultBrowserRunner();

    let pending!: ReturnType<typeof runner.navigate>;
    await act(async () => {
      pending = runner.navigate('https://example.com');
    });
    const webview = queryByTestId('browser-webview');
    expect(webview).not.toBeNull();
    expect(webview!.props.source).toEqual({uri: 'https://example.com'});
    expect(webview!.props.javaScriptEnabled).toBe(true);
    // Real sites need storage/cookies; file access stays off.
    expect(webview!.props.domStorageEnabled).toBe(true);
    expect(webview!.props.allowFileAccess).toBe(false);
    expect(webview!.props.allowUniversalAccessFromFileURLs).toBe(false);
    expect(webview!.props.setSupportMultipleWindows).toBe(false);

    const guard = webview!.props.onShouldStartLoadWithRequest;
    expect(guard({url: 'https://example.com/page'})).toBe(true);
    expect(guard({url: 'http://example.com'})).toBe(false);
    expect(guard({url: 'http://localhost:8080/page'})).toBe(true);
    expect(guard({url: 'http://127.0.0.1:3000/'})).toBe(true);
    expect(guard({url: 'http://10.0.2.2:1234/'})).toBe(true);
    expect(guard({url: 'http://192.168.1.50:8080/'})).toBe(true);
    expect(guard({url: 'http://ollama.local:11434/'})).toBe(true);
    expect(guard({url: 'about:blank'})).toBe(true);
    // eslint-disable-next-line no-script-url -- Deliberately unsafe URL verifies that navigation rejects script execution.
    expect(guard({url: 'javascript:alert(1)'})).toBe(false);
    expect(guard({url: 'data:text/html,<h1>x</h1>'})).toBe(false);
    expect(guard({url: 'file:///etc/passwd'})).toBe(false);
    expect(guard({url: 'https://user:pass@example.com/'})).toBe(false);
    expect(guard({url: 'http://user:pass@localhost:8080/'})).toBe(false);

    // Finish the test-owned load through the host's real error callback.
    // Dropping the singleton alone leaves its 30-second deadline alive.
    await act(async () => {
      webview!.props.onError({nativeEvent: {description: 'Test load stopped'}});
      await expect(pending).resolves.toMatchObject({
        ok: false,
        error: expect.stringContaining('Test load stopped'),
      });
    });
  });

  it('forwards WebView events to the runner', async () => {
    const {queryByTestId} = render(<BrowserHost />);
    const runner = getDefaultBrowserRunner();
    const loadEnd = jest.spyOn(runner, 'notifyLoadEnd');
    const nav = jest.spyOn(runner, 'notifyNavigation');
    const message = jest.spyOn(runner, 'handleMessage');
    const buildScript = jest.spyOn(browserProtocol, 'buildBrowserScript');

    let pending!: ReturnType<typeof runner.navigate>;
    await act(async () => {
      pending = runner.navigate('https://example.com');
    });
    const webview = queryByTestId('browser-webview');
    expect(webview).not.toBeNull();
    await act(async () => {
      webview!.props.onNavigationStateChange({
        url: 'https://example.com/',
        title: 'Example',
      });
      webview!.props.onLoadEnd();
      webview!.props.onMessage({nativeEvent: {data: '{"type":"x"}'}});
    });
    expect(nav).toHaveBeenCalledWith('https://example.com/', 'Example');
    expect(loadEnd).toHaveBeenCalled();
    expect(message).toHaveBeenCalledWith('{"type":"x"}');
    // notifyNavigation recorded the page URL; the still-pending navigate
    // then stamps the requested URL once the load settles.
    expect(runner.getCurrentUrl()).toBe('https://example.com');

    // Loading the page starts extraction. Complete the correlated WebView
    // response as well so the action deadline and Promise both settle.
    const [runId] = buildScript.mock.calls[0];
    const page = {
      url: 'https://example.com/',
      title: 'Example',
      text: 'Example page',
      truncated: false,
    };
    await act(async () => {
      webview!.props.onMessage({
        nativeEvent: {
          data: JSON.stringify({
            type: BROWSER_MESSAGE_TYPE,
            id: runId,
            ok: true,
            page,
          }),
        },
      });
      await expect(pending).resolves.toMatchObject({ok: true, page});
    });
    buildScript.mockRestore();
  });
});

it('tears down an already loaded browser when content-local mode is enabled', async () => {
  resetDefaultBrowserRunner();
  const screen = render(<BrowserHost />);
  let pending!: ReturnType<
    ReturnType<typeof getDefaultBrowserRunner>['navigate']
  >;
  await act(async () => {
    pending = getDefaultBrowserRunner().navigate('https://example.com');
  });
  expect(screen.queryByTestId('browser-webview')).not.toBeNull();
  await act(async () => {
    applyContentPolicy({hydrated: true, localOnly: true});
  });
  expect(screen.queryByTestId('browser-webview')).toBeNull();
  await expect(pending).resolves.toEqual(expect.objectContaining({ok: false}));
  await expect(
    getDefaultBrowserRunner().type('input', 'private'),
  ).rejects.toThrow('Stay on this device');
});
