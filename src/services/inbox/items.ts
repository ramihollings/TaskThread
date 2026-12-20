import {v4 as uuid} from 'uuid';
import {z} from 'zod';
import type {Story} from '../interests/feed';
import type {Note} from '../interests/snapshot';
import type {DocumentRecord} from '../documents/types';
import {storyKey} from '../notebook/discovery';
import type {Intake} from '../notebook/intake';
import {publicPage} from '../reader/article';
import {clean} from '../connections/source';

// The queue holds only explicit imports and offline copies. Everything else
// is a view over its source, so removing a document or mail hides it at once.
export const copySchema = z.object({
  id: z
    .string()
    .min(1)
    .max(2100)
    .refine(v => /^(local|web):/.test(v)),
  kind: z.enum(['RSS', 'Article', 'Newsletter', 'File', 'PDF', 'Text']),
  title: z.string().min(1).max(240),
  source: z.string().max(260),
  date: z.number().finite(),
  text: z.string().max(120000),
  url: z.string().max(2048).optional(),
  image: z.string().max(2048).optional(),
  pinned: z.boolean().optional(),
  offline: z.boolean().optional(),
  feed: z.string().max(2048).optional(),
  detail: z.string().max(360).optional(),
});
export type Copy = z.infer<typeof copySchema>;
export type Item = Omit<Copy, 'kind'> & {
  kind: Copy['kind'] | 'Email';
  documentId?: string;
  matchPage?: number;
  noteId?: string;
  sender?: string;
  local?: boolean;
};
type Letter = {
  id: string;
  title: string;
  sender: string;
  text: string;
  date: number;
  newsletter: boolean;
};
export type Flags = {
  read?: boolean;
  star?: boolean;
  later?: boolean;
  archive?: boolean;
  folder?: string;
  page?: number;
};
export type Marks = Record<string, Flags>;
export const filters = [
  'All',
  'Unread',
  'Later',
  'Starred',
  'Offline',
  'RSS',
  'Newsletters',
  'Email',
  'Articles',
  'PDFs',
  'Files',
  'Archive',
] as const;
export type Filter = (typeof filters)[number];
export const articleURL = (url?: string) =>
  url && storyKey(url) ? publicPage(url) : '';
export const address = (url: string) => 'web:' + (storyKey(url) || url);
const fileKind = (name: string) =>
  /\.pdf$/i.test(name) ? 'PDF' : /\.eml$/i.test(name) ? 'Newsletter' : 'File';
const bareURL = (body: string) =>
  /^https?:\/\/\S{1,2040}$/i.test(body) ? body : undefined;

export function fromIntake(preview: Intake, date = Date.now()): Copy {
  const text = preview.excerpts.join('\n\n').trim();
  const file = preview.kind === 'file';
  const name = preview.source.replace(/^File · /, '');
  const links =
    preview.kind === 'link'
      ? text.match(/https?:\/\/[^\s]{1,2048}(?=\s|$)/gi)
      : null;
  const url = links?.length === 1 ? links[0] : undefined;
  const caption = url ? text.replace(url, '').trim() : text;
  const web = url && articleURL(url);
  return {
    id: web ? address(web) : 'local:' + uuid(),
    kind: file ? fileKind(name) : preview.kind === 'link' ? 'Article' : 'Text',
    title: file
      ? name
      : url
        ? clean(caption, 150) || new URL(url).hostname
        : clean(text, 100) || 'Clipping',
    source: file ? 'On this device' : preview.source,
    text: caption,
    url,
    date,
    detail: file ? preview.notice : undefined,
  };
}

export function collect(
  copies: Copy[],
  stories: Story[],
  saved: Story[],
  notes: Note[],
  documents: DocumentRecord[],
  letters: Letter[],
): Item[] {
  const unique = new Map<string, Item>();
  for (const s of [...stories, ...saved]) {
    if (!articleURL(s.url)) continue;
    const id = address(s.url);
    if (!unique.has(id))
      unique.set(id, {
        id,
        title: s.title,
        kind: 'RSS',
        source: s.source.name,
        date: s.date,
        text: s.summary,
        url: s.url,
        image: s.image || undefined,
      });
  }
  for (const n of notes) {
    const [first, ...rest] = n.text.trim().split('\n');
    const file = first.startsWith('File · ');
    const url = file ? undefined : bareURL(first);
    if (!file && !url) continue;
    const id = url && articleURL(url) ? address(url) : 'note:' + n.id;
    if (unique.has(id)) continue;
    const title = file ? first.slice(7) : clean(first, 100);
    unique.set(id, {
      id,
      kind: file ? fileKind(title) : 'Article',
      title,
      source: 'Notebook',
      text: rest.join('\n'),
      url,
      noteId: n.id,
      date: n.updated,
    });
  }
  for (const c of copies) {
    const previous = unique.get(c.id);
    // A plain bookmark can borrow the feed summary, never overwrite an offline read.
    unique.set(c.id, {
      ...c,
      ...(previous?.kind === 'RSS' ? {kind: 'RSS' as const} : {}),
      ...(previous && c.url && !c.offline && !c.text
        ? {title: previous.title, image: previous.image, text: previous.text}
        : {}),
      local: !c.pinned,
    });
  }
  for (const doc of documents) {
    const id = 'doc:' + doc.id;
    unique.set(id, {
      id,
      kind: doc.kind === 'pdf' ? 'PDF' : 'File',
      title: doc.title,
      date: doc.createdAt,
      documentId: doc.id,
      source: 'Documents',
      text: '',
      detail:
        doc.kind.toUpperCase() +
        ' · ' +
        doc.pageCount +
        (doc.kind === 'pdf' ? ' pages' : ' sections'),
    });
  }
  for (const m of letters) {
    const id = 'mail:' + m.id;
    unique.set(id, {
      ...m,
      id,
      source: m.sender,
      kind: m.newsletter ? 'Newsletter' : 'Email',
    });
  }
  return [...unique.values()].sort((a, b) => b.date - a.date);
}

export function select(
  items: Item[],
  marks: Marks,
  filter: Filter,
  query: string,
) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter(item => {
    const f = marks[item.id] || {};
    if (!!f.archive !== (filter === 'Archive')) return false;
    switch (filter) {
      case 'Unread':
        if (f.read) return false;
        break;
      case 'Later':
        if (!f.later) return false;
        break;
      case 'Starred':
        if (!f.star) return false;
        break;
      case 'Offline':
        if (!item.offline) return false;
        break;
      case 'RSS':
        if (item.kind !== 'RSS') return false;
        break;
      case 'Newsletters':
        if (item.kind !== 'Newsletter') return false;
        break;
      case 'Email':
        if (!item.id.startsWith('mail:')) return false;
        break;
      case 'Articles':
        if (item.kind !== 'Article' && item.kind !== 'RSS') return false;
        break;
      case 'PDFs':
        if (item.kind !== 'PDF') return false;
        break;
      case 'Files':
        if (
          !['PDF', 'File'].includes(item.kind) &&
          !(item.kind === 'Newsletter' && !item.sender)
        )
          return false;
        break;
    }
    if (!words.length) return true;
    const body = [item.title, item.source, item.kind, item.url, item.text]
      .join(' ')
      .toLowerCase();
    return words.every(w => body.includes(w));
  });
}

// Use the same editable, attributed preview as local files. The complete
// source URL and every word to be saved appear before confirmation.
export function clipping(item: Item, quote?: string): Intake {
  const source = [clean(item.title, 180), clean(item.source, 180), item.url]
    .filter(Boolean)
    .join('\n');
  const body = quote?.trim() || item.text.trim();
  const budget = Math.min(3700, 3985 - source.length);
  if (!body || body === item.url)
    return {
      kind: 'link',
      source: 'Bookmark',
      detail: 'Check the address before saving.',
      excerpts: [item.url || source],
    };
  const limit = /[\uD800-\uDBFF]/.test(body[budget - 1]) ? budget - 1 : budget;
  return {
    kind: 'file',
    source,
    detail:
      (body.length > limit ? 'First excerpt only. ' : '') +
      'Keep only what you have permission to save.',
    excerpts: [body.slice(0, limit)],
  };
}
