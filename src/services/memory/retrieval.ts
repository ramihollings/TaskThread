import type {MemoryRecord} from './types';

export interface MemoryContextSource {
  id: string;
  title: string;
  text: string;
  reason: 'pinned' | 'matched';
}

const STOP_WORDS = new Set(
  'a an and are as at be by can do for from how i in is it me my of on or please that the this to was we what when where which who why with you your'.split(
    ' ',
  ),
);

export function contextTerms(text: string): string[] {
  return Array.from(
    new Set(
      (text.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
        word => word.length > 1 && !STOP_WORDS.has(word),
      ),
    ),
  ).slice(0, 64);
}

/** A bounded, inspectable lexical retrieval pass. No remote embedding call. */
export function retrieveMemoryContext(
  memories: MemoryRecord[],
  query: string,
  options: {eligibleIds?: string[]; maxChars?: number; limit?: number} = {},
): {text: string; sources: MemoryContextSource[]} {
  const eligible = options.eligibleIds ? new Set(options.eligibleIds) : null;
  const terms = contextTerms(query);
  const ranked = memories
    .filter(memory => !eligible || eligible.has(memory.id))
    .map(memory => {
      const title = new Set(contextTerms(memory.title));
      const body = new Set(contextTerms(memory.content));
      const score = terms.reduce(
        (sum, term) =>
          sum + (title.has(term) ? 4 : 0) + (body.has(term) ? 1 : 0),
        0,
      );
      return {memory, score};
    })
    .filter(({memory, score}) => memory.pinnedToIndex || score > 0)
    .sort(
      (a, b) =>
        Number(b.memory.pinnedToIndex) - Number(a.memory.pinnedToIndex) ||
        b.score - a.score ||
        b.memory.updatedAt - a.memory.updatedAt ||
        a.memory.id.localeCompare(b.memory.id),
    );
  const sources: MemoryContextSource[] = [];
  const parts: string[] = [];
  let remaining = Math.min(12000, Math.max(0, options.maxChars ?? 6000));
  for (const {memory} of ranked.slice(0, Math.min(16, options.limit ?? 8))) {
    const prefix = `[Memory ${sources.length + 1}] ${memory.title.slice(0, 180)}\n`;
    const budget = Math.min(1200, remaining - prefix.length - 2);
    if (budget < 32) {
      break;
    }
    let text = memory.content.trim().slice(0, budget);
    if (/[\uD800-\uDBFF]$/.test(text)) {
      text = text.slice(0, -1);
    }
    const entry = prefix + text;
    sources.push({
      id: memory.id,
      title: memory.title,
      text,
      reason: memory.pinnedToIndex ? 'pinned' : 'matched',
    });
    parts.push(entry);
    remaining -= entry.length + 2;
  }
  return {text: parts.join('\n\n'), sources};
}
