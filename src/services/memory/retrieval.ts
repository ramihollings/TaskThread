import type {MemoryRecord} from './types';

export interface MemoryContextSource {
  id: string;
  title: string;
  text: string;
  reason: 'pinned' | 'matched' | 'related';
}

export interface CachedMemoryTokens {
  updatedAt: number;
  title: string;
  content: string;
  titleTerms: Set<string>;
  bodyTerms: Set<string>;
}

export type MemoryTokenCache = Map<string, CachedMemoryTokens>;

const recordTokenCache = new WeakMap<MemoryRecord, CachedMemoryTokens>();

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

function getMemoryTokens(
  memory: MemoryRecord,
  tokenCache?: MemoryTokenCache,
): CachedMemoryTokens {
  const cached = tokenCache
    ? tokenCache.get(memory.id)
    : recordTokenCache.get(memory);
  if (
    cached &&
    cached.updatedAt === memory.updatedAt &&
    cached.title === memory.title &&
    cached.content === memory.content
  ) {
    return cached;
  }
  const entry: CachedMemoryTokens = {
    updatedAt: memory.updatedAt,
    title: memory.title,
    content: memory.content,
    titleTerms: new Set(contextTerms(memory.title)),
    bodyTerms: new Set(contextTerms(memory.content)),
  };
  if (tokenCache) {
    tokenCache.set(memory.id, entry);
  } else {
    recordTokenCache.set(memory, entry);
  }
  return entry;
}

/** Keep lexical recall across the whole scope. Limit semantic-only matches. */
export function retrieveMemoryContext(
  memories: MemoryRecord[],
  query: string,
  options: {
    eligibleIds?: string[];
    similarities?: ReadonlyMap<string, number>;
    maxChars?: number;
    limit?: number;
    tokenCache?: MemoryTokenCache;
  } = {},
): {text: string; sources: MemoryContextSource[]} {
  const eligible = options.eligibleIds ? new Set(options.eligibleIds) : null;
  const terms = contextTerms(query);
  const ranked =
    terms.length === 0
      ? memories
          .filter(
            memory =>
              memory.pinnedToIndex && (!eligible || eligible.has(memory.id)),
          )
          .map(memory => ({memory, score: 0, related: false}))
      : memories
          .filter(memory => !eligible || eligible.has(memory.id))
          .map(memory => {
            const {titleTerms, bodyTerms} = getMemoryTokens(
              memory,
              options.tokenCache,
            );
            const score = terms.reduce(
              (sum, term) =>
                sum +
                (titleTerms.has(term) ? 4 : 0) +
                (bodyTerms.has(term) ? 1 : 0),
              0,
            );
            const similarity = options.similarities?.get(memory.id) ?? 0;
            const bonus =
              Number.isFinite(similarity) && similarity >= 0.35
                ? Math.min(1, similarity) * 2
                : 0;
            return {
              memory,
              score: score + bonus,
              related: !memory.pinnedToIndex && score === 0 && bonus > 0,
            };
          })
          .filter(({memory, score}) => memory.pinnedToIndex || score > 0);
  ranked.sort(
    (a, b) =>
      Number(b.memory.pinnedToIndex) - Number(a.memory.pinnedToIndex) ||
      b.score - a.score ||
      b.memory.updatedAt - a.memory.updatedAt ||
      a.memory.id.localeCompare(b.memory.id),
  );
  const sources: MemoryContextSource[] = [];
  const parts: string[] = [];
  let remaining = Math.min(12000, Math.max(0, options.maxChars ?? 6000));
  let relatedCount = 0;
  for (const {memory, related} of ranked) {
    if (sources.length >= Math.min(16, options.limit ?? 8)) break;
    if (related && ++relatedCount > 2) continue;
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
      reason: memory.pinnedToIndex ? 'pinned' : related ? 'related' : 'matched',
    });
    parts.push(entry);
    remaining -= entry.length + 2;
  }
  return {text: parts.join('\n\n'), sources};
}
