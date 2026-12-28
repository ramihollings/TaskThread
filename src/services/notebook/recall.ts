import type {Note} from '../interests/snapshot';
import type {Story} from '../interests/feed';
import type {MemoryRecord} from '../memory/types';
import {isGlobalMemoryScope} from '../memory/types';
import {contextTerms} from '../memory/retrieval';
import type {SearchCandidate} from '../memory/semanticPack';

type Kind =
  | 'Note'
  | 'Story'
  | 'Document'
  | 'Space'
  | 'Task'
  | 'Project'
  | 'Recording'
  | 'Memory';
export interface Entry {
  key: string;
  id: string;
  kind: Kind;
  title: string;
  body: string;
  url: string;
  updated: number;
  owner: object;
  search: string;
  tags: string[];
  terms: Set<string>;
  topics: Set<string>;
  domain: string;
}
export type Hit = {entry: Entry; why: string; score: number};
export type Collection = {label: string; keys: Set<string>};

const fold = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const common = new Set(
  'note notes new idea ideas plan plans planning save saved find show about need look into check read want get make have has some now next later today tomorrow week month year should just also more first work here there things remember still these need using will from other our been would very they their them than then were also before after over under again take time could use see link links story stories'.split(
    ' ',
  ),
);

// Small, offline vocabulary for grouping recurring subjects even without MiniLM.
// User tags and terms from the actual collection take precedence.
const subjects = new Map<string, string>();
for (const [topic, words] of Object.entries({
  Travel:
    'travel trip vacation holiday flights flight airport airfare hotel hotels lodging accommodation itinerary passport tourism train tickets',
  Finance:
    'finance finances financial budget budgeting expenses expense bills savings money banking bank investment investments retirement mortgage taxes tax salary income',
  Cooking:
    'cooking cook meal meals food dinner breakfast recipe recipes lunch baking ingredients',
  Garden:
    'garden gardening plants planting herbs basil tomatoes seedlings seeds',
  Health:
    'health medical doctor hospital dentist dental medication prescription pharmacy',
  Fitness: 'fitness exercise running gym workout training marathon cycling',
  Learning:
    'learning study studying classes course courses exams school university lessons homework',
  Reading: 'reading books book novels novel author library',
  Design: 'design designer mockup prototype typography figma wireframes',
  Software:
    'software code coding programming developer development github android javascript typescript firebase',
  Home: 'housing apartment house rental rent lease landlord moving furniture',
  Career:
    'career job jobs employment interview interviews resume hiring recruiting',
}))
  for (const word of words.split(' ')) subjects.set(word, topic);

function tagsFrom(normalized: string) {
  return [
    ...new Set(
      normalized.match(/(?:^|\s)#[\p{L}\p{N}_-]+/gu)?.map(tag => tag.trim()) ??
        [],
    ),
  ];
}

export const tagsIn = (text: string) =>
  tagsFrom(fold(text.replace(/https?:\/\/\S+/gi, ' ')));

function describe(text: string) {
  const normalized = fold(text);
  const tags = tagsFrom(normalized);
  const terms = new Set(contextTerms(normalized).filter(t => !common.has(t)));
  const topics = new Set<string>();
  for (const word of terms) {
    const subject = subjects.get(word);
    if (subject) topics.add(subject);
  }
  return {tags, terms, topics};
}

export function entry(
  kind: Kind,
  id: string,
  owner: object,
  title: string,
  updated: number,
  body = '',
  url = '',
): Entry {
  const full = [title, body, url].join(' ');
  let domain = '';
  const link = full.match(/https:\/\/[^\s]+/i)?.[0];
  if (link) {
    try {
      domain = new URL(link).hostname.replace(/^www\./, '');
    } catch {
      /* plain text */
    }
  }
  return {
    kind,
    id,
    key: kind + ':' + id,
    owner,
    title,
    body,
    url,
    updated,
    search: fold(full),
    domain,
    ...describe(full.replace(/https?:\/\/\S+/gi, ' ')),
  };
}
// Saved entries are immutable store snapshots. Reuse normalized text and
// token sets while browsing or changing filters on larger collections.
function cachedEntry<T extends object>(create: (item: T) => Entry) {
  const entries = new WeakMap<T, Entry>();
  return (item: T) => {
    let value = entries.get(item);
    if (!value) {
      value = create(item);
      entries.set(item, value);
    }
    return value;
  };
}
export const noteEntry = cachedEntry((n: Note) =>
  entry('Note', n.id, n, n.text, n.updated),
);
export const storyEntry = cachedEntry((s: Story) =>
  entry(
    'Story',
    s.url,
    s,
    s.title,
    s.date,
    s.summary + ' ' + s.source.name,
    s.url,
  ),
);
export function generalMemories(
  memories: MemoryRecord[],
  linked: (kind: 'chat' | 'memory', id: string) => boolean,
) {
  return memories
    .filter(
      m =>
        isGlobalMemoryScope(m.scope) &&
        !linked('memory', m.id) &&
        !(m.sourceSessionId && linked('chat', m.sourceSessionId)),
    )
    .map(m => entry('Memory', m.id, m, m.title, m.updatedAt, m.content));
}
export const savedItem = (e: Entry) => e.kind === 'Note' || e.kind === 'Story';

const meaningful = (word: string) => word.length >= 4 && !/^\d+$/u.test(word);
export function collections(items: Entry[]): Collection[] {
  const groups = new Map<
    string,
    {label: string; keys: Set<string>; priority: number}
  >();
  function add(item: Entry, label: string, priority: number) {
    const id = fold(label);
    if (!groups.has(id)) groups.set(id, {label, keys: new Set(), priority});
    const group = groups.get(id)!;
    group.keys.add(item.key);
    group.priority = Math.max(priority, group.priority);
  }
  for (const item of items) {
    if (!savedItem(item)) continue;
    for (const tag of item.tags) add(item, tag, 5);
    for (const topic of item.topics) add(item, topic, 4);
    if (item.domain) {
      add(item, item.domain, 3);
      add(item, 'Links', 1);
    }
    for (const word of item.terms) {
      if (meaningful(word) && word.length <= 24 && !subjects.has(word))
        add(item, word, 2);
    }
  }
  const seen = new Set<string>();
  const result: Collection[] = [];
  for (const group of [...groups.values()].sort(
    (a, b) => b.priority - a.priority || b.keys.size - a.keys.size,
  )) {
    if (group.keys.size < 2 && !group.label.startsWith('#')) continue;
    const signature = JSON.stringify([...group.keys]);
    if (seen.has(signature)) continue;
    seen.add(signature);
    result.push({label: group.label, keys: group.keys});
    if (result.length === 6) break;
  }
  return result;
}

export function candidates(items: Entry[]): SearchCandidate[] {
  // Prefer the newest notes and bookmarks. Spend the remaining budget
  // on the newest titles and general memories. All items keep text search.
  const saved = items.filter(savedItem);
  const other = items
    .filter(e => !savedItem(e))
    .sort((a, b) => b.updated - a.updated);
  return [...saved, ...other].slice(0, 256).map(e => ({
    id: e.key,
    owner: e.owner,
    text: (e.title + ' ' + e.body).trim().slice(0, 1400),
  }));
}

function overlap(a: Set<string>, b: Set<string>) {
  return [...a].filter(term => b.has(term));
}
type Scores = ReadonlyMap<string, number>;
export function searchEntries(
  items: Entry[],
  input: string,
  scores?: Scores,
): Hit[] {
  const query = fold(input.trim());
  const tokens = query.split(/\s+/);
  const exactTag = tokens.some(t => t.startsWith('#'));
  const {terms, topics} = describe(query);
  const hits: Hit[] = [];
  for (const e of items) {
    if (!query) {
      if (e.kind !== 'Memory') hits.push({entry: e, score: 0, why: ''});
      continue;
    }
    const exact = tokens.every(t =>
      t.startsWith('#') ? e.tags.includes(t) : e.search.includes(t),
    );
    if (exact) {
      const title = fold(e.title);
      hits.push({
        entry: e,
        score:
          title === query
            ? 110
            : title.includes(query)
              ? 100
              : e.search.includes(query)
                ? 95
                : 90,
        why: '',
      });
      continue;
    }
    if (exactTag || query.length < 3 || query.includes('://')) continue;
    const matched = overlap(terms, e.terms);
    const similarity = scores?.get(e.key) ?? 0;
    const topic = overlap(topics, e.topics)[0];
    const ratio = matched.length / Math.max(terms.size, 1);
    if (ratio === 1 || (matched.length >= 2 && ratio >= 0.5)) {
      hits.push({entry: e, score: 60 + ratio * 10, why: 'Shared words'});
    } else if (Number.isFinite(similarity) && similarity >= 0.38) {
      hits.push({
        entry: e,
        score: 30 + similarity * 20,
        why: 'Similar meaning',
      });
    } else if (topic && terms.size === 1) {
      hits.push({entry: e, score: 20, why: topic});
    }
  }
  if (!query) return hits;
  // A broad topic is useful for an otherwise empty query, but never
  // pad precise search results with unrelated members of that topic.
  const specific = hits.filter(hit => hit.score > 20);
  return (specific.length ? specific : hits).sort(
    (a, b) => b.score - a.score || b.entry.updated - a.entry.updated,
  );
}

export function related(item: Entry, items: Entry[], scores?: Scores): Hit[] {
  const results: Hit[] = [];
  const seen = new Set([item.search]);
  for (const other of items) {
    if (item.key === other.key || seen.has(other.search)) continue;
    const tag = item.tags.find(t => other.tags.includes(t));
    const words = overlap(item.terms, other.terms).filter(meaningful);
    const topic = overlap(item.topics, other.topics)[0];
    const sameHost = item.domain && item.domain === other.domain;
    const similarity = scores?.get(other.key) ?? 0;
    const semantic = Number.isFinite(similarity) && similarity >= 0.43;
    const why =
      tag ||
      words[0] ||
      (semantic ? 'Similar meaning' : sameHost ? item.domain : topic);
    if (!why) continue;
    const score =
      (tag ? 10 : 0) +
      Math.min(words.length, 3) * 2 +
      (topic ? 1 : 0) +
      (sameHost ? 1 : 0) +
      (semantic ? similarity * 6 : 0);
    seen.add(other.search);
    results.push({entry: other, score, why});
  }
  return results.sort(
    (a, b) => b.score - a.score || b.entry.updated - a.entry.updated,
  );
}
