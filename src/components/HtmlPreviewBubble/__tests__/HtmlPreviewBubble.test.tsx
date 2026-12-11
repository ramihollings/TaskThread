import React from 'react';
import Clipboard from '@react-native-clipboard/clipboard';
import {Parser} from 'htmlparser2';

import {fireEvent, render} from '../../../../jest/test-utils';
import {RenderHtmlEngine} from '../../../services/talents/RenderHtmlEngine';
import {RenderHtmlTalentUI} from '../../../services/talents/RenderHtmlTalentUI';
import {HtmlPreviewBubble} from '../HtmlPreviewBubble';

function inspectCspPlacement(wrappedHtml: string): {
  activeCspMetaCount: number;
  headCspMetaCount: number;
  commentedCspCount: number;
} {
  let activeCspMetaCount = 0;
  let headCspMetaCount = 0;
  let commentedCspCount = 0;
  let headDepth = 0;

  const parser = new Parser(
    {
      onopentag(name, attribs) {
        const lowerName = name.toLowerCase();
        if (lowerName === 'head') {
          headDepth++;
          return;
        }
        if (
          lowerName === 'meta' &&
          (attribs['http-equiv'] ?? '').toLowerCase() ===
            'content-security-policy' &&
          (attribs.content ?? '').includes("default-src 'none'")
        ) {
          activeCspMetaCount++;
          if (headDepth > 0) {
            headCspMetaCount++;
          }
        }
      },
      onclosetag(name) {
        if (name.toLowerCase() === 'head' && headDepth > 0) {
          headDepth--;
        }
      },
      oncomment(data) {
        if (
          data.includes('Content-Security-Policy') ||
          data.includes("default-src 'none'")
        ) {
          commentedCspCount++;
        }
      },
    },
    {decodeEntities: true},
  );

  parser.write(wrappedHtml);
  parser.end();

  return {activeCspMetaCount, headCspMetaCount, commentedCspCount};
}

describe('HtmlPreviewBubble', () => {
  const html = '<p>hello</p>';

  it('renders the collapsed bubble with the provided title', () => {
    const {getByText, getByTestId} = render(
      <HtmlPreviewBubble html={html} title="My Preview" />,
      {withNavigation: true},
    );
    expect(getByTestId('html-preview-bubble')).toBeTruthy();
    expect(getByTestId('html-preview-bubble-collapsed')).toBeTruthy();
    expect(getByText('My Preview')).toBeTruthy();
  });

  it('falls back to "Preview" when title is missing or empty', () => {
    const {getByText, rerender} = render(<HtmlPreviewBubble html={html} />, {
      withNavigation: true,
    });
    expect(getByText('Preview')).toBeTruthy();

    rerender(<HtmlPreviewBubble html={html} title="" />);
    expect(getByText('Preview')).toBeTruthy();
  });

  it('wraps html inside a full document with CSP meta tag and JS disabled in the in-row preview', () => {
    const {getByTestId} = render(
      <HtmlPreviewBubble html={html} title="CSP Test" />,
      {withNavigation: true},
    );
    const webview = getByTestId('html-preview-webview');
    // The mock WebView (see __mocks__/external/react-native-webview.ts) forwards
    // all props onto the underlying View, so we can inspect them directly.
    const source = webview.props.source;
    expect(source.baseUrl).toBe('about:blank');
    expect(typeof source.html).toBe('string');
    expect(source.html).toContain('http-equiv="Content-Security-Policy"');
    expect(source.html).toContain("default-src 'none'");
    expect(source.html).toContain('img-src data:');
    expect(source.html).toContain(html);
    // In-row preview is intentionally JS-disabled so chat history
    // scrolling cannot trigger model-generated CPU-pinning JS.
    expect(webview.props.javaScriptEnabled).toBe(false);
    expect(webview.props.originWhitelist).toEqual(['about:blank']);
    // Initial about:blank load is allowed; any other navigation is blocked.
    expect(
      webview.props.onShouldStartLoadWithRequest({url: 'about:blank'}),
    ).toBe(true);
    expect(
      webview.props.onShouldStartLoadWithRequest({url: 'https://evil.com'}),
    ).toBe(false);
  });

  it('opens the fullscreen modal on press and closes it via the close button', () => {
    // In the jest RN mock, <Modal> renders its children only while visible.
    const {getByTestId, queryByTestId} = render(
      <HtmlPreviewBubble html={html} title="Modal Test" />,
      {withNavigation: true},
    );

    // Modal content is not visible initially.
    expect(queryByTestId('html-preview-modal-close')).toBeNull();
    expect(queryByTestId('html-preview-modal-webview')).toBeNull();

    fireEvent.press(getByTestId('html-preview-bubble-collapsed'));

    const closeBtn = getByTestId('html-preview-modal-close');
    expect(closeBtn).toBeTruthy();
    const modalWebView = getByTestId('html-preview-modal-webview');
    expect(modalWebView.props.javaScriptEnabled).toBe(true);
    expect(modalWebView.props.source.baseUrl).toBe('about:blank');

    fireEvent.press(closeBtn);
    expect(queryByTestId('html-preview-modal-close')).toBeNull();
  });

  it('copies the raw HTML (not the wrapped document) on copy press', () => {
    const setStringSpy = jest.spyOn(Clipboard, 'setString');
    const {getByTestId} = render(
      <HtmlPreviewBubble html={html} title="Copy Test" />,
      {withNavigation: true},
    );

    // Collapsed-header copy button
    fireEvent.press(getByTestId('html-preview-copy'));
    expect(setStringSpy).toHaveBeenLastCalledWith(html);

    // Fullscreen-modal copy button copies the same raw html
    fireEvent.press(getByTestId('html-preview-bubble-collapsed'));
    fireEvent.press(getByTestId('html-preview-modal-copy'));
    expect(setStringSpy).toHaveBeenLastCalledWith(html);
    expect(setStringSpy).toHaveBeenCalledTimes(2);

    setStringSpy.mockRestore();
  });

  it('toggles between rendered preview and raw HTML code', () => {
    const {getByTestId, queryByTestId} = render(
      <HtmlPreviewBubble html={html} title="Toggle Test" />,
      {withNavigation: true},
    );

    // Preview is shown by default.
    expect(getByTestId('html-preview-webview')).toBeTruthy();
    expect(queryByTestId('html-preview-code')).toBeNull();

    fireEvent.press(getByTestId('html-preview-toggle-code'));

    expect(getByTestId('html-preview-code')).toBeTruthy();
    expect(queryByTestId('html-preview-webview')).toBeNull();

    fireEvent.press(getByTestId('html-preview-toggle-code'));

    expect(getByTestId('html-preview-webview')).toBeTruthy();
    expect(queryByTestId('html-preview-code')).toBeNull();
  });

  describe('token-aware CSP head injection', () => {
    const cases: Array<{name: string; input: string}> = [
      {
        name: 'skips commented <head> before real <head>',
        input:
          '<!doctype html><html><!-- <head> --><head></head><body><p>hi</p></body></html>',
      },
      {
        name: 'skips leading commented <head> before real <head> without doctype',
        input: '<!-- <head> --><head></head><body><p>hi</p></body>',
      },
      {
        name: 'skips commented <html> before real <html>',
        input: '<!-- <html> --><html><body><p>hi</p></body></html>',
      },
      {
        name: 'skips commented <html> after doctype before real <html>',
        input:
          '<!doctype html><!-- <html> --><html><body><p>hi</p></body></html>',
      },
      {
        name: 'handles quoted attributes containing ">" on <html>',
        input: '<!doctype html><html data-x=">"><body><p>hi</p></body></html>',
      },
      {
        name: 'handles quoted attributes containing "<head>" on <html>',
        input:
          '<!doctype html><html data-x="<head>"><body><p>hi</p></body></html>',
      },
      {
        name: 'handles single- and double-quoted attributes containing ">" on <head>',
        input:
          '<!doctype html><html><head data-x=">" data-y=\'>\'></head><body><p>hi</p></body></html>',
      },
      {
        name: 'injects <head> when full document omits <head>',
        input: '<!doctype html><html><body><p>hi</p></body></html>',
      },
      {
        name: 'falls back to fragment wrapper when doctype has no <html> or <head>',
        input: '<!doctype html><body><p>hi</p></body>',
      },
      {
        name: 'handles unclosed HTML comment containing <head>',
        input: '<!-- <head>',
      },
      {
        name: 'handles unclosed HTML comment after doctype',
        input: '<!doctype html><!-- <head>',
      },
      {
        name: 'handles unclosed HTML comment after <html>',
        input: '<!doctype html><html><!-- <head>',
      },
      {
        name: 'handles uppercase and whitespace-padded <HEAD > tag',
        input:
          '<!DOCTYPE HTML><HTML ><HEAD ><title>Hi</title></HEAD><body><p>hi</p></body></HTML>',
      },
      {
        name: 'stops before raw-text <script> element containing <head>',
        input:
          '<!doctype html><html><script>const x = "<head>";</script><body><p>hi</p></body></html>',
      },
      {
        name: 'stops before raw-text <style> element containing <head>',
        input:
          '<!doctype html><html><style>/* <head> */</style><body><p>hi</p></body></html>',
      },
      {
        name: 'stops before raw-text <title> element containing <head>',
        input:
          '<!doctype html><html><title><head></title><body><p>hi</p></body></html>',
      },
      {
        name: 'stops before <textarea>, <xmp>, and <noscript> raw-text elements',
        input:
          '<!doctype html><html><textarea><head></textarea><xmp><head></xmp><noscript><head></noscript><body><p>hi</p></body></html>',
      },
      {
        name: 'does not match <header> as <head>',
        input:
          '<!doctype html><html><header><p>nav</p></header><body><p>hi</p></body></html>',
      },
      {
        name: 'falls back safely on unclosed quoted attribute in <html>',
        input: '<!doctype html><html data-x="unclosed><body><p>hi</p></body>',
      },
    ];

    it.each(cases)('$name', ({input}) => {
      const {getByTestId} = render(
        <HtmlPreviewBubble html={input} title="CSP Edge Case" />,
        {withNavigation: true},
      );
      const wrappedHtml = getByTestId('html-preview-webview').props.source.html;
      const {activeCspMetaCount, headCspMetaCount, commentedCspCount} =
        inspectCspPlacement(wrappedHtml);

      expect(activeCspMetaCount).toBeGreaterThan(0);
      expect(headCspMetaCount).toBeGreaterThan(0);
      expect(commentedCspCount).toBe(0);
      expect(wrappedHtml).toContain('name="viewport"');
      expect(wrappedHtml).toContain('data-preview-override');
    });

    it('enforces active CSP end-to-end through RenderHtmlEngine and RenderHtmlTalentUI', async () => {
      const inertInput =
        '<!doctype html><html><!-- <head> --><head></head><body><p data-marker="csp-test">hello</p></body></html>';
      const talentResult = await new RenderHtmlEngine().execute({
        html: inertInput,
        title: 'CSP Comment Test',
      });
      const {getByTestId} = render(
        new RenderHtmlTalentUI().renderResult(
          talentResult,
        ) as React.ReactElement,
        {withNavigation: true},
      );
      const wrappedHtml = getByTestId('html-preview-webview').props.source.html;
      const {activeCspMetaCount, headCspMetaCount, commentedCspCount} =
        inspectCspPlacement(wrappedHtml);

      expect(activeCspMetaCount).toBeGreaterThan(0);
      expect(headCspMetaCount).toBeGreaterThan(0);
      expect(commentedCspCount).toBe(0);
      expect(wrappedHtml).toContain('<p data-marker="csp-test">hello</p>');
    });
  });
});
