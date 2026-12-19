import native from '../../../specs/NativeInterestFeed';
import {applyContentPolicy} from '../../privacy/contentPolicy';
import {parseArticle, readArticle, readingMinutes} from '..';

jest.mock('../../../specs/NativeInterestFeed', () => ({
  read: jest.fn(),
  cancel: jest.fn(),
}));

const url = 'https://paper.example/stories/one';
const html = `<!doctype html><html lang="en">
  <head>
    <title>Story | Paper</title>
    <meta property="og:title" content="Birds &amp; forests">
    <meta name="author" content="Ada Rowe">
    <meta property="article:published_time" content="2025-01-01T00:00:00Z">
    <meta property="og:image" content="../cover.jpg?size=900&amp;format=jpg">
    <link rel="stylesheet" href="https://tracker.example/s"/>
    <script>location.href = "https://tracker.example/"</script>
  </head><body><nav>My account</nav><main>
    <article><h1>Birds &amp; forests</h1>
      <p>The <strong>green</strong> kite&nbsp;flew.</p>
      <aside>Subscribe for more</aside>
      <div hidden>Hidden</div><span aria-hidden="true">Hidden</span>
      <p style="display: none">Ads</p><style>sensitive</style>
      <script>"<img src='tracker.png'>"</script>
      <p>“Spring” &#x1f426; <a href="file:///secret">is here</a>.</p>
      <img src="/second.webp"></article>
    <article><p>Other post</p></article>
  </main><footer>Account</footer></body></html>`;

it('extracts the lead article and metadata, without running code or retrieving subresources', async () => {
  applyContentPolicy({hydrated: true, localOnly: false});
  (native!.read as jest.Mock).mockResolvedValueOnce(html);
  await expect(
    readArticle(url + '#zero', new AbortController().signal),
  ).resolves.toEqual({
    title: 'Birds & forests',
    author: 'Ada Rowe',
    image: 'https://paper.example/cover.jpg?size=900&format=jpg',
    publishedAt: Date.UTC(2025, 0, 1),
    readingMinutes: 1,
    text: 'The green kite flew.\n\n“Spring” 🐦 is here.',
  });
  expect(native!.read).toHaveBeenCalledTimes(1);
  expect(native!.read).toHaveBeenCalledWith(expect.any(String), url, false);
});

it('reads main, falls back to the headline and resolves lazy hero images securely', () => {
  const page = `<meta name="twitter:image" content="javascript:bad">
    <header><img src="/logo.png"></header>
    <main><h1>Field notes</h1>
    <img src="//pixel.example/a" height="1" width="1">
    <img data-src="forest.webp" src="data:text/html,hello">
    <time datetime="2026-01-03T03:00:00Z"></time>
    <p>Night flight<p>Landing</main>`;
  expect(parseArticle(page, url)).toMatchObject({
    title: 'Field notes',
    text: 'Night flight\n\nLanding',
    image: 'https://paper.example/stories/forest.webp',
    publishedAt: Date.UTC(2026, 0, 3, 3),
  });
});

it('retains line breaks in plain text and estimates longer reading times', () => {
  expect(parseArticle('Snow\r\n\r\nRain', url)).toMatchObject({
    title: 'paper.example',
    text: 'Snow\n\nRain',
    readingMinutes: 1,
  });
  expect(readingMinutes('one '.repeat(1000))).toBeGreaterThan(3);
  expect(readingMinutes('草'.repeat(1000))).toBeGreaterThan(1);
});

it('rejects unreadable shells, binary content and oversized or excessively nested input', () => {
  for (const doc of [
    '<title>Empty</title><script>all()</script><nav>back</nav>',
    '<html><style>body{}</style></html>',
    '%PDF-1.7 foo',
    'AB\0C',
    'x'.repeat(2097153),
    '<div>'.repeat(5000) + 'deep',
  ])
    expect(() => parseArticle(doc, url)).toThrow();
});

it('never returns embedded, credential-bearing, insecure or nonpublic image URLs', () => {
  for (const src of [
    'data:image/png;base64,abc',
    'file:///token',
    // eslint-disable-next-line no-script-url -- Deliberately unsafe fixture verifies rejection.
    'javascript:alert(9)',
    'http://paper.example/test.png',
    'https://usr:pw@paper.example/a',
    'https://127.0.0.1/img',
    'https://10.0.0.1/a',
    'https://printer.local/a',
  ])
    expect(
      parseArticle(`<p>Hello</p><img src="${src}">`, url).image,
    ).toBeUndefined();
});

it('respects local-only and user cancellation, including a late response', async () => {
  jest.clearAllMocks();
  const controller = new AbortController();
  applyContentPolicy({hydrated: true, localOnly: true});
  await expect(readArticle(url, controller.signal)).rejects.toThrow();
  applyContentPolicy({hydrated: true, localOnly: false});
  await expect(
    readArticle('http://paper.example/test', controller.signal),
  ).rejects.toThrow();
  expect(native!.read).not.toHaveBeenCalled();
  (native!.read as jest.Mock).mockResolvedValueOnce(html);
  const pending = readArticle(url, controller.signal);
  controller.abort();
  await expect(pending).rejects.toThrow();
  expect(native!.cancel).toHaveBeenCalledTimes(1);
  await expect(readArticle(url, controller.signal)).rejects.toThrow();
  expect(native!.read).toHaveBeenCalledTimes(1);
});

it('keeps all sections in an imported newsletter and exposes no remote image', () => {
  const newsletter = `<meta property="og:image" content="https://tracker.example/news">
    <h1>Field notes</h1><article>Several findings</article>
    <article>Short</article><table><tr><td>Last</td></tr></table>
    <img src="https://image.example/cover.jpg">`;
  const result = parseArticle(newsletter);
  expect(result.image).toBeUndefined();
  expect(result.text).toBe('Field notes\n\nSeveral findings\n\nShort\n\nLast');
});

it('finds a readable sized picture rendition instead of a tracking placeholder', () => {
  const source = `<main><img src="placeholder.png">
  <picture><source type="image/webp" srcset="leaf-s.webp 180w, leaf.webp 1080w, leaf-l.webp 2880w">
  <img src="fallback.jpg"></picture><p>Leaves</p></main>`;
  expect(parseArticle(source, url).image).toBe(
    'https://paper.example/stories/leaf.webp',
  );
});

it('discovers only same-site subscription metadata without reading it', () => {
  const markup = (href: string) =>
    '<link type="application/atom+xml" rel="alternate" href="' +
    href +
    '"><p>A quiet lake.</p>';
  const origin = 'https://nature.example/guide';
  expect(parseArticle(markup('/updates.xml'), origin).feed).toBe(
    'https://nature.example/updates.xml',
  );
  for (const address of [
    'https://other.example/feed',
    '/rss?secret=123',
    'file:///a',
  ])
    expect(parseArticle(markup(address), origin).feed).toBeUndefined();
  expect(parseArticle(markup(origin)).feed).toBeUndefined();
});
