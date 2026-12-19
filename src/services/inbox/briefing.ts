import type {Item, Marks} from './items';

export function folders(marks: Marks) {
  return [
    ...new Set(Object.values(marks).flatMap(f => (f.folder ? [f.folder] : []))),
  ].sort((a, b) => a.localeCompare(b));
}

// Start with the newest items in each priority band. Give each publisher
// one place before filling remaining slots. Mail stays out of recommendations.
export function briefing(
  items: Item[],
  marks: Marks,
  related: ReadonlyMap<string, string | undefined>,
) {
  const candidates = items.filter(item => {
    const f = marks[item.id];
    return !item.id.startsWith('mail:') && !f?.archive && !f?.read;
  });
  const priority = (i: Item) =>
    Number(related.has(i.id)) * 2 +
    Number(!!(marks[i.id]?.star || marks[i.id]?.later));
  candidates.sort((a, b) => priority(b) - priority(a) || b.date - a.date);
  const seen = new Set<string>();
  const picks: Item[] = [];
  for (const item of candidates) {
    const source = (item.feed || item.source).toLowerCase();
    if (seen.has(source)) continue;
    seen.add(source);
    picks.push(item);
    if (picks.length === 3) return picks;
  }
  return picks.concat(candidates.filter(i => !picks.includes(i))).slice(0, 3);
}
