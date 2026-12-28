import {v4 as uuid} from 'uuid';
import {clean, excerpt, noteText} from '../connections/source';
import type {Story} from '../interests/feed';
import type {Snapshot} from '../interests/snapshot';
import {storyKey, type Preferences} from '../notebook/discovery';
import {entry, type Entry} from '../notebook/recall';
import type {knowledgeThreads} from '../notebook/threads';
import {
  currentSource,
  record,
  reference,
  revisionOf,
  type Book,
  type Decision,
  type LivingData,
  type Question,
} from '.';

export type Update = {
  question: Question;
  source: Entry;
  story: Story;
  shared: string[];
  preview: string;
};

// Inferred labels can disappear as a collection grows. Keep the reader's
// explicitly followed sources and reviewed revisions on the same page.
export function withPages(
  map: ReturnType<typeof knowledgeThreads>,
  living?: LivingData,
) {
  if (!living) return map;
  const entries = new Map(map.knots.map(k => [k.key, k]));
  const extra = new Map<string, Set<Entry>>();
  const add = (label: string, key: string) => {
    const item = entries.get(key);
    if (!item) return;
    if (!extra.has(label)) extra.set(label, new Set());
    extra.get(label)!.add(item);
  };
  for (const q of living.questions) add(q.label, q.anchor.key);
  for (const d of living.history) {
    if (d.action === 'dismiss') continue;
    add(d.label, d.from.key);
    if (d.to) add(d.label, d.to.key);
  }
  const groups = map.groups.map(group => {
    const others = extra.get(group.label);
    if (!others) return group;
    extra.delete(group.label);
    return {
      ...group,
      items: [...new Set([...group.items, ...others])].sort(
        (a, b) => b.updated - a.updated,
      ),
    };
  });
  for (const [label, items] of extra) groups.push({label, items: [...items]});
  return {knots: map.knots, groups};
}

const noise = new Set(
  'does did there this these some could would have latest learn know tell more updates news information about'.split(
    ' ',
  ),
);
function words(s: string) {
  return [...entry('Note', '', {}, s, 0).terms].filter(
    w => w.length >= 3 && /\p{L}/u.test(w) && !noise.has(w),
  );
}
export function canFollow(s: string, source?: Entry) {
  const terms = words(s);
  return (
    s.trim().length <= 220 &&
    terms.length >= 2 &&
    (!source || terms.some(t => source.terms.has(t)))
  );
}

// Keep the editor and the matcher on the same source after a replacement.
export function questionSource(data: LivingData) {
  const replacement = new Map<string, string>();
  for (const d of data.history)
    if (d.action === 'replace' && d.to && !replacement.has(d.from.key))
      replacement.set(d.from.key, d.to.key);
  return (q: Question) => {
    let key = q.anchor.key;
    const seen = new Set<string>();
    while (replacement.has(key) && !seen.has(key)) {
      seen.add(key);
      key = replacement.get(key)!;
    }
    return key;
  };
}

// Compare already downloaded text only. A match is an invitation to compare,
// never a claim that a fact changed. Require evidence beyond the topic label.
export function questionMatches(
  book: Snapshot & Preferences & {stories: Story[]; living?: LivingData},
  knots: Entry[],
) {
  const matches = new Map<string, Update>();
  const data = book.living;
  if (!data?.questions.length || !book.stories.length) return matches;
  const feeds = new Set(
    book.sources.filter(s => !book.mutedFeeds?.includes(s.url)).map(s => s.url),
  );
  const reviewed = new Set([
    ...book.saved.map(revisionOf),
    ...data.history.map(d => d.revision),
  ]);
  const candidates = book.stories.flatMap(story => {
    if (!feeds.has(story.source.url) || reviewed.has(revisionOf(story)))
      return [];
    const url = storyKey(story.url);
    if (!url || book.skippedStories?.includes(url)) return [];
    const preview = excerpt(
      clean(story.title, 180),
      'Feed · ' + clean(story.source.name),
      story.summary,
      url,
    );
    return [
      {
        story,
        preview,
        terms: new Set(words(story.title + ' ' + story.summary)),
      },
    ];
  });
  if (!candidates.length) return matches;
  const texts = new Set(book.notes.map(n => n.text));
  const lookup = new Map(knots.map(k => [k.key, k]));
  const resolve = questionSource(data);
  for (const q of data.questions) {
    const key = resolve(q);
    const source = lookup.get(key);
    if (!source || !currentSource(data, key)) continue;
    const terms = words(q.prompt);
    let score = 0;
    for (const {story, preview, terms: content} of candidates) {
      const shared = terms.filter(word => content.has(word));
      if (shared.length < 2 || !shared.some(word => source.terms.has(word)))
        continue;
      const text =
        noteText(preview, q.label.startsWith('#') ? q.label : '') || preview;
      if (source.title === text || texts.has(text)) continue;
      const rank = shared.length;
      if (
        rank < score ||
        (rank === score &&
          story.date <= (matches.get(q.label)?.story.date ?? 0))
      )
        continue;
      matches.set(q.label, {question: q, source, story, preview: text, shared});
      score = rank;
    }
  }
  return matches;
}

type Action = Extract<
  Decision['action'],
  'replace' | 'context' | 'uncertain' | 'dismiss'
>;
export function review(book: Book, item: Update, action: Action) {
  const at = Date.now();
  const decision = {
    label: item.question.label,
    from: reference(item.source),
    action,
    at,
    revision: revisionOf(item.story),
  };
  if (action === 'dismiss') return {living: record(book, decision)};
  if (book.notes.some(n => n.text === item.preview))
    throw Error('Already saved');
  const note = {id: uuid(), updated: at, text: item.preview};
  const to = {key: 'Note:' + note.id, updated: at};
  return {
    notes: [note, ...book.notes],
    living: record(book, {...decision, to}),
  };
}
