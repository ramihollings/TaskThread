import {Parser} from 'htmlparser2';
import {coverImage, safe} from '../interests/feed';

export type Article = {
  title: string;
  text: string;
  image?: string;
  author?: string;
  publishedAt?: number;
  feed?: string;
  readingMinutes: number;
};

export function readingMinutes(text: string) {
  let glyphs = 0;
  let words = 0;
  let inWord = false;
  for (const c of text) {
    if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(c)) {
      glyphs++;
      inWord = false;
    } else if (/\s/.test(c)) {
      inWord = false;
    } else if (!inWord) {
      words++;
      inWord = true;
    }
  }
  return Math.max(1, Math.ceil(words / 225 + glyphs / 400));
}

// The native transport also checks DNS, redirects and the connected address.
// Don't even suggest a preview of a literal IP address.
export function publicPage(value: string, base?: string) {
  const url = safe(value, base);
  if (!url || url.length > 2048) return '';
  const host = new URL(url).hostname.replace(/\.$/, '');
  return /^[\d.]+$/.test(host) || /\.(?:local|localhost|internal)$/.test(host)
    ? ''
    : url;
}

const ignore = new Set(
  'script style noscript template iframe object embed svg canvas form button textarea select audio video nav footer aside dialog'.split(
    ' ',
  ),
);
const blocks = new Set(
  'article main section div p h1 h2 h3 h4 h5 h6 li pre hr br blockquote figcaption dd dt tr td th header'.split(
    ' ',
  ),
);
const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();

type Section = {
  start: number;
  end: number;
  size: number;
  image?: string;
  headline?: string;
};

// Streaming tokenizer only. No DOM, web view, remote assets or script execution.
// Keep the longest semantic article, then main, then the document's visible text.
// A file / newsletter has no base URL and never supplies a remote image.
export function parseArticle(input: string, base?: string): Article {
  const reject = () =>
    Error('No readable text here. Try opening the original.');
  if (
    !input ||
    input.length > 2097152 ||
    input.includes('\0') ||
    /^%PDF-/.test(input)
  )
    throw reject();

  const url = base && publicPage(base);
  let feed: string | undefined;
  const paragraphs: string[] = [];
  const meta = new Map<string, string>();
  const document: Section = {start: 0, end: 0, size: 0};
  const open = new Map<number, Section>();
  const best = new Map<string, Section>();
  const current = () => Array.from(open.values()).pop() ?? document;
  let depth = 0,
    nodes = 0,
    hidden = 0;
  let fragments: string[] = [];
  let remainingImages = 64;
  const take = () => {
    const value = tidy(fragments.join(''));
    fragments = [];
    return value;
  };
  const flush = () => {
    const text = take();
    if (text) {
      paragraphs.push(text);
      document.size += text.length;
    }
  };
  const image = (attrs: Record<string, string>) => {
    if (!url) return undefined;
    const href = coverImage(attrs, url);
    return (href && publicPage(href)) || undefined;
  };
  const social = (key: string) => {
    const src = meta.get(key);
    return src ? image({src}) : undefined;
  };

  if (!/<(?:!doctype|!--|[a-z][\w:.-]*[\s/>])/i.test(input)) {
    paragraphs.push(input.trim().replace(/\r\n?/g, '\n'));
  } else {
    new Parser({
      onopentag(tag, a) {
        if (++depth > 128 || ++nodes > 50000) throw reject();
        if (hidden) return;
        if (
          ignore.has(tag) ||
          a.hidden !== undefined ||
          a['aria-hidden'] === 'true' ||
          /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(
            a.style ?? '',
          ) ||
          /^(navigation|dialog|banner|contentinfo)$/i.test(a.role ?? '')
        ) {
          hidden = depth;
          return;
        }
        if (blocks.has(tag) || tag === 'title') flush();
        if (url && (tag === 'article' || tag === 'main')) {
          open.set(depth, {
            start: paragraphs.length,
            end: 0,
            size: document.size,
          });
        }
        // Discover a publisher's advertised subscription from this read only.
        // Never fetch it here, follow an unrelated site or retain a subscriber query.
        if (
          tag === 'link' &&
          url &&
          !feed &&
          /(^|\s)alternate(\s|$)/i.test(a.rel || '') &&
          /^application\/(rss|atom)\+xml(?:;|$)/i.test(a.type || '')
        ) {
          const candidate = publicPage(a.href, url);
          if (
            candidate &&
            !candidate.includes('?') &&
            new URL(candidate).origin === new URL(url).origin
          )
            feed = candidate;
        }
        if (tag === 'meta') {
          const key = (a.property || a.name || a.itemprop || '').toLowerCase();
          if (key && a.content && !meta.has(key) && meta.size < 256)
            meta.set(key, tidy(a.content.slice(0, 2048)));
        }
        if (tag === 'time' && a.datetime && !meta.has('datetime'))
          meta.set('datetime', a.datetime.slice(0, 64));
        if (
          (tag === 'img' || tag === 'source') &&
          url &&
          remainingImages-- > 0 &&
          !current().image &&
          !(
            Number.parseInt(a.width, 10) < 100 ||
            Number.parseInt(a.height, 10) < 60
          )
        ) {
          current().image = image(a);
        }
      },
      ontext(text) {
        if (!hidden) fragments.push(text);
      },
      onclosetag(tag) {
        if (hidden) {
          if (hidden === depth) hidden = 0;
        } else {
          if (tag === 'title') meta.set('title', take());
          if (tag === 'h1' && !current().headline) {
            const headline = take();
            current().headline = headline;
            if (!url && headline) paragraphs.push(headline);
          }
          if (blocks.has(tag)) flush();
          const section = open.get(depth);
          if (section) {
            section.end = paragraphs.length;
            section.size = document.size - section.size;
            if (section.size > (best.get(tag)?.size ?? 0))
              best.set(tag, section);
            open.delete(depth);
          }
        }
        depth--;
      },
    }).end(input);
    flush();
  }
  document.end = paragraphs.length;
  const section = best.get('article') || best.get('main') || document;
  const text = paragraphs.slice(section.start, section.end).join('\n\n');
  if (!text) throw reject();
  const title =
    meta.get('og:title') ||
    meta.get('twitter:title') ||
    section.headline ||
    document.headline ||
    meta.get('title') ||
    (url ? new URL(url).hostname : 'Document');
  const author =
    meta.get('author') || meta.get('article:author') || meta.get('dc.creator');
  const published = Date.parse(
    meta.get('article:published_time') ||
      meta.get('datepublished') ||
      meta.get('date') ||
      meta.get('datetime') ||
      '',
  );
  return {
    title: title.slice(0, 200),
    feed,
    text,
    image:
      social('og:image:secure_url') ||
      social('og:image') ||
      social('og:image:url') ||
      social('twitter:image') ||
      social('twitter:image:src') ||
      section.image,
    author: author?.slice(0, 120),
    publishedAt: Number.isFinite(published) ? published : undefined,
    readingMinutes: readingMinutes(text),
  };
}
