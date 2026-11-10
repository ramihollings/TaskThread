import React from 'react';
import {act, render} from '@testing-library/react-native';

import {SandboxHost} from '../SandboxHost';
import {
  getDefaultSandboxRunner,
  resetDefaultSandboxRunner,
} from '../WebViewSandboxRunner';
import {SANDBOX_MESSAGE_TYPE} from '../types';

describe('SandboxHost', () => {
  beforeEach(() => {
    resetDefaultSandboxRunner();
  });

  afterEach(() => {
    resetDefaultSandboxRunner();
  });

  it('renders nothing while idle', () => {
    const {queryByTestId} = render(<SandboxHost />);
    expect(queryByTestId('sandbox-host')).toBeNull();
    expect(queryByTestId('sandbox-webview')).toBeNull();
  });

  it('mounts a locked-down WebView for a run and unmounts it on settle', async () => {
    const {queryByTestId} = render(<SandboxHost />);
    const runner = getDefaultSandboxRunner();
    expect(runner.hasHost()).toBe(true);

    let pending!: ReturnType<typeof runner.run>;
    await act(async () => {
      pending = runner.run({language: 'javascript', code: 'return 7'});
    });

    const webview = queryByTestId('sandbox-webview');
    expect(webview).not.toBeNull();
    // Security envelope on the WebView itself (the mock forwards props).
    expect(webview!.props.javaScriptEnabled).toBe(true);
    expect(webview!.props.domStorageEnabled).toBe(false);
    expect(webview!.props.allowFileAccess).toBe(false);
    expect(webview!.props.allowUniversalAccessFromFileURLs).toBe(false);
    expect(webview!.props.originWhitelist).toEqual(['about:blank']);
    expect(webview!.props.source.baseUrl).toBe('about:blank');
    expect(webview!.props.source.html).toContain("default-src 'none'");
    expect(webview!.props.source.html).toContain('return 7');
    expect(
      webview!.props.onShouldStartLoadWithRequest({url: 'about:blank'}),
    ).toBe(true);
    expect(
      webview!.props.onShouldStartLoadWithRequest({
        url: 'https://example.com',
      }),
    ).toBe(false);

    const idMatch = /var __sbxId = "([^"]+)"/.exec(webview!.props.source.html);
    expect(idMatch).not.toBeNull();
    const id = idMatch![1];

    await act(async () => {
      webview!.props.onMessage({
        nativeEvent: {
          data: JSON.stringify({
            type: SANDBOX_MESSAGE_TYPE,
            id,
            ok: true,
            value: '7',
            logs: [],
          }),
        },
      });
    });

    await expect(pending).resolves.toMatchObject({ok: true, value: '7'});
    // Settled → WebView unmounted so no code can keep running off-screen.
    expect(queryByTestId('sandbox-webview')).toBeNull();
    expect(queryByTestId('sandbox-host')).toBeNull();
  });
});
