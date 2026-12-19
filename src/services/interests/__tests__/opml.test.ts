import {exportOpml, parseOpml, maxOpmlLength} from '../opml';

const xml = (body: string) =>
  '<opml version="2.0"><body>' + body + '</body></opml>';
const feed = {
  name: 'journal.example',
  url: 'https://journal.example/news/feed.xml',
};

it('previews nested feed URLs locally, drops labels and deduplicates', () => {
  const preview = parseOpml(
    xml(`
    <outline text="Folder"><outline text="Ignore me" xmlUrl="${feed.url}"/></outline>
    <outline xmlurl="${feed.url}"/><outline htmlUrl="${feed.url}/blog"/>
  `),
  );
  expect(preview).toEqual([feed]);
  const {message, urls} = exportOpml([{...feed, name: 'Private notes'}]);
  expect(urls).toEqual([feed.url]);
  expect(message).not.toContain('Private');
  expect(parseOpml(message)).toEqual(preview);
});

it('skips private, credentialed, non-HTTPS and token-like sources in both directions', () => {
  const urls = [
    'https://localhost/rss',
    'https://127.0.0.1/rss',
    'https://device.lan/feed',
    'http://insecure.example/rss',
    'https://user:pw@host.example/rss',
    'https://news.google.com/rss/search?q=health',
    'https://mail.example/private/feed',
    'https://service.example/feeds/1b2acd6e11fa78c29edccab/feed',
    'https://site.example/feed%3Fkey',
    'https://a.example/feed#personal',
    'https://a.example/subscriber/new.xml',
    'file:///note.xml',
  ];
  expect(
    parseOpml(xml(urls.map(url => '<outline xmlUrl="' + url + '"/>').join(''))),
  ).toEqual([]);
  expect(exportOpml(urls.map(url => ({url, name: 'private'}))).urls).toEqual(
    [],
  );
});

it('rejects DTDs, entities, oversized, deeply nested and malformed imports', () => {
  for (const value of [
    '<!DOCTYPE opml>' + xml('<outline/>'),
    '<!ENTITY x "unsafe">' + xml('<outline/>'),
    xml(' '.repeat(maxOpmlLength)),
    xml('<outline>'.repeat(30) + '</outline>'.repeat(30)),
    xml('<outline>'),
    '<rss/>',
  ])
    expect(() => parseOpml(value)).toThrow();
});
