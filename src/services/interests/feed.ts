import {XMLParser} from 'fast-xml-parser';

export type Source = {name: string; url: string};
export type Story = {
  source: Source;
  title: string;
  url: string;
  summary: string;
  image: string;
  date: number;
};
export const presets: Source[] = [
  ['Cloudflare', 'blog.cloudflare.com/rss/'],
  ['GitHub', 'github.blog/feed/'],
  ['AI', 'openai.com/news/rss.xml'],
  ['Space', 'www.nasa.gov/feed/'],
  ['Tech', 'www.theverge.com/rss/index.xml'],
  ['Science', 'www.sciencedaily.com/rss/top.xml'],
  ['Android', 'www.androidauthority.com/feed/'],
  ['Environment', 'www.theguardian.com/environment/rss'],
  ['Travel', 'www.theguardian.com/travel/rss'],
  ['Food', 'www.theguardian.com/food/rss'],
].map(([name, path]) => ({name, url: 'https://' + path}));

export function safe(value: unknown, base?: string) {
  if (typeof value !== 'string' || !value.trim() || value.length > 2048)
    return '';
  try {
    const u = base ? new URL(value, base) : new URL(value);
    if (
      u.protocol !== 'https:' ||
      u.username ||
      u.password ||
      u.port ||
      !u.hostname.includes('.') ||
      u.hostname.endsWith('.local')
    )
      return '';
    u.hash = '';
    return u.href;
  } catch {
    return '';
  }
}
export function follow(input: string): Source | null {
  const name = input.trim();
  if (!name) return null;
  if (/^[\w+.-]+:|^www\./i.test(name)) {
    const url = safe(name);
    return url ? {name: new URL(url).hostname, url} : null;
  }
  return name.length <= 100
    ? {
        name,
        url:
          'https://news.google.com/rss/search?q=' +
          encodeURIComponent(name) +
          '&hl=en-US&gl=US&ceid=US:en',
      }
    : null;
}
const entities: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  ndash: '–',
  mdash: '—',
};
function decode(s: string) {
  return s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, key) => {
    const code = Number(key.slice(1).replace(/^x/i, '0x'));
    return key.startsWith('#') && code > 0 && code <= 0x10ffff
      ? String.fromCodePoint(code)
      : (entities[key] ?? all);
  });
}
const list = (value: any): any[] =>
  Array.isArray(value) ? value : value ? [value] : [];
const raw = (v: any) =>
  decode(String(v?.['#text'] ?? (typeof v === 'string' ? v : '')));
const plain = (s: string) =>
  decode(
    s
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
export function merge(items: Story[]) {
  return [...new Map([...items].reverse().map(i => [i.url, i])).values()].sort(
    (a, b) => b.date - a.date,
  );
}
export function parseFeed(xml: string, source: Source) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml) || xml.length > 2097152)
    throw Error('Unsupported feed');
  const data = new XMLParser({
    ignoreAttributes: false,
    parseTagValue: false,
    processEntities: false,
    maxNestedTags: 64,
  }).parse(xml);
  const items: Story[] = [];
  for (const entry of list(
    data?.rss?.channel?.item ?? data?.feed?.entry ?? data?.['rdf:RDF']?.item,
  )) {
    const link = list(entry.link).find(
      l => !l['@_rel'] || l['@_rel'] === 'alternate',
    );
    const url = safe(raw(link?.['@_href'] ?? link ?? entry.guid), source.url);
    const title = plain(raw(entry.title)).slice(0, 180);
    if (!title || !url || url === source.url) continue;
    const body = raw(entry.description || entry.summary || entry.content);
    const media = [entry, ...list(entry['media:group'])].flatMap(group => [
      ...list(group['media:content']),
      ...list(group['media:thumbnail']),
      ...list(group.enclosure),
      ...list(group.link).filter(
        m => m['@_rel'] === 'enclosure' && m['@_type']?.startsWith('image/'),
      ),
    ]);
    const image =
      media
        .filter(
          m =>
            (!m['@_type'] || m['@_type'].startsWith('image/')) &&
            (!m['@_medium'] || m['@_medium'] === 'image'),
        )
        .map(m => safe(raw(m['@_url'] || m['@_href']), url))
        .find(Boolean) ||
      safe(
        /<img\b[^>]*?\s(?:data-)?src\s*=\s*["']([^"']+)/i.exec(
          body + raw(entry['content:encoded']),
        )?.[1],
        url,
      );
    const summary = plain(body);
    items.push({
      title,
      url,
      source,
      image,
      summary: summary === title ? '' : summary.slice(0, 350),
      date:
        Date.parse(
          raw(
            entry.pubDate ||
              entry.published ||
              entry.updated ||
              entry['dc:date'],
          ),
        ) || 0,
    });
    if (items.length >= 30) break;
  }
  if (!items.length) throw Error('No readable stories');
  return merge(items);
}
