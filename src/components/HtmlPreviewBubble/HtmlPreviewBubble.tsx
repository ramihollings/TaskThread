import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {Modal, ScrollView, Text, TouchableOpacity, View} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {WebView} from 'react-native-webview';
import {useIsFocused} from '@react-navigation/native';
import Clipboard from '@react-native-clipboard/clipboard';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import CodeHighlighter from 'react-native-code-highlighter';
import {atomOneDark} from 'react-syntax-highlighter/dist/esm/styles/hljs';

import {
  BrowserIcon,
  CloseIcon,
  CodeIcon,
  CopyIcon,
  ExpandIcon,
} from '../../assets/icons';
import {useTheme} from '../../hooks';
import {L10nContext} from '../../utils';

import {codeHighlighterPreOverride, createStyles} from './styles';
import {ThreadAvatar} from '../ThreadAvatar';

const hapticOptions = {
  enableVibrateFallback: true,
  ignoreAndroidSystemSettings: false,
};

interface HtmlPreviewBubbleProps {
  html: string;
  title?: string;
}

// JS is enabled only in the fullscreen modal (user-activated); the in-row
// preview keeps `javaScriptEnabled={false}` so chat history scrolling
// cannot pin CPU or drain battery on model-generated `while(true)` /
// `setInterval` loops. Strict CSP (default-src 'none') blocks network
// exfiltration regardless. `'unsafe-inline'` + `'unsafe-eval'` on
// script-src are needed in the fullscreen path so model-generated games
// can use eval-like patterns (Function, setTimeout(string)).
const CSP =
  "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'unsafe-eval'; img-src data:; font-src data:";

const HEAD_INJECTION = `<meta http-equiv="Content-Security-Policy" content="${CSP}" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style data-preview-override>
  /* Override common desktop-first CSS that breaks in a small preview
     viewport. Models often set body { height: 100vh } + flex-centering,
     which pushes content off-screen when intrinsic content height exceeds
     the bubble height. Force body to grow with content instead. */
  html, body { height: auto !important; min-height: 100% !important; }
  /* Constrain content to the viewport width. Models often emit fixed
     pixel widths (e.g. 1024px containers, full-bleed images, wide
     tables) that would otherwise overflow horizontally inside the
     chat bubble — and horizontal scroll in a chat row reads as broken.
     Cap top-level children and common wide elements; let tables/pre
     scroll internally so their content is still reachable. */
  body > * { max-width: 100vw; box-sizing: border-box; }
  img, video, iframe, svg, canvas { max-width: 100%; height: auto; }
  table, pre, code { max-width: 100%; overflow-x: auto; }
</style>`;

const FRAGMENT_STYLES = `<style>
  html, body { margin: 0; padding: 12px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
  @media (prefers-color-scheme: dark) {
    html, body { background: #1c1c1e; color: #f5f5f7; }
    a { color: #4ea3ff; }
  }
</style>`;

/**
 * Renders model-supplied HTML inside an isolated WebView. Security envelope:
 *  - originWhitelist + onShouldStartLoadWithRequest pin navigation to about:blank
 *  - CSP default-src 'none' blocks all external resource loads
 *  - no onMessage / injectedJavaScript → no native bridge surface
 *  - in-row preview has `javaScriptEnabled={false}` so scrolling chat
 *    history cannot trigger model-generated JS; only the fullscreen modal
 *    (opened on explicit user tap) mounts a JS-enabled WebView, and that
 *    modal auto-closes when the chat screen loses focus.
 * Residual risk: while the fullscreen modal is open, model-generated JS
 * can still pin CPU / drain battery via infinite loops, but cannot
 * exfiltrate data over the network or escape the WebView origin.
 *
 * Handles two shapes the model can emit:
 *   1. Full document (<!doctype ...><html>...) — inject CSP + viewport into
 *      the existing <head>; do NOT re-wrap (nested <html>/<body> tags get
 *      mangled by the HTML parser and drop the model's <style> block).
 *   2. Fragment — wrap in a minimal document with our default styles.
 */
function isAsciiWhitespace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f';
}

function isAsciiAlpha(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

/**
 * Scans from just after a start tag's name to locate its closing `>`,
 * skipping single- or double-quoted attribute values that may contain `>`
 * or tag-like substrings. Returns -1 if the tag or a quoted value is unclosed.
 */
function findTagCloseIndex(html: string, startIndex: number): number {
  let i = startIndex;
  const len = html.length;

  while (i < len) {
    while (i < len && (isAsciiWhitespace(html[i]) || html[i] === '/')) {
      i++;
    }
    if (i >= len) {
      return -1;
    }
    if (html[i] === '>') {
      return i;
    }

    // Read attribute name.
    while (
      i < len &&
      !isAsciiWhitespace(html[i]) &&
      html[i] !== '=' &&
      html[i] !== '>' &&
      html[i] !== '/'
    ) {
      i++;
    }
    while (i < len && isAsciiWhitespace(html[i])) {
      i++;
    }
    if (i >= len) {
      return -1;
    }
    if (html[i] !== '=') {
      continue;
    }

    // Skip '=' and optional whitespace before attribute value.
    i++;
    while (i < len && isAsciiWhitespace(html[i])) {
      i++;
    }
    if (i >= len) {
      return -1;
    }

    const quote = html[i];
    if (quote === '"' || quote === "'") {
      i++;
      while (i < len && html[i] !== quote) {
        i++;
      }
      if (i >= len) {
        return -1; // Unclosed quoted attribute value.
      }
      i++; // Skip closing quote.
    } else {
      // Unquoted attribute value ends at whitespace or '>'.
      while (i < len && !isAsciiWhitespace(html[i]) && html[i] !== '>') {
        i++;
      }
    }
  }

  return -1;
}

const RAW_TEXT_AND_BODY_TAGS = new Set([
  'body',
  'script',
  'style',
  'title',
  'textarea',
  'xmp',
  'noscript',
]);

/**
 * Token-aware preamble scanner that locates the closing `>` of the first real
 * `<head>` or `<html>` start tag outside HTML comments, declarations, and
 * quoted attributes. Stops scanning once `<body>`, a raw-text element, any
 * other start tag, or non-whitespace text is encountered so `HEAD_INJECTION`
 * is never placed inside a comment, attribute, or body/raw-text context.
 */
function findHeadInsertionTarget(html: string): {
  headCloseIndex: number;
  htmlCloseIndex: number;
} {
  let i = 0;
  const len = html.length;
  let sawDoctype = false;
  let htmlCloseIndex = -1;

  while (i < len) {
    while (i < len && isAsciiWhitespace(html[i])) {
      i++;
    }
    if (i >= len) {
      break;
    }

    // Non-whitespace text outside tags implicitly starts <body> in HTML5.
    if (html[i] !== '<') {
      break;
    }

    // HTML comment: <!-- ... --> (including HTML5 shorthand <!--> and <!--->)
    if (html.startsWith('<!--', i)) {
      if (html.startsWith('<!-->', i)) {
        i += 5;
        continue;
      }
      if (html.startsWith('<!--->', i)) {
        i += 6;
        continue;
      }
      const commentEnd = html.indexOf('-->', i + 4);
      if (commentEnd === -1) {
        break; // Unclosed comment: stop scanning safely.
      }
      i = commentEnd + 3;
      continue;
    }

    // Declaration (e.g. <!doctype html>) or processing instruction (<?...>)
    if (html[i + 1] === '!' || html[i + 1] === '?') {
      if (
        html.slice(i, i + 9).toLowerCase() === '<!doctype' &&
        (i + 9 >= len || isAsciiWhitespace(html[i + 9]) || html[i + 9] === '>')
      ) {
        sawDoctype = true;
      }
      const declEnd = html.indexOf('>', i + 2);
      if (declEnd === -1) {
        break; // Unclosed declaration: stop scanning safely.
      }
      i = declEnd + 1;
      continue;
    }

    // End tag or non-tag '<' before <head>
    if (html[i + 1] === '/' || !isAsciiAlpha(html[i + 1] ?? '')) {
      break;
    }

    // Read ASCII tag name.
    const nameStart = i + 1;
    let nameEnd = nameStart;
    while (
      nameEnd < len &&
      !isAsciiWhitespace(html[nameEnd]) &&
      html[nameEnd] !== '>' &&
      html[nameEnd] !== '/'
    ) {
      nameEnd++;
    }
    const tagName = html.slice(nameStart, nameEnd).toLowerCase();

    if (tagName === 'html') {
      const closeIndex = findTagCloseIndex(html, nameEnd);
      if (closeIndex === -1) {
        break; // Unclosed <html> tag: stop scanning safely.
      }
      if (htmlCloseIndex === -1) {
        htmlCloseIndex = closeIndex;
      }
      i = closeIndex + 1;
      continue;
    }

    if (tagName === 'head') {
      if (!sawDoctype && htmlCloseIndex === -1) {
        // Fragment starting with <head> without <!doctype> or <html>:
        // fall through to fragment wrapper.
        break;
      }
      const closeIndex = findTagCloseIndex(html, nameEnd);
      if (closeIndex === -1) {
        break; // Unclosed <head> tag: fall back to <html> or fragment wrapper.
      }
      return {headCloseIndex: closeIndex, htmlCloseIndex};
    }

    // Stop scanning for <head> upon encountering <body>, raw-text elements,
    // or any other start tag (which implicitly opens <head>/<body> in HTML5).
    if (RAW_TEXT_AND_BODY_TAGS.has(tagName) || tagName.length > 0) {
      break;
    }
  }

  return {headCloseIndex: -1, htmlCloseIndex};
}

function wrapDocument(html: string): string {
  const trimmed = html.trim();
  const {headCloseIndex, htmlCloseIndex} = findHeadInsertionTarget(trimmed);

  if (headCloseIndex !== -1) {
    return `${trimmed.slice(0, headCloseIndex + 1)}\n${HEAD_INJECTION}${trimmed.slice(headCloseIndex + 1)}`;
  }

  if (htmlCloseIndex !== -1) {
    // Full doc without explicit <head> before <body>/raw-text: inject one
    // immediately after the real <html ...> start tag.
    return `${trimmed.slice(0, htmlCloseIndex + 1)}\n<head>${HEAD_INJECTION}</head>${trimmed.slice(htmlCloseIndex + 1)}`;
  }

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
${HEAD_INJECTION}
${FRAGMENT_STYLES}
</head>
<body>
${trimmed}
</body>
</html>`;
}

export const HtmlPreviewBubble: React.FC<HtmlPreviewBubbleProps> = ({
  html,
  title,
}) => {
  const theme = useTheme();
  const l10n = useContext(L10nContext);
  const isFocused = useIsFocused();
  const [fullscreen, setFullscreen] = useState(false);
  const [showCode, setShowCode] = useState(false);

  // Auto-dismiss the JS-enabled fullscreen modal when the user navigates
  // away from the chat screen so model-generated JS cannot keep running
  // off-screen. The collapsed in-row preview is already JS-disabled.
  useEffect(() => {
    if (!isFocused && fullscreen) {
      setFullscreen(false);
    }
  }, [isFocused, fullscreen]);

  const styles = useMemo(
    () =>
      createStyles({
        background: theme.colors.surface,
        border: theme.colors.outline,
        text: theme.colors.onSurface,
        headerBg: theme.colors.surfaceVariant,
        modalOverlay: theme.colors.background,
      }),
    [theme],
  );

  const wrappedHtml = useMemo(() => wrapDocument(html), [html]);
  const displayTitle =
    title && title.length > 0 ? title : l10n.htmlPreview.defaultTitle;

  const copyHtml = useCallback(() => {
    ReactNativeHapticFeedback.trigger('impactLight', hapticOptions);
    Clipboard.setString(html);
  }, [html]);

  const renderContent = (expanded: boolean) =>
    showCode ? (
      <ScrollView
        style={[
          expanded ? styles.modalWebView : styles.collapsedWebView,
          styles.codeSurface,
        ]}
        testID={expanded ? 'html-preview-modal-code' : 'html-preview-code'}>
        <CodeHighlighter
          hljsStyle={atomOneDark}
          language="html"
          textStyle={styles.codeText}
          scrollViewProps={{
            style: styles.codeInnerScroll,
            contentContainerStyle: styles.codeContent,
          }}
          customStyle={codeHighlighterPreOverride}>
          {html}
        </CodeHighlighter>
      </ScrollView>
    ) : (
      <WebView
        source={{html: wrappedHtml, baseUrl: 'about:blank'}}
        javaScriptEnabled={expanded}
        originWhitelist={['about:blank']}
        onShouldStartLoadWithRequest={request => request.url === 'about:blank'}
        scrollEnabled={true}
        style={expanded ? styles.modalWebView : styles.collapsedWebView}
        testID={
          expanded ? 'html-preview-modal-webview' : 'html-preview-webview'
        }
      />
    );
  const renderToolbar = (expanded: boolean) => (
    <View style={styles.toolbar}>
      <TouchableOpacity
        onPress={() => setShowCode(value => !value)}
        accessibilityRole="button"
        accessibilityLabel={
          showCode ? l10n.htmlPreview.showPreview : l10n.htmlPreview.showCode
        }
        testID={
          expanded
            ? 'html-preview-modal-toggle-code'
            : 'html-preview-toggle-code'
        }
        style={styles.toolbarButton}>
        {showCode ? (
          <BrowserIcon
            stroke={theme.colors.onSurfaceVariant}
            width={18}
            height={18}
          />
        ) : (
          <CodeIcon
            stroke={theme.colors.onSurfaceVariant}
            width={18}
            height={18}
          />
        )}
        <Text style={styles.toolbarLabel}>
          {showCode ? l10n.htmlPreview.showPreview : l10n.htmlPreview.showCode}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={copyHtml}
        accessibilityRole="button"
        accessibilityLabel={l10n.htmlPreview.copyHtml}
        testID={expanded ? 'html-preview-modal-copy' : 'html-preview-copy'}
        style={styles.toolbarButton}>
        <CopyIcon
          stroke={theme.colors.onSurfaceVariant}
          width={18}
          height={18}
        />
        <Text style={styles.toolbarLabel}>{l10n.htmlPreview.copyHtml}</Text>
      </TouchableOpacity>
      {!expanded ? (
        <TouchableOpacity
          onPress={() => setFullscreen(true)}
          accessibilityRole="button"
          accessibilityLabel={l10n.htmlPreview.openFullscreen.replace(
            '{{title}}',
            displayTitle,
          )}
          testID="html-preview-bubble-collapsed"
          style={styles.toolbarButton}>
          <ExpandIcon
            stroke={theme.colors.onSurfaceVariant}
            width={18}
            height={18}
          />
          <Text style={styles.toolbarLabel}>Open</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );

  return (
    <View testID="html-preview-bubble">
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.identity}>
            <ThreadAvatar size={28} paused />
            <Text style={styles.eyebrow}>MADE WITH YOUR THREAD</Text>
          </View>
          <Text style={styles.headerTitle} numberOfLines={2}>
            {displayTitle}
          </Text>
        </View>
        {renderContent(false)}
        {renderToolbar(false)}
      </View>
      <Modal
        visible={fullscreen}
        animationType="slide"
        onRequestClose={() => setFullscreen(false)}
        supportedOrientations={[
          'portrait',
          'portrait-upside-down',
          'landscape',
        ]}
        testID="html-preview-modal">
        <SafeAreaProvider>
          <SafeAreaView
            style={styles.modalRoot}
            edges={['top', 'bottom', 'left', 'right']}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeading}>
                <Text style={styles.eyebrow}>YOUR INTERACTIVE SPACE</Text>
                <Text style={styles.modalTitle} numberOfLines={2}>
                  {displayTitle}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setFullscreen(false)}
                accessibilityRole="button"
                accessibilityLabel={l10n.htmlPreview.closePreview}
                testID="html-preview-modal-close"
                style={styles.modalHeaderButton}>
                <CloseIcon
                  stroke={theme.colors.onSurface}
                  width={22}
                  height={22}
                />
              </TouchableOpacity>
            </View>
            {renderToolbar(true)}
            {renderContent(true)}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </View>
  );
};
