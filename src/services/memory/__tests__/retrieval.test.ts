import {retrieveMemoryContext} from '../retrieval';
import type {MemoryRecord} from '../types';

const memory = (
  id: string,
  content: string,
  extra: Partial<MemoryRecord> = {},
): MemoryRecord => ({
  id,
  title: id,
  content,
  kind: 'fact',
  links: [],
  pinnedToIndex: false,
  createdAt: 1,
  updatedAt: 1,
  ...extra,
});

describe('query-relevant memory', () => {
  it('uses matching and pinned memories, without unrelated recent notes', () => {
    const result = retrieveMemoryContext(
      [
        memory('coffee', 'Enjoys espresso', {updatedAt: 100}),
        memory('Travel', 'Prefers trains'),
        memory('Name', 'Rami', {pinnedToIndex: true}),
      ],
      'Can you help me with travel by train?',
    );
    expect(result.sources.map(s => s.id)).toEqual(['Name', 'Travel']);
    expect(result.sources[0].reason).toBe('pinned');
    expect(result.text).not.toContain('espresso');
  });
  it('project eligibility excludes even pinned notes in another project', () => {
    const result = retrieveMemoryContext(
      [
        memory('private', 'Travel budget', {pinnedToIndex: true}),
        memory('allowed', 'Travel schedule'),
      ],
      'travel',
      {eligibleIds: ['allowed']},
    );
    expect(result.sources.map(s => s.id)).toEqual(['allowed']);
  });
  it('handles Unicode and empty queries without recency stuffing', () => {
    expect(
      retrieveMemoryContext([memory('voyage', 'réunion demain')], 'réunion')
        .sources,
    ).toHaveLength(1);
    expect(
      retrieveMemoryContext([memory('unrelated', 'secret')], 'hello').sources,
    ).toEqual([]);
  });
  it('bounds prompt and records the exact excerpt actually supplied', () => {
    const result = retrieveMemoryContext(
      [memory('large', 'travel '.repeat(5000))],
      'travel',
      {maxChars: 300},
    );
    expect(result.text.length).toBeLessThanOrEqual(300);
    expect(result.text).toContain(result.sources[0].text);
    expect(result.sources[0].text.length).toBeLessThan(300);
  });
});
