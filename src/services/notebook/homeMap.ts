import {withPages} from '../living/questions';
import type {LivingData} from '../living';
import type {Snapshot} from '../interests/snapshot';
import {knowledgeThreads} from './threads';

type Book = Pick<Snapshot, 'notes' | 'saved'> & {
  living?: LivingData;
  homePins?: string[];
};
export const homeLimit = 4;

function arrange(book: Book) {
  const {groups, knots} = withPages(knowledgeThreads(book), book.living);
  const byName = new Map(groups.map(group => [group.label, group]));
  const pins = Array.isArray(book.homePins)
    ? [...new Set(book.homePins)]
        .filter(name => byName.has(name))
        .slice(0, homeLimit)
    : [];
  // Keep the original group objects. The detail sheet uses identity to hide
  // a knot's link back to the thread the reader is already looking at.
  return {
    knots,
    groups: pins.length
      ? [
          ...pins.map(name => byName.get(name)!),
          ...groups.filter(g => !pins.includes(g.label)),
        ]
      : groups,
    pins,
  };
}

// Library writes replace the snapshot. Reuse the same map for pin cleanup
// and rendering instead of regrouping the library twice per edit.
const maps = new WeakMap<Book, ReturnType<typeof arrange>>();
export function homeMap(book: Book) {
  const cached = maps.get(book);
  if (cached) return cached;
  const result = arrange(book);
  maps.set(book, result);
  return result;
}
