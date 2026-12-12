import {retrieveMemoryContext, type MemoryTokenCache} from '../retrieval';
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

  it('reuses cached token sets for unchanged memories on subsequent queries', () => {
    const tokenCache: MemoryTokenCache = new Map();
    const records = [
      memory('travel', 'Prefers regional trains', {
        title: 'Travel',
        updatedAt: 10,
      }),
      memory('coffee', 'Enjoys dark roast espresso', {
        title: 'Coffee',
        updatedAt: 20,
      }),
    ];

    const first = retrieveMemoryContext(records, 'trains', {tokenCache});
    expect(first.sources.map(s => s.id)).toEqual(['travel']);
    const travelEntry = tokenCache.get('travel');
    const coffeeEntry = tokenCache.get('coffee');
    expect(travelEntry).toBeDefined();
    expect(coffeeEntry).toBeDefined();

    const second = retrieveMemoryContext(records, 'espresso', {tokenCache});
    expect(second.sources.map(s => s.id)).toEqual(['coffee']);
    expect(tokenCache.get('travel')).toBe(travelEntry);
    expect(tokenCache.get('coffee')).toBe(coffeeEntry);
  });

  it('recomputes cached tokens when title or content changes at the same updatedAt timestamp', () => {
    const tokenCache: MemoryTokenCache = new Map();
    const initial = memory('note-1', 'Prefers trains', {
      title: 'Travel',
      updatedAt: 100,
    });
    expect(
      retrieveMemoryContext([initial], 'trains', {tokenCache}).sources.map(
        s => s.id,
      ),
    ).toEqual(['note-1']);
    const initialEntry = tokenCache.get('note-1');

    // Same updatedAt, changed content
    const contentEdited = memory('note-1', 'Prefers bicycles', {
      title: 'Travel',
      updatedAt: 100,
    });
    expect(
      retrieveMemoryContext([contentEdited], 'trains', {tokenCache}).sources,
    ).toEqual([]);
    expect(
      retrieveMemoryContext([contentEdited], 'bicycles', {
        tokenCache,
      }).sources.map(s => s.id),
    ).toEqual(['note-1']);
    expect(tokenCache.get('note-1')).not.toBe(initialEntry);
    const afterContentEdit = tokenCache.get('note-1');

    // Same updatedAt, changed title
    const titleEdited = memory('note-1', 'Prefers bicycles', {
      title: 'Cycling',
      updatedAt: 100,
    });
    expect(
      retrieveMemoryContext([titleEdited], 'cycling', {
        tokenCache,
      }).sources.map(s => s.id),
    ).toEqual(['note-1']);
    expect(tokenCache.get('note-1')).not.toBe(afterContentEdit);
  });

  it('handles empty and stop-word-only queries without populating token cache', () => {
    const tokenCache: MemoryTokenCache = new Map();
    const records = [
      memory('p-old', 'Older pinned', {pinnedToIndex: true, updatedAt: 10}),
      memory('p-new', 'Newer pinned', {pinnedToIndex: true, updatedAt: 50}),
      memory('p-tie-b', 'Tie B', {pinnedToIndex: true, updatedAt: 50}),
      memory('p-tie-a', 'Tie A', {pinnedToIndex: true, updatedAt: 50}),
      memory('unpinned', 'Not pinned', {pinnedToIndex: false, updatedAt: 999}),
    ];

    const empty = retrieveMemoryContext(records, '', {tokenCache});
    expect(empty.sources.map(s => s.id)).toEqual([
      'p-new',
      'p-tie-a',
      'p-tie-b',
      'p-old',
    ]);
    expect(tokenCache.size).toBe(0);

    const stopWordsOnly = retrieveMemoryContext(
      records,
      'the and is to for with',
      {
        tokenCache,
        eligibleIds: ['p-old', 'p-tie-b', 'unpinned'],
      },
    );
    expect(stopWordsOnly.sources.map(s => s.id)).toEqual(['p-tie-b', 'p-old']);
    expect(tokenCache.size).toBe(0);
  });

  it('matches exact ranking, pinned scoring, and tiebreakers between cold and warm caches', () => {
    const records = [
      memory('pin-low', 'General profile', {
        title: 'Profile',
        pinnedToIndex: true,
        updatedAt: 500,
      }),
      memory('pin-high', 'Trains and rail passes', {
        title: 'Travel',
        pinnedToIndex: true,
        updatedAt: 100,
      }),
      memory('m-title', 'Short note', {
        title: 'Travel',
        updatedAt: 10,
      }),
      memory('m-body-b', 'Travel details', {
        title: 'Misc',
        updatedAt: 200,
      }),
      memory('m-body-a', 'Travel details', {
        title: 'Misc',
        updatedAt: 200,
      }),
      memory('m-body-old', 'Travel details', {
        title: 'Misc',
        updatedAt: 50,
      }),
    ];

    const cold = retrieveMemoryContext(records, 'travel', {
      tokenCache: new Map(),
    });
    const sharedCache: MemoryTokenCache = new Map();
    retrieveMemoryContext(records, 'warmup', {tokenCache: sharedCache});
    const warm = retrieveMemoryContext(records, 'travel', {
      tokenCache: sharedCache,
    });
    const weakMapFallback = retrieveMemoryContext(records, 'travel');

    expect(cold.sources.map(s => s.id)).toEqual([
      'pin-high',
      'pin-low',
      'm-title',
      'm-body-a',
      'm-body-b',
      'm-body-old',
    ]);
    expect(warm).toEqual(cold);
    expect(weakMapFallback).toEqual(cold);
  });
});

it('combines scoped lexical and semantic matches with a confidence floor and a cap', () => {
  const notes = [
    memory('p', 'pinned', {pinnedToIndex: true}),
    memory('rent', 'exact'),
    ...['housing', 'bill', 'fees', 'food', 'other'].map(id => memory(id, id)),
  ];
  const result = retrieveMemoryContext(notes, 'rent', {
    eligibleIds: ['p', 'rent', 'housing', 'bill', 'fees', 'food'],
    similarities: new Map([
      ['housing', 0.81],
      ['other', 0.99],
      ['bill', 0.7],
      ['fees', 0.45],
      ['food', 0.12],
    ]),
  });
  expect(result.sources.map(s => [s.id, s.reason])).toEqual([
    ['p', 'pinned'],
    ['rent', 'matched'],
    ['housing', 'related'],
    ['bill', 'related'],
  ]);
});
