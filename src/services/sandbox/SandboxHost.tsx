import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {WebView} from 'react-native-webview';

import {
  getDefaultSandboxRunner,
  SandboxHostHandle,
  SandboxHostRun,
} from './WebViewSandboxRunner';

/**
 * Hidden host for the code sandbox. Mount once near the chat UI root:
 *
 *     <SandboxHost />
 *
 * It renders nothing until `WebViewSandboxRunner` starts a run, then mounts
 * a single 1x1, non-interactive WebView for exactly that run and unmounts
 * it when the run settles (result, error, or timeout) — so model-generated
 * code can never keep running off-screen.
 *
 * Security envelope (mirrors HtmlPreviewBubble, tightened):
 *  - `source={{html, baseUrl: 'about:blank'}}`: opaque origin, no base URL
 *    to resolve relative fetches against.
 *  - `originWhitelist: ['about:blank']` + `onShouldStartLoadWithRequest`
 *    pin navigation to about:blank.
 *  - `domStorageEnabled={false}`, `allowFileAccess={false}`,
 *    `allowUniversalAccessFromFileURLs={false}`: no DOM storage, no file
 *    system, no file-URL bridging.
 *  - The page itself carries a strict CSP (`default-src 'none'`,
 *    `connect-src 'none'` — see protocol.ts) and the harness removes
 *    fetch/XHR/WebSocket before user code runs.
 *  - The only bridge surface is `onMessage`, and every payload is
 *    validated by `parseSandboxMessage` (type + run id + size cap) before
 *    it can settle a run.
 */
export const SandboxHost: React.FC = () => {
  const [active, setActive] = useState<{id: string; html: string} | null>(
    null,
  );
  const runRef = useRef<SandboxHostRun | null>(null);

  useEffect(() => {
    const handle: SandboxHostHandle = {
      start(run) {
        runRef.current = run;
        setActive({id: run.id, html: run.html});
      },
      stop(id) {
        if (runRef.current?.id === id) {
          runRef.current = null;
        }
        setActive(current => (current && current.id === id ? null : current));
      },
    };
    return getDefaultSandboxRunner().registerHost(handle);
  }, []);

  if (!active) {
    return null;
  }

  return (
    <View style={styles.container} pointerEvents="none" testID="sandbox-host">
      <WebView
        key={active.id}
        testID="sandbox-webview"
        source={{html: active.html, baseUrl: 'about:blank'}}
        javaScriptEnabled={true}
        domStorageEnabled={false}
        allowFileAccess={false}
        allowUniversalAccessFromFileURLs={false}
        originWhitelist={['about:blank']}
        onShouldStartLoadWithRequest={req =>
          req.url === 'about:blank' || req.url === ''
        }
        onMessage={event => runRef.current?.onMessage(event.nativeEvent.data)}
        onError={event =>
          runRef.current?.onError(
            new Error(
              event.nativeEvent.description || 'WebView failed to load',
            ),
          )
        }
        onHttpError={event =>
          runRef.current?.onError(
            new Error(`WebView HTTP error ${event.nativeEvent.statusCode}`),
          )
        }
        scrollEnabled={false}
        style={styles.webview}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
    overflow: 'hidden',
  },
  webview: {
    width: 1,
    height: 1,
    backgroundColor: 'transparent',
  },
});
