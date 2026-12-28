import {z} from 'zod';
import {sha256Hex} from '../../api/providerConnect/sha256';
import type {DocumentContent} from '../documents/types';
import type {Snapshot} from '../interests/snapshot';
import {entry, type Entry} from './recall';
import {personalScope, type Source} from './privateRecall';

// Store references only. Private text, questions, document titles and feed
// addresses never belong in the collection or its backup.
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const reference = z
  .object({
    kind: z.enum(['Document', 'Task', 'Note', 'Story']),
    id: z.string().min(1).max(256),
    page: z.number().int().positive().max(500).optional(),
    chunkId: z.string().min(1).max(100).optional(),
    offset: z.number().int().nonnegative().max(1_000_000),
    size: z.number().int().positive().max(360),
    revision: digest,
    needsReview: z.boolean(),
  })
  .strict()
  .refine(r =>
    r.kind === 'Document'
      ? !!r.page && !!r.chunkId
      : !r.page &&
        !r.chunkId &&
        (r.kind !== 'Story' || digest.safeParse(r.id).success),
  );
const collection = z
  .object({
    name: z.string().trim().min(1).max(60),
    reviewedAt: z.number().int().nonnegative(),
    entries: z.array(reference).min(1).max(5),
  })
  .strict();
export const agentCollectionsSchema = z
  .array(collection)
  .max(100)
  .refine(
    data => new Set(data.map(c => c.name.toLowerCase())).size === data.length,
  );
export type AgentCollections = z.infer<typeof agentCollectionsSchema>;
export type AgentCollection = AgentCollections[number];

function textOf(item: Entry) {
  return item.kind === 'Document'
    ? item.body
    : item.kind === 'Story'
      ? [item.title, item.body].filter(Boolean).join('\n')
      : item.title;
}
const revisionOf = (item: Entry) =>
  sha256Hex(JSON.stringify([item.updated, textOf(item)]));

export function rememberSelection(
  name: string,
  chosen: Map<Source, boolean>,
): AgentCollection {
  return collection.parse({
    name,
    reviewedAt: Date.now(),
    entries: Array.from(
      chosen,
      ([{item, excerpt, page, chunkId}, needsReview]) => ({
        kind: item.kind,
        id: item.kind === 'Story' ? sha256Hex(item.id) : item.id,
        ...(item.kind === 'Document' ? {page, chunkId} : {}),
        offset: textOf(item).indexOf(excerpt),
        size: excerpt.length,
        revision: revisionOf(item),
        needsReview,
      }),
    ),
  });
}

export function pruneCollections(
  collections: AgentCollections | undefined,
  book: Pick<Snapshot, 'notes' | 'saved'>,
) {
  if (!collections?.length) return collections;
  const notes = new Set(book.notes.map(n => n.id));
  const stories = collections.some(c => c.entries.some(r => r.kind === 'Story'))
    ? new Set(book.saved.map(s => sha256Hex(s.url)))
    : new Set<string>();
  return collections
    .map(c => ({
      ...c,
      entries: c.entries.filter(r =>
        r.kind === 'Note'
          ? notes.has(r.id)
          : r.kind === 'Story'
            ? stories.has(r.id)
            : true,
      ),
    }))
    .filter(c => c.entries.length);
}

export type ReviewDetails = {
  status: 'Updated' | 'Unchanged';
  needsReview: boolean;
};

// Restrict reads to the same allowlist as Ask privately, including after
// something has been reassigned to a project. No previous approval is reused.
export async function reviewCollection(
  saved: AgentCollection,
  book: Parameters<typeof personalScope>[0],
  scope: ReturnType<typeof personalScope>,
  read: (id: string) => Promise<DocumentContent>,
) {
  const details = new Map<Source, ReviewDetails>();
  const noteIds = new Set(
    saved.entries.filter(r => r.kind === 'Note').map(r => r.id),
  );
  const links = new Set(
    saved.entries.filter(r => r.kind === 'Story').map(r => r.id),
  );
  const {items} = personalScope(
    {
      ...book,
      notes: book.notes.filter(n => noteIds.has(n.id)),
      saved: links.size
        ? book.saved.filter(s => links.has(sha256Hex(s.url)))
        : [],
    },
    {loaded: false, error: null, resources: [], tasks: []},
    [],
  );
  for (const ref of saved.entries) {
    const {kind, id, page, chunkId} = ref;
    let item: Entry | undefined;
    if (kind === 'Document') {
      const doc = scope.documents.find(d => d.id === id);
      if (!doc) continue;
      const content = await read(id);
      const chunk = content.chunks.find(
        c => c.page === page && c.chunkId === chunkId,
      );
      if (chunk)
        item = entry(kind, id, doc, doc.title, doc.createdAt, chunk.text);
    } else {
      const pool = kind === 'Task' ? scope.items : items;
      item = pool.find(
        e =>
          e.kind === kind && (kind === 'Story' ? sha256Hex(e.id) : e.id) === id,
      );
    }
    if (!item) continue;
    const changed = revisionOf(item) !== ref.revision;
    const text = textOf(item);
    const start = ref.offset < text.length ? ref.offset : 0;
    const excerpt = text
      .slice(start, start + (changed ? 360 : ref.size))
      .trim();
    if (!excerpt) continue;
    details.set(
      {item, page, chunkId, excerpt, reason: ''},
      {
        status: changed ? 'Updated' : 'Unchanged',
        needsReview: changed || ref.needsReview,
      },
    );
  }
  return details;
}
