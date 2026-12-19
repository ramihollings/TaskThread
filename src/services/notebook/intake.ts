import {clean, noteText} from '../connections/source';
import {extractDocumentText, MAX_ATTACHMENT_BYTES} from '../documentIngestion';
import type {DocumentImport} from '../documents/types';
import {fileFormat, richTextDecoder} from './fileFormats';
import {tagsIn} from './recall';

export type Intake = {
  kind: 'file' | 'link' | 'text';
  source: string;
  detail: string;
  notice?: string;
  excerpts: string[];
};

// A URL is a bookmark. Never resolve it, retrieve a title or send it to a model.
export function previewInput(input: string): Intake {
  const text = input.trim();
  if (!text || text.length > 4000)
    throw Error('Use 1–4,000 characters for a knot.');
  const links = text.match(/https?:\/\/\S*/giu) ?? [];
  if (links.length) {
    const hosts = new Set<string>();
    for (const link of links) {
      let url: URL;
      try {
        url = new URL(link);
      } catch {
        throw Error('Check the link and try again.');
      }
      if (url.username || url.password)
        throw Error('Remove sign-in details from the link before saving.');
      hosts.add(url.hostname);
    }
    return {
      kind: 'link',
      source:
        links.length === 1
          ? 'Link · ' + [...hosts][0]
          : 'Links · ' + hosts.size + (hosts.size === 1 ? ' site' : ' sites'),
      detail: 'Links stay unopened. Review the addresses for private details.',
      excerpts: [text],
    };
  }
  return {
    kind: 'text',
    source: 'Your text',
    detail: 'Check your words and any links before saving.',
    excerpts: [text],
  };
}

// Include the filename in the portable note, never the picker URI or a path.
export async function previewFile(
  file: DocumentImport,
  signal: AbortSignal,
): Promise<Intake> {
  if (signal.aborted) throw Error('File preview cancelled.');
  if (
    !/^(?:content:\/\/[^/]|file:\/\/\/(?!\/)|\/(?!\/))/.test(file.uri) ||
    file.uri.includes('\0')
  )
    throw Error('Choose a file on this device.');
  const base = file.name?.split(/[\\/]/).pop() ?? '';
  // Preserve the extension even on long names, particularly .eml files
  // whose provider reports plain text and would otherwise expose headers.
  const label = clean(base, 160) || 'Document';
  const name = label.endsWith('…')
    ? label + (/\.[a-z0-9]{1,12}$/i.exec(base)?.[0] ?? '')
    : label;
  const mime = file.type?.split(';', 1)[0].toLowerCase().trim();
  const format = fileFormat(name, mime);
  const referenceNotice =
    'File reference only. Keep the filename and description. The original stays where it is.' +
    (format === 'image'
      ? ' For text recognition, use Share → Task Thread from your gallery.'
      : '');
  const reference = (): Intake => ({
    kind: 'file',
    source: 'File · ' + name,
    notice: referenceNotice,
    detail:
      referenceNotice + ' Edit the description to remember why it matters.',
    excerpts: [
      'File reference' +
        (file.size ? ' · ' + file.size.toLocaleString() + ' bytes' : ''),
    ],
  });
  const metadataOnly = format === 'reference' || format === 'image';
  if (
    file.size != null &&
    (!Number.isSafeInteger(file.size) ||
      file.size < 1 ||
      (!metadataOnly && file.size > MAX_ATTACHMENT_BYTES))
  )
    throw Error('Choose a nonempty file up to 10 MiB.');
  if (metadataOnly) return reference();
  const rich = format === 'newsletter' || format === 'html';
  let attachment;
  try {
    attachment = await extractDocumentText(
      file.uri,
      name,
      format === 'document' ? mime : 'text/plain',
      file.size ?? undefined,
      signal,
      rich ? richTextDecoder(format) : undefined,
    );
  } catch {
    if (signal.aborted) throw Error('File preview cancelled.');
    throw Error(
      'Couldn’t read this file. Choose a text-based copy up to 10 MiB.',
    );
  }
  if (signal.aborted) throw Error('File preview cancelled.');
  const text = attachment.text.trim().replace(/[\uD800-\uDBFF]$/, '');
  if (rich && !text) return reference();
  if (!text || text.includes('\0'))
    throw Error('This file has no readable text. Try a text-based copy.');
  const excerpts: string[] = [];
  let rest = text;
  while (rest) {
    let end = Math.min(rest.length, 3700);
    if (end < rest.length) {
      const boundary = Math.max(
        rest.lastIndexOf('\n', end),
        rest.lastIndexOf(' ', end),
      );
      if (boundary > 2400) end = boundary;
      if (/[\uD800-\uDBFF]/.test(rest[end - 1])) end--;
    }
    excerpts.push(rest.slice(0, end).trimEnd());
    rest = rest.slice(end).trimStart();
  }
  const notice =
    (format === 'newsletter'
      ? 'Email preview excludes attachments and remote images.'
      : 'Text preview only. The original stays where it is.') +
    (attachment.truncated
      ? ' Preview limited to the first 12,000 characters.'
      : '');
  return {
    kind: 'file',
    source: 'File · ' + name,
    notice,
    detail: notice + ' Only the filename and selected text go into the knot.',
    excerpts,
  };
}

export function destination(text: string, thread: string) {
  const note = noteText(text, thread);
  if (!note) return {note: '', label: 'Save knot'};
  const original = tagsIn(text);
  const tags = tagsIn(note);
  const unchanged = tags.length === original.length;
  return {
    note: unchanged ? text : note,
    label:
      tags.length > 1
        ? 'Save to ' + tags.length + ' threads'
        : tags.length
          ? 'Save to ' + tags[0]
          : 'Save to Notebook',
  };
}
