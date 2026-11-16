import type {DocumentChunk, DocumentPage, DocumentSource} from './types';

/** Page boundaries are never crossed: every excerpt has one real source page. */
export function chunkPages(pages: DocumentPage[]): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  for (const page of pages) {
    const text = page.text
      // eslint-disable-next-line no-control-regex -- Remove embedded NUL bytes from extracted document text.
      .replace(/\u0000/g, '')
      .replace(/\r\n?/g, '\n')
      .trim();
    let offset = 0;
    while (offset < text.length) {
      let end = Math.min(offset + 1400, text.length);
      if (end < text.length) {
        const breakAt = Math.max(
          text.lastIndexOf('\n', end),
          text.lastIndexOf(' ', end),
        );
        if (breakAt > offset + 700) {
          end = breakAt;
        }
      }
      const excerpt = text.slice(offset, end).trim();
      if (excerpt) {
        chunks.push({
          page: page.page,
          chunkId: `p${page.page}-c${chunks.length + 1}`,
          text: excerpt,
        });
      }
      if (end === text.length) {
        break;
      }
      offset = Math.max(offset + 1, end - 160);
    }
  }
  return chunks;
}

const stopWords = new Set(
  'a an and are as at be by can do for from how i in is it me my of on or please tell that the their this to was what when where which who why with you your'.split(
    ' ',
  ),
);
export function queryTerms(query: string): string[] {
  return [
    ...new Set(
      (query.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
        t => t.length > 1 && !stopWords.has(t),
      ),
    ),
  ].slice(0, 32);
}

/** Deterministic local full-text ranking; no network, embeddings or guessed facts. */
export function rankSources(
  query: string,
  sources: DocumentSource[],
  limit = 8,
): DocumentSource[] {
  const terms = queryTerms(query);
  if (!terms.length) {
    return [];
  }
  const ranked = sources
    .map((source, order) => {
      const body = source.text.toLocaleLowerCase();
      const title = source.title.toLocaleLowerCase();
      let matched = 0;
      let score = 0;
      for (const term of terms) {
        const count = body.split(term).length - 1;
        if (count) {
          matched += 1;
          score += 3 + Math.log1p(count);
        }
        if (title.includes(term)) {
          score += 1;
        }
      }
      // A title alone is not evidence of an answer.
      return {
        source,
        score: matched ? score + (matched / terms.length) * 8 : 0,
        order,
      };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order);
  const selected: DocumentSource[] = [];
  for (const item of ranked) {
    if (
      !selected.some(
        other =>
          other.documentId === item.source.documentId &&
          other.page === item.source.page &&
          other.text.includes(item.source.text),
      )
    ) {
      selected.push(item.source);
      if (selected.length >= Math.max(1, Math.min(20, limit))) {
        break;
      }
    }
  }
  return selected;
}

export function formatDocumentContext(
  sources: DocumentSource[],
  maxChars = 8000,
): {text: string; sources: DocumentSource[]} {
  const budget = Math.max(0, Math.min(16000, Math.floor(maxChars)));
  let text = '';
  const included: DocumentSource[] = [];
  for (const source of sources) {
    const safeTitle = source.title.replace(/[\r\n[\]]/g, ' ');
    const heading = `[Document ${source.documentId}, page ${source.page}, ${source.chunkId}: ${safeTitle}]\n`;
    const remaining = budget - text.length - heading.length - 2;
    if (remaining < 80) {
      break;
    }
    const excerpt = source.text.slice(0, remaining);
    text += `${heading}${excerpt}\n\n`;
    included.push({...source, text: excerpt});
  }
  return {text: text.trimEnd(), sources: included};
}
