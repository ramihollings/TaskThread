import {Parser} from 'htmlparser2';
import {XMLParser} from 'fast-xml-parser';

export const MAX_FEEDS = 32;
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
      .slice(0, 65536)
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
// Only inspect metadata already in the feed. Never visit a story or an
// image host to discover a cover. The native reader checks the actual bytes.
function imagePicker() {
  let best = '';
  let distance = Infinity;
  let remaining = 64;
  const consider = (value: string, width: number, baseUrl: string) => {
    if (!value || remaining <= 0 || width < 32 || width > 4096) return;
    remaining--;
    const url = safe(value, baseUrl);
    if (!url || url === baseUrl) return;
    const path = new URL(url).pathname;
    if (
      /\.(?:gif|svg|avif|mp[34]|m4[av]|mov|webm|pdf|ogg|ico)$/i.test(path) ||
      /\/(?:pixel|tracker|beacon|spacer|blank|1x1|transparent|favicon|placeholder)(?:[.-]|$)/i.test(
        path,
      )
    )
      return;
    // Aim for a crisp phone-width cover without fetching a print original.
    const score = Math.abs(Math.log2(width / 1080));
    if (score < distance) {
      distance = score;
      best = url;
    }
  };
  const inspect = (
    attrs: Record<string, string>,
    baseUrl: string,
    fallback = 960,
  ) => {
    if (remaining <= 0) return;
    const attr = (key: string) => attrs[key] || '';
    const width = parseInt(attr('width'), 10);
    const height = parseInt(attr('height'), 10);
    const type = attr('type');
    if (
      (type && !/^image\/(?:p?jpeg|jpg|png|webp)\b/i.test(type)) ||
      (attr('medium') && !/^image$/i.test(attr('medium'))) ||
      'hidden' in attrs ||
      attr('aria-hidden') === 'true' ||
      /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attr('style')) ||
      width < 32 ||
      height < 32 ||
      height > 4096 ||
      width * height > 8000000
    )
      return;
    const origin = safe(attr('xml:base'), baseUrl) || baseUrl;
    const set = attr('data-srcset') || attr('srcset');
    // A data URI contains a comma. Never turn its payload into a relative link.
    const sizes = /data:/i.test(set) ? '' : set;
    if (sizes && !/[\s,]/.test(sizes)) consider(sizes, fallback, origin);
    for (const option of sizes.split(',', 12)) {
      const match = /^(\S+)\s+(\d+(?:\.\d+)?)([wx])$/.exec(option.trim());
      if (match)
        consider(
          match[1],
          Number(match[2]) * (match[3] === 'x' ? 540 : 1),
          origin,
        );
    }
    for (const key of [
      'data-src',
      'data-lazy-src',
      'data-original',
      'src',
      'url',
      'href',
      'poster',
    ]) {
      if (attr(key))
        consider(attr(key), Number.isNaN(width) ? fallback : width, origin);
    }
  };
  return {inspect, result: () => best};
}

// Share the same size and format rules with the on-device article reader.
export function coverImage(attrs: Record<string, string>, base: string) {
  const picker = imagePicker();
  picker.inspect(attrs, base);
  return picker.result();
}

function cover(entry: Record<string, any>, base: string, bodies: any[]) {
  const picker = imagePicker();
  const inspect = (node: any, origin: string, fallback = 960) => {
    const attrs: Record<string, string> = {};
    if (typeof node === 'string' || node?.url)
      attrs.url = raw(node?.url ?? node);
    if (node && typeof node === 'object') {
      for (const [key, value] of Object.entries(node)) {
        if (key.startsWith('@_')) attrs[key.slice(2)] = raw(value);
      }
    }
    picker.inspect(attrs, origin, fallback);
  };
  for (const group of [entry, ...list(entry['media:group'])]) {
    for (const node of list(group['media:content'])) {
      inspect(node, base);
      for (const thumb of list(node['media:thumbnail']))
        inspect(thumb, base, 240);
    }
    for (const thumb of list(group['media:thumbnail']))
      inspect(thumb, base, 240);
    for (const node of list(group.enclosure)) inspect(node, base);
    for (const node of list(group.link)) {
      if (node['@_rel'] === 'enclosure' && /^image\//i.test(node['@_type']))
        inspect(node, base);
    }
    for (const key of ['itunes:image', 'image']) {
      for (const node of list(group[key])) inspect(node, base);
    }
  }

  // Atom XHTML is parsed into nodes. CDATA and escaped HTML are strings.
  const walk = (node: any, parent: string) => {
    if (!node || typeof node !== 'object') return;
    const origin = safe(raw(node['@_xml:base']), parent) || parent;
    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith('@_') || /^(?:script|style)$/i.test(key)) continue;
      if (/^(?:\w+:)?(?:img|source)$/i.test(key)) {
        for (const image of list(child)) inspect(image, origin);
      } else walk(child, origin);
    }
  };
  for (const body of bodies) {
    if (!body) continue;
    walk(body, base);
    const html = raw(body).slice(0, 65536);
    if (!html.includes('<')) continue;
    new Parser({
      onopentag(tag, attrs) {
        if (tag === 'img') picker.inspect(attrs, base);
        if (tag === 'source' && attrs.srcset)
          picker.inspect({...attrs, src: ''}, base);
        if (tag === 'video' && attrs.poster)
          picker.inspect({poster: attrs.poster}, base);
      },
    }).end(html);
  }
  return picker.result();
}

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
  const root = data?.rss?.channel ?? data?.feed ?? data?.['rdf:RDF'];
  const rootBase = safe(raw(root?.['@_xml:base']), source.url) || source.url;
  for (const entry of list(
    data?.rss?.channel?.item ?? data?.feed?.entry ?? data?.['rdf:RDF']?.item,
  )) {
    const link = list(entry.link).find(
      l => !l['@_rel'] || l['@_rel'] === 'alternate',
    );
    const entryBase = safe(raw(entry['@_xml:base']), rootBase) || rootBase;
    const url = safe(raw(link?.['@_href'] ?? link ?? entry.guid), entryBase);
    const title = plain(raw(entry.title)).slice(0, 180);
    if (!title || !url || url === source.url) continue;
    const bodies = [
      entry.description,
      entry.summary,
      entry.content,
      entry['content:encoded'],
    ];
    const image = cover(
      entry,
      entry['@_xml:base'] || root?.['@_xml:base'] ? entryBase : url,
      bodies,
    );
    const summary = bodies.map(body => plain(raw(body))).find(Boolean) || '';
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
