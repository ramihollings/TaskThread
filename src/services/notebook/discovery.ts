import {currentSource, revisionOf, type LivingData} from '../living';
import type {Story} from '../interests/feed';
import type {Snapshot} from '../interests/snapshot';
import {clean, excerpt, noteText} from '../connections/source';
import {entry, type Entry} from './recall';

export type Match = {
  evidence: Entry;
  words: string[];
  tag?: string;
  score: number;
};

type Book = Pick<Snapshot, 'notes' | 'saved'>;
const noise = new Set(
  'about after again also among another anyone article based before being best between could days does every everything first great have into just last latest learn like many might more most news only other over people post read research review said same shows some story study such than their them these they those through today under update using very want week were what when where which while will with would year years your'.split(
    ' ',
  ),
);
const specific = (term: string) =>
  term.length >= 4 &&
  term.length <= 48 &&
  /\p{L}/u.test(term) &&
  !noise.has(term);

// Use the actual content for matching. A shared publisher or URL is not evidence.
export function buildMatcher(book: Book) {
  const index = new Map<string, Entry[]>();
  const add = (item: Entry) => {
    for (const term of item.terms) {
      if (!specific(term)) continue;
      const bucket = index.get(term) ?? [];
      bucket.push(item);
      index.set(term, bucket);
    }
  };
  for (const note of book.notes) {
    // Skip the origin line on imported knots so one save cannot seed a
    // chain of suggestions based solely on the provider.
    const lines = note.text.split('\n');
    if (lines[0].startsWith('File · ')) lines.shift();
    if (
      /^(?:Feed · |MCP · |GitHub stars$|Recent Drive files$|Notion pages$)/.test(
        lines[1] ?? '',
      )
    )
      lines.splice(1, 1);
    const evidence = entry(
      'Note',
      note.id,
      note,
      lines.join(' '),
      note.updated,
    );
    add({...evidence, title: note.text});
  }
  for (const story of book.saved) {
    add(
      entry('Story', story.url, story, story.title, story.date, story.summary),
    );
  }

  return (title: string, body = ''): Match | undefined => {
    const headline = entry('Story', '', {}, title, 0).terms;
    const words = new Set([
      ...headline,
      ...entry('Story', '', {}, body, 0).terms,
    ]);
    const hits = new Map<Entry, string[]>();
    for (const word of words) {
      for (const item of index.get(word) ?? []) {
        const shared = hits.get(item) ?? [];
        shared.push(word);
        hits.set(item, shared);
      }
    }

    let best: Match | undefined;
    for (const [evidence, shared] of hits) {
      const tags = evidence.tags.filter(t => noteText('knot', t));
      const direct = tags.find(t => shared.includes(t.slice(1)));
      const tag = direct ?? (tags.length === 1 ? tags[0] : undefined);
      const titleHits = shared.filter(word => headline.has(word));
      // One weak match in an excerpt is too noisy to interrupt someone.
      if (
        shared.length < 2 &&
        !direct &&
        !(tag && titleHits.length && shared[0].length >= 5)
      )
        continue;
      const score =
        Math.min(shared.length, 5) * 2 +
        Math.min(titleHits.length, 3) * 2 +
        (direct ? 5 : tag ? 1 : 0);
      if (
        !best ||
        score > best.score ||
        (score === best.score && evidence.updated > best.evidence.updated)
      ) {
        best = {evidence, words: shared.slice(0, 2), tag, score};
      }
    }
    return best;
  };
}

export const reason = (match: Match) =>
  match.words.map(word => '“' + word + '”').join(' and ') +
  (match.tag
    ? ' in ' + match.tag
    : match.evidence.kind === 'Story'
      ? ' in a saved story'
      : ' in your notes');

// Keep query parameters that distinguish articles. Ignore tracking variants.
export function storyKey(url: string) {
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol !== 'https:' ||
      parsed.username ||
      parsed.password ||
      parsed.port
    )
      return '';
    parsed.hash = '';
    const remove: string[] = [];
    let privateLink = false;
    parsed.searchParams.forEach((_, key) => {
      if (
        /^(token|access_token|api[_-]?key|signature|sig|x-amz-signature|x-goog-signature)$/i.test(
          key,
        )
      )
        privateLink = true;
      if (/^(utm_.+|gclid|fbclid)$/i.test(key)) remove.push(key);
    });
    for (const key of remove) parsed.searchParams.delete(key);
    return privateLink || parsed.href.length > 2048 ? '' : parsed.href;
  } catch {
    return '';
  }
}

export type Preferences = {
  mutedFeeds?: string[];
  skippedStories?: string[];
};
export type Discovery = {
  id: string;
  story: Story;
  preview: string;
  match: Match;
};

export function discover(
  book: Snapshot & Preferences & {stories: Story[]; living?: LivingData},
) {
  const active = new Set(
    book.sources.map(s => s.url).filter(url => !book.mutedFeeds?.includes(url)),
  );
  if (
    !active.size ||
    !book.stories.length ||
    !(book.notes.length || book.saved.length)
  )
    return [];
  const reviewed = new Set(book.living?.history.map(change => change.revision));
  const match = buildMatcher(
    book.living
      ? {
          notes: book.notes.filter(n =>
            currentSource(book.living, 'Note:' + n.id),
          ),
          saved: book.saved.filter(s =>
            currentSource(book.living, 'Story:' + s.url),
          ),
        }
      : book,
  );
  const seen = new Set([
    ...(book.skippedStories ?? []),
    ...book.saved.map(s => storyKey(s.url)),
  ]);
  for (const note of book.notes) {
    for (const url of note.text.match(/https:\/\/[^\s]+/gi) ?? [])
      seen.add(storyKey(url));
  }
  const queue: Discovery[] = [];
  for (const story of book.stories) {
    if (
      !active.has(story.source.url) ||
      (reviewed.size && reviewed.has(revisionOf(story)))
    )
      continue;
    const id = storyKey(story.url);
    if (!id || seen.has(id)) continue;
    const hit = match(story.title, story.summary);
    if (!hit) continue;
    seen.add(id);
    const preview = excerpt(
      clean(story.title, 180),
      'Feed · ' + clean(story.source.name),
      story.summary,
      id,
    );
    queue.push({id, story, preview, match: hit});
  }
  return queue.sort(
    (a, b) => b.match.score - a.match.score || b.story.date - a.story.date,
  );
}
