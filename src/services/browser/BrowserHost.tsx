import {
  assertContentNetworkAllowed,
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../privacy/contentPolicy';
import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {WebView} from 'react-native-webview';

import {
  BrowserHostHandle,
  getDefaultBrowserRunner,
} from './WebViewBrowserRunner';

/**
 * Hidden host for the browser tools. Mount once near the chat UI root:
 *
 *     <BrowserHost />
 *
 * It renders nothing until the first `browser_navigate`, then keeps a
 * single invisible (opacity 0, non-interactive), full-size WebView alive
 * for the whole session — the persistent "active page" that
 * `browser_click` / `browser_type` / `browser_extract` act on. Full size
 * (rather than the sandbox's 1x1) so pages lay out with a realistic
 * viewport; opacity 0 + `pointerEvents="none"` keep it invisible and
 * untouchable.
 *
 * Security envelope (deliberately different from the code sandbox — this
 * WebView's job is to load real pages):
 *  - Navigation is pinned to http(s) with no embedded credentials:
 *    `onShouldStartLoadWithRequest` rejects every other scheme
 *    (javascript:, data:, file:, intent:, …) for the initial load,
 *    redirects, and in-page navigations alike.
 *  - `allowFileAccess={false}` and
 *    `allowUniversalAccessFromFileURLs={false}`: pages get no file
 *    system access and no file-URL bridging.
 *  - The only bridge surface is `onMessage`, and every payload is
 *    validated by `parseBrowserMessage` (type + run id + size cap)
 *    before it can settle a run.
 *  - Unlike the sandbox, DOM storage and cookies stay enabled — real
 *    sites (logins, carts) need them, and the session is the point.
 */
export const BrowserHost: React.FC = () => {
  const [page, setPage] = useState<{uri: string; nonce: number} | null>(null);
  const webViewRef = useRef<WebView | null>(null);

  useEffect(() => {
    const runner = getDefaultBrowserRunner();
    const handle: BrowserHostHandle = {
      loadUrl(url) {
        assertContentNetworkAllowed('Browser tools');
        // Bumping the nonce remounts the WebView, so re-navigating to
        // the URL already showing still performs a real load.
        setPage({uri: url, nonce: Date.now()});
      },
      injectJavaScript(script) {
        assertContentNetworkAllowed('Browser tools');
        webViewRef.current?.injectJavaScript(script);
      },
    };
    const unregister = runner.registerHost(handle);
    const unsubscribe = subscribeContentPolicy(() => {
      if (!isContentNetworkAllowed()) {
        webViewRef.current?.stopLoading?.();
        setPage(null);
      }
    });
    return () => {
      unsubscribe();
      unregister();
    };
  }, []);

  if (!page || !isContentNetworkAllowed()) {
    return null;
  }

  const runner = getDefaultBrowserRunner();

  return (
    <View style={styles.container} pointerEvents="none" testID="browser-host">
      <WebView
        key={page.nonce}
        ref={webViewRef}
        testID="browser-webview"
        source={{uri: page.uri}}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        allowFileAccess={false}
        allowUniversalAccessFromFileURLs={false}
        setSupportMultipleWindows={false}
        thirdPartyCookiesEnabled={true}
        onShouldStartLoadWithRequest={req => {
          if (!isContentNetworkAllowed()) {
            return false;
          }
          if (req.url === 'about:blank' || req.url === '') {
            return true;
          }
          try {
            const parsed = new URL(req.url);
            return (
              (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
              !parsed.username &&
              !parsed.password
            );
          } catch {
            return false;
          }
        }}
        onMessage={event => runner.handleMessage(event.nativeEvent.data)}
        onLoadEnd={() => runner.notifyLoadEnd()}
        onError={event =>
          runner.notifyLoadError(
            new Error(
              event.nativeEvent.description || 'WebView failed to load',
            ),
          )
        }
        onNavigationStateChange={navState =>
          runner.notifyNavigation(navState.url, navState.title)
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
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0,
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
