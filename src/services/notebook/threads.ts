import type {Snapshot} from '../interests/snapshot';
import {collections, noteEntry, storyEntry, type Entry} from './recall';

// A knot is one saved source. Threads are views over those sources. Rebuild
// from the current snapshot so editing a tag never leaves a stale copy.
export function knowledgeThreads(book: Pick<Snapshot, 'notes' | 'saved'>) {
  const knots = [
    ...book.notes.map(noteEntry),
    ...book.saved.map(storyEntry),
  ].sort((a, b) => b.updated - a.updated);
  const threads = new Map<string, Entry[]>();
  const add = (name: string, item: Entry) => {
    if (!threads.has(name)) threads.set(name, []);
    threads.get(name)!.push(item);
  };
  // Preserve two explicit tags on the same knot even if they have identical
  // membership. An automatic topic should not duplicate a named thread.
  for (const item of knots) for (const tag of item.tags) add(tag, item);
  const covered = new Set([...threads.values()].flat());
  const sameMembers = (items: Entry[]) =>
    [...threads.values()].some(
      group =>
        group.length === items.length && group.every((k, i) => k === items[i]),
    );
  for (const group of collections(knots.map(k => ({...k, tags: []})))) {
    if (group.label === 'Links') continue;
    const members = knots.filter(k => group.keys.has(k.key));
    if (sameMembers(members)) continue;
    const label = group.label.charAt(0).toUpperCase() + group.label.slice(1);
    for (const k of members) {
      add(label, k);
      covered.add(k);
    }
  }
  // A single note can already start a recognizable subject. Other unmatched
  // knots remain available from All without guessing a name for them.
  for (const item of knots) {
    if (covered.has(item)) continue;
    const label = [...item.topics][0];
    if (label) add(label, item);
  }
  const groups = [...threads]
    .map(([label, items]) => ({label, items}))
    .sort(
      (a, b) =>
        Number(b.label.startsWith('#')) - Number(a.label.startsWith('#')) ||
        b.items[0].updated - a.items[0].updated ||
        b.items.length - a.items.length,
    );
  return {knots, groups};
}
