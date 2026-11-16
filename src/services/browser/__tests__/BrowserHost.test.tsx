import {applyContentPolicy} from '../../privacy/contentPolicy';
import React from 'react';
import {act, render} from '@testing-library/react-native';

import {BrowserHost} from '../BrowserHost';
import {
  getDefaultBrowserRunner,
  resetDefaultBrowserRunner,
} from '../WebViewBrowserRunner';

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
    // The load never completes in this test; keep the rejection handled.
    pending.catch(() => {});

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
    expect(guard({url: 'http://example.com'})).toBe(true);
    expect(guard({url: 'about:blank'})).toBe(true);
    expect(guard({url: 'javascript:alert(1)'})).toBe(false);
    expect(guard({url: 'data:text/html,<h1>x</h1>'})).toBe(false);
    expect(guard({url: 'file:///etc/passwd'})).toBe(false);
    expect(guard({url: 'https://user:pass@example.com/'})).toBe(false);
  });

  it('forwards WebView events to the runner', async () => {
    const {queryByTestId} = render(<BrowserHost />);
    const runner = getDefaultBrowserRunner();
    const loadEnd = jest.spyOn(runner, 'notifyLoadEnd');
    const nav = jest.spyOn(runner, 'notifyNavigation');
    const message = jest.spyOn(runner, 'handleMessage');

    let pending!: ReturnType<typeof runner.navigate>;
    await act(async () => {
      pending = runner.navigate('https://example.com');
    });
    pending.catch(() => {});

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
