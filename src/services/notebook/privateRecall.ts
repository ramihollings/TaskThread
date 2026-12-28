import type {DocumentRecord, DocumentSource} from '../documents/types';
import {currentSource, type Book} from '../living';
import {formatTaskDeadline} from '../workspace/parseReminder';
import type {WorkspaceLink, WorkspaceTask} from '../workspace/types';
import {entry, noteEntry, type Entry, searchEntries} from './recall';

// This is an allowlist, independent of the much wider Notebook browsing index.
// Exclude project records before reading pages or constructing embeddings.
export function personalScope(
  book: Book,
  workspace: {
    loaded: boolean;
    error: string | null;
    tasks: WorkspaceTask[];
    resources: WorkspaceLink[];
  },
  files: DocumentRecord[],
) {
  const items = [
    ...book.notes
      .filter(n => currentSource(book.living, 'Note:' + n.id))
      .map(noteEntry),
    ...book.saved
      .filter(s => currentSource(book.living, 'Story:' + s.url))
      .map(s => entry('Story', s.url, s, s.title, s.date, s.summary)),
  ];
  const documents = personalDocuments(workspace, files);
  if (workspace.loaded && !workspace.error) {
    for (const t of workspace.tasks) {
      if (t.status !== 'done' && t.projectId === null && !t.source) {
        const due = formatTaskDeadline(t.dueAt);
        items.push(
          entry(
            'Task',
            t.id,
            t,
            due ? 'Due ' + due + ' · ' + t.title : t.title,
            t.updatedAt,
          ),
        );
      }
    }
  }
  return {items, documents};
}
export function personalDocuments(
  workspace: {
    loaded: boolean;
    error: string | null;
    resources: WorkspaceLink[];
  },
  files: DocumentRecord[],
) {
  if (!workspace.loaded || workspace.error) return [];
  const linked = new Set(
    workspace.resources.filter(l => l.kind === 'document').map(l => l.id),
  );
  return files.filter(file => file.status === 'ready' && !linked.has(file.id));
}

// Question words and conversational openings otherwise swamp short queries.
const filler = new Set(
  'a an am are as at and be by can could did do does for from had has have how i in is it me my of on or please that the this to was we what when where which who why will with would you your s about again decide decided find get know last look much many mention mentioned note notes recall remember remind said save saved say show tell were write wrote'.split(
    ' ',
  ),
);
export function searchWords(question: string) {
  const words =
    question
      .slice(0, 512)
      .toLowerCase()
      .match(/#[\p{L}\p{N}_-]+|[\p{L}\p{N}]+/gu) ?? [];
  return [...new Set(words.filter(w => !filler.has(w)))].slice(0, 24).join(' ');
}

export type Source = {
  item: Entry;
  excerpt: string;
  page?: number;
  chunkId?: string;
  reason: string;
};

// Keep the actual passage around a match, including hits late in a long note.
// Overlap the windows to avoid cutting a short answer off at a boundary.
function excerptFor(text: string, words: string[]) {
  if (text.length <= 360) return text.trim();
  let best = '',
    score = -1;
  for (let i = 0; i < text.length; i += 180) {
    const chunk = text.slice(i, i + 360);
    const lower = chunk.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    const hits = words.reduce((n, w) => n + Number(lower.includes(w)), 0);
    if (hits > score) {
      best = chunk;
      score = hits;
    }
    if (i + 360 >= text.length) break;
  }
  return best.trim();
}

export function findSources(
  scope: ReturnType<typeof personalScope>,
  query: string,
  passages: DocumentSource[],
  scores?: Map<string, number>,
): Source[] {
  if (!query) return [];
  const pool = [...scope.items];
  const pages = new Map<Entry, DocumentSource>();
  for (const passage of passages) {
    const doc = scope.documents.find(d => d.id === passage.documentId);
    if (!doc) continue;
    const item = entry(
      'Document',
      doc.id,
      doc,
      doc.title,
      doc.createdAt,
      passage.text,
    );
    pool.push(item);
    pages.set(item, passage);
  }
  const words = query.normalize('NFD').replace(/\p{M}/gu, '').split(' ');
  const results: Source[] = [];
  const seen = new Set<string>();
  for (const {entry: item, why, score} of searchEntries(pool, query, scores)) {
    // Broad categories like "Home" are for browsing, not evidence.
    if (score <= 20 || (why === 'Similar meaning' && score < 40)) continue;
    const text =
      item.kind === 'Document'
        ? item.body
        : item.kind === 'Story'
          ? [item.title, item.body].filter(Boolean).join('\n')
          : item.title;
    const excerpt = excerptFor(text, words);
    if (!excerpt || seen.has(excerpt.toLowerCase())) continue;
    const {page, chunkId} = pages.get(item) ?? {};
    seen.add(excerpt.toLowerCase());
    results.push({item, page, chunkId, excerpt, reason: why});
    if (results.length === 5) break;
  }
  return results;
}
