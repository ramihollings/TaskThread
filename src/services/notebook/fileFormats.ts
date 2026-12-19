import {detectDocKind} from '../documentIngestion';
import {parseArticle} from '../reader/article';
import {newsletterText} from './newsletter';

const textTypes = new Set(
  (
    'md markdown mdx org rst tex csv tsv json jsonl ndjson yaml yml toml xml opml rss atom ' +
    'log ini conf sql srt vtt ics js jsx ts tsx py java kt kts swift rb rs go c h cpp hpp cs ' +
    'css scss php sh bash zsh lua dart vue svelte ex exs scala r diff patch'
  ).split(' '),
);

/** File extensions are often more precise than picker-supplied MIME types. */
export function fileFormat(name: string, type = '') {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
  const mime = type.split(';', 1)[0].toLowerCase().trim();
  if (ext === 'pdf' || ext === 'docx') return 'document';
  if (ext === 'eml' || mime === 'message/rfc822') return 'newsletter';
  if (
    ['htm', 'html', 'xhtml'].includes(ext) ||
    ['text/html', 'application/xhtml+xml'].includes(mime)
  )
    return 'html';
  if (textTypes.has(ext)) return 'text';
  if (
    ['png', 'jpg', 'jpeg', 'webp'].includes(ext) ||
    /^image\/(png|jpeg|webp)$/.test(mime)
  )
    return 'image';
  if (detectDocKind(name, mime)) return 'document';
  if (
    mime.startsWith('text/') ||
    /^application\/(?:[\w.-]+\+)?(?:json|xml|yaml|javascript|typescript|ndjson|x-ndjson)$/.test(
      mime,
    )
  )
    return 'text';
  return 'reference';
}

export function richTextDecoder(format: 'html' | 'newsletter') {
  return (raw: string) => {
    try {
      return format === 'newsletter'
        ? newsletterText(raw)
        : parseArticle(raw).text;
    } catch {
      // Unreadable markup, unsupported MIME and image-only mail become
      // filename references. Never substitute raw HTML or private headers.
      return '';
    }
  };
}
