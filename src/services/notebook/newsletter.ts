import {Buffer} from 'buffer';
import {clean} from '../connections/source';
import {parseArticle} from '../reader/article';

// A deliberately small reader for exported newsletters. Decode just one body,
// never another message, attachments, remote images, or the address headers.
const maxBody = 2 * 1024 * 1024;

function decode(value: string, encoding: string, charset = 'utf-8') {
  if (value.length > maxBody) return '';
  if (['7bit', '8bit', ''].includes(encoding)) return value;
  const format = /^(iso-8859-1|latin1)$/i.test(charset) ? 'latin1' : 'utf8';
  if (format === 'utf8' && !/^(utf-?8|us-ascii)$/i.test(charset)) return '';
  if (encoding === 'base64') {
    if (/[^A-Za-z0-9+/=\s]/.test(value)) return '';
    return Buffer.from(value, 'base64').toString(format);
  }
  if (encoding !== 'quoted-printable') return '';
  // Convert transfer escapes to bytes before interpreting UTF-8. Hermes
  // doesn't require a TextDecoder polyfill for this path.
  const bytes = Buffer.from(value);
  let end = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] !== 61) bytes[end++] = bytes[i];
    else if (bytes[i + 1] === 10) i++;
    else {
      const hex = bytes.toString('ascii', i + 1, i + 3);
      if (!/^[\da-f]{2}$/i.test(hex)) return '';
      bytes[end++] = Number.parseInt(hex, 16);
      i += 2;
    }
  }
  return bytes.toString(format, 0, end);
}

function decodeSubject(subject: string) {
  return clean(
    subject
      .slice(0, 2048)
      .replace(
        /[=]\?([^?]+)\?([bq])\?([^?]+)\?=/gi,
        (_, charset, format, body) =>
          format.toLowerCase() === 'q'
            ? decode(body.replace(/_/g, ' '), 'quoted-printable', charset)
            : decode(body, 'base64', charset),
      ),
    240,
  );
}

export function newsletterText(raw: string) {
  let subject = '';
  let parts = 0;

  function body(part: string, depth: number): string {
    if (++parts > 32 || depth > 5) return '';
    const end = part.indexOf('\n\n');
    if (end < 1 || end > 64 * 1024) return '';
    const headers = new Map<string, string>();
    for (const line of part
      .slice(0, end)
      .replace(/\n[ \t]+/g, ' ')
      .split('\n')) {
      const colon = line.indexOf(':');
      if (colon < 1) return '';
      const key = line.slice(0, colon).trim().toLowerCase();
      if (
        ![
          'subject',
          'content-type',
          'content-disposition',
          'content-transfer-encoding',
        ].includes(key)
      )
        continue;
      if (headers.has(key)) return '';
      headers.set(key, line.slice(colon + 1).trim());
    }
    const type = headers.get('content-type') ?? 'text/plain';
    const disposition = headers.get('content-disposition') ?? '';
    if (
      (disposition && !/^inline\b/i.test(disposition)) ||
      /;\s*(?:file)?name(?:\*\d*\*?)?\s*=/i.test(type + ';' + disposition)
    )
      return '';
    if (!depth) subject = decodeSubject(headers.get('subject') ?? '');
    const content = part.slice(end + 2);
    const mime = type.split(';', 1)[0].trim().toLowerCase();
    if (/^multipart\/(alternative|mixed|related)$/.test(mime)) {
      const boundary = /;\s*boundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i.exec(type);
      const marker = boundary?.[1] || boundary?.[2];
      if (!marker || marker.length > 70) return '';
      // Split on literal boundary lines only. Never construct a regex from mail.
      const sections = ('\n' + content).split('\n--' + marker, 34);
      for (let i = 1; i < sections.length - 1 && parts < 32; i++) {
        if (sections[i].startsWith('--')) break;
        if (!sections[i].startsWith('\n')) continue;
        const result = body(sections[i].slice(1), depth + 1);
        if (result) return result;
      }
      return '';
    }
    if (mime !== 'text/plain' && mime !== 'text/html') return '';
    const encoding = headers.get('content-transfer-encoding') ?? '';
    const charset = /;\s*charset\s*=\s*"?([^";\s]+)/i.exec(type)?.[1];
    const decoded = decode(content, encoding.toLowerCase(), charset);
    if (!decoded || decoded.includes('\0')) return '';
    if (mime === 'text/plain') return decoded.trim();
    try {
      return parseArticle(decoded).text;
    } catch {
      // An image-only HTML alternative can still have a plain text sibling.
      return '';
    }
  }

  const text = body(raw.replace(/\r\n/g, '\n'), 0);
  return text ? [subject, text].filter(Boolean).join('\n\n') : '';
}
