import {XMLParser, XMLValidator} from 'fast-xml-parser';
import {publicPage} from '../reader/article';
import type {Source} from './feed';

export const maxOpmlLength = 131072;

// Export only conservative public-looking addresses, never search queries,
// credentials or opaque subscriber links. The reader still reviews every URL.
function publicFeed(value: unknown) {
  if (
    typeof value !== 'string' ||
    !/^https:\/\/[a-z0-9.-]+(?:\/[a-z0-9._/-]*)?$/i.test(value)
  )
    return '';
  const url = publicPage(value);
  if (!url) return '';
  const {hostname, pathname} = new URL(url);
  if (
    !hostname.replace(/\.$/, '').includes('.') ||
    /\.(?:home|lan|intranet|arpa)\.?$/i.test(hostname) ||
    /(?:^|[./_-])(?:private|secret|token|auth|key|password|personal|subscriber|access|signed)(?:[./_-]|$)/i.test(
      hostname + pathname,
    ) ||
    /[a-z0-9]{20,}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}/i.test(hostname + pathname)
  )
    return '';
  return url;
}

export function parseOpml(xml: string): Source[] {
  if (
    xml.length > maxOpmlLength ||
    /<!\s*(?:doctype|entity)/i.test(xml) ||
    XMLValidator.validate(xml) !== true
  )
    throw Error('Invalid OPML');
  const doc = new XMLParser({
    ignoreAttributes: false,
    processEntities: false,
    parseTagValue: false,
    maxNestedTags: 24,
  }).parse(xml);
  if (!doc.opml?.body) throw Error('Missing OPML body');
  const feeds = new Map<string, Source>();
  function visit(outline: any): void {
    if (!outline || typeof outline !== 'object') return;
    if (Array.isArray(outline)) return outline.forEach(visit);
    const url = publicFeed(outline['@_xmlUrl'] ?? outline['@_xmlurl']);
    if (url) feeds.set(url, {name: new URL(url).hostname, url});
    visit(outline.outline);
  }
  visit(doc.opml.body.outline);
  return Array.from(feeds.values());
}

export function exportOpml(sources: Source[]) {
  // Use the hostname instead of the reader's personal title or search term.
  const urls = Array.from(
    new Set(sources.map(s => publicFeed(s.url)).filter(Boolean)),
  );
  const rows = urls.map(
    url =>
      '<outline type="rss" text="' +
      new URL(url).hostname +
      '" xmlUrl="' +
      url +
      '"/>',
  );
  const message = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0"><head><title>Task Thread feeds</title></head><body>',
    ...rows,
    '</body></opml>',
  ].join('\n');
  return {urls, message};
}
