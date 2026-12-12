import {contextTerms} from '../../services/memory/retrieval';
import type {MemoryRecord} from '../../services/memory/types';

const titleKey = (title: string) => title.trim().toLowerCase();
const wikiLink = /\[\[[^\n[\]]{1,180}\]\]/gu;
type Connection = {note: MemoryRecord; reason: string; icon: string};

function topics(note: MemoryRecord) {
  return contextTerms(
    note.title + ' ' + note.content.slice(0, 2400).replace(wikiLink, ' '),
  ).filter(word => word.length >= 3);
}

function uniqueTitles(notes: readonly MemoryRecord[]) {
  const titles = new Map<string, string | null>();
  for (const note of notes) {
    const key = titleKey(note.title);
    // A duplicate title cannot unambiguously identify the target.
    titles.set(key, titles.has(key) ? null : note.id);
  }

  return titles;
}

/** Suggest exact, unambiguous wiki targets while editing the end of a note. */
export function linkSuggestions(
  query: string,
  notes: readonly MemoryRecord[],
  scopeOf: (note: MemoryRecord) => string | null,
  scope: string,
  editingId: string | null,
  draftTitle: string,
) {
  const local = notes.filter(
    note => note.id !== editingId && scopeOf(note) === scope,
  );
  const unique = uniqueTitles(local);
  const term = titleKey(query);
  return local
    .filter(note => {
      const key = titleKey(note.title);
      return (
        key !== titleKey(draftTitle) &&
        key.includes(term) &&
        unique.get(key) === note.id &&
        note.title.length <= 180 &&
        !/[\n[\]]/u.test(note.title)
      );
    })
    .slice(0, 4);
}

/** One hop, computed only when opened. A link never grants access to another scope. */
export function connectionsFor(
  focus: MemoryRecord,
  all: readonly MemoryRecord[],
  scopeOf: (note: MemoryRecord) => string | null,
) {
  const scope = scopeOf(focus);
  if (!scope) return [];
  const notes = all.filter(note => scopeOf(note) === scope);
  const ids = new Set(all.map(note => note.id));
  const titles = uniqueTitles(notes);

  function targets(note: MemoryRecord) {
    const links = new Set(
      note.links.map(link =>
        ids.has(link) ? link : titles.get(titleKey(link)),
      ),
    );
    for (const tag of note.content.match(wikiLink) ?? []) {
      links.add(titles.get(titleKey(tag.slice(2, -2))));
    }
    return links;
  }

  const outgoing = targets(focus);
  const words = new Set(topics(focus));
  const heading = new Set(contextTerms(focus.title));
  const direct: Connection[] = [];
  const suggestions: (Connection & {score: number})[] = [];
  for (const note of notes) {
    if (note.id === focus.id) continue;
    const from = outgoing.has(note.id);
    const to = targets(note).has(focus.id);
    if (from || to) {
      direct.push({
        note,
        reason:
          from && to
            ? 'Linked both ways'
            : from
              ? 'Linked from this memory'
              : 'Links to this memory',
        icon:
          from && to
            ? 'swap-horizontal'
            : from
              ? 'arrow-top-right'
              : 'arrow-bottom-left',
      });
      continue;
    }

    const sameChat =
      !!focus.sourceSessionId && focus.sourceSessionId === note.sourceSessionId;
    const shared = topics(note).filter(word => words.has(word));
    const otherHeading = contextTerms(note.title);
    const titleMatch = shared.some(
      word => heading.has(word) || otherHeading.includes(word),
    );
    if (!sameChat && !titleMatch && shared.length < 2) continue;
    suggestions.push({
      note,
      reason: sameChat
        ? 'From the same chat'
        : 'Shared topic · ' + shared.slice(0, 2).join(', '),
      icon: 'tag-outline',
      score: Number(sameChat) * 3 + Number(titleMatch) + shared.length,
    });
  }
  suggestions.sort(
    (a, b) => b.score - a.score || b.note.updatedAt - a.note.updatedAt,
  );
  return [...direct, ...suggestions.slice(0, 3)];
}
