import {entry, type Entry} from '../notebook/recall';
import type {Story} from '../interests/feed';
import {currentSource, statusOf, type LivingData} from '.';

const ignore = new Set(
  'such which says these those this that with about into from many might what where when some have news latest every would most must while were there their will does through between only because'.split(
    ' ',
  ),
);
const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
function content(item: Entry) {
  // Exclude provider, publisher, URL and tag metadata. Each part is an
  // unmodified substring so the reader can locate the words in the source.
  const body = item.kind === 'Story' ? (item.owner as Story).summary : '';
  return [item.title, body]
    .flatMap(s => (s || '').split('\n'))
    .filter(
      s =>
        !/^(File · |Feed · |MCP · |GitHub stars$|Recent Drive files$|Notion pages$)/.test(
          s,
        ),
    )
    .flatMap(s => s.split(/https?:\/\/\S+|(?:^|\s)#[\p{L}\p{N}_-]+/giu))
    .map(s => s.trim())
    .filter(Boolean);
}

// Extractive by design. Never combine two sources into an invented sentence.
export function digest(label: string, items: Entry[], living?: LivingData) {
  const excluded = new Set(normalize(label).match(/[\p{L}\p{N}]+/gu));
  const counts = new Map<string, number>();
  const sources = items.flatMap(item => {
    if (
      !currentSource(living, item.key) ||
      !['Note', 'Story'].includes(item.kind)
    )
      return [];
    const parts = content(item);
    if (!parts.length) return [];
    const terms = entry('Note', '', {}, parts.join(' '), 0).terms;
    for (const term of terms) {
      if (
        term.length < 4 ||
        term.length > 32 ||
        !/[\p{L}]/u.test(term) ||
        ignore.has(term) ||
        excluded.has(term)
      )
        continue;
      counts.set(term, (counts.get(term) ?? 0) + 1);
    }
    return [{item, parts, terms}];
  });
  const concepts = [...counts]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const ranked = sources
    .map(({item, parts, terms}) => {
      const score =
        Number(statusOf(living, item.key) === 'Verified') * 4 +
        concepts.filter(([term]) => terms.has(term)).length;
      const passage =
        parts.find(p =>
          concepts.some(([word]) => normalize(p).includes(word)),
        ) ?? parts[0];
      // Prefer ending at a word boundary without altering the excerpt.
      const cut = passage.length > 175 ? passage.lastIndexOf(' ', 175) : -1;
      const quote = passage.slice(0, cut > 80 ? cut : 175);
      return {item, score, quote};
    })
    .sort((a, b) => b.score - a.score || b.item.updated - a.item.updated);
  const quotes = ranked
    .filter(q => q.quote !== ranked[0].quote || q === ranked[0])
    .slice(0, 2);
  return {concepts, quotes};
}
