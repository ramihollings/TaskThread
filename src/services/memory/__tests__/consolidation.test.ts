import {
  applyConsolidationOps,
  buildConsolidationPrompt,
  findDuplicateGroups,
  normalizeForComparison,
  parseConsolidationResponse,
  type ConsolidationOp,
} from '../consolidation';
import type {MemoryRecord} from '../types';

function record(overrides: Partial<MemoryRecord> = {}): MemoryRecord {
  return {
    id: `mem-${Math.random().toString(36).slice(2)}`,
    kind: 'fact',
    title: 'title',
    content: 'content',
    links: [],
    pinnedToIndex: false,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('normalizeForComparison / findDuplicateGroups', () => {
  it('normalizes case, punctuation and whitespace', () => {
    expect(normalizeForComparison('  Likes  Coffee! ')).toBe('likes coffee');
  });

  it('groups memories with the same normalized title', () => {
    const groups = findDuplicateGroups([
      record({id: 'a', title: 'Likes coffee', content: 'Drinks it black.'}),
      record({id: 'b', title: 'likes  COFFEE', content: 'Has it every morning.'}),
      record({id: 'c', title: 'Prefers tea', content: 'Drinks green tea.'}),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].map(m => m.id).sort()).toEqual(['a', 'b']);
  });

  it('groups memories with identical normalized content', () => {
    const groups = findDuplicateGroups([
      record({id: 'a', title: 'One', content: 'User likes espresso.'}),
      record({id: 'b', title: 'Two', content: 'user likes espresso!'}),
    ]);
    expect(groups).toHaveLength(1);
  });

  it('returns no groups when nothing duplicates', () => {
    expect(
      findDuplicateGroups([
        record({id: 'a', title: 'One', content: 'First note.'}),
        record({id: 'b', title: 'Two', content: 'Second note.'}),
      ]),
    ).toEqual([]);
  });
});

describe('buildConsolidationPrompt', () => {
  it('includes recent logs, existing notes and the JSON-only contract', () => {
    const prompt = buildConsolidationPrompt({
      recentLogs: [
        {role: 'user', text: 'I hate cilantro now.', createdAt: 1},
        {role: 'assistant', text: 'Noted.', createdAt: 2},
      ],
      memories: [record({id: 'm1', title: 'Loves cilantro', content: 'Puts cilantro on everything.'})],
    });
    expect(prompt).toContain('user: I hate cilantro now.');
    expect(prompt).toContain('[m1] (fact) Loves cilantro');
    expect(prompt).toContain('Correct a note when the chat contradicts it');
    expect(prompt).toContain('{"ops":');
  });

  it('names duplicate candidates in the prompt', () => {
    const prompt = buildConsolidationPrompt({
      recentLogs: [],
      memories: [
        record({id: 'a', title: 'Likes coffee'}),
        record({id: 'b', title: 'likes coffee'}),
      ],
    });
    expect(prompt).toContain('Possible duplicates');
    expect(prompt).toContain('[a] Likes coffee');
  });

  it('caps the log characters carried into the prompt', () => {
    const prompt = buildConsolidationPrompt({
      recentLogs: Array.from({length: 50}, (_, i) => ({
        role: 'user' as const,
        text: 'x'.repeat(1000),
        createdAt: i,
      })),
      memories: [],
    });
    expect(prompt.length).toBeLessThan(12_000 + 4_000);
  });
});

describe('parseConsolidationResponse', () => {
  it('parses a clean JSON response', () => {
    const {ops, error} = parseConsolidationResponse(
      '{"ops": [{"op": "correct", "id": "m1", "content": "Hates cilantro now."}]}',
    );
    expect(error).toBeUndefined();
    expect(ops).toEqual([
      {op: 'correct', id: 'm1', title: undefined, content: 'Hates cilantro now.'},
    ]);
  });

  it('extracts JSON from surrounding prose or fences', () => {
    const {ops} = parseConsolidationResponse(
      'Here is the update:\n```json\n{"ops": [{"op": "delete", "id": "m2"}]}\n```\nDone.',
    );
    expect(ops).toEqual([{op: 'delete', id: 'm2'}]);
  });

  it('drops malformed ops but keeps the valid ones', () => {
    const {ops, error} = parseConsolidationResponse(
      '{"ops": [{"op": "add", "kind": "fact", "title": "Ok", "content": "Fine"}, {"op": "correct"}, {"op": "teleport", "id": "x"}, {"op": "merge", "ids": ["only-one"], "title": "T", "content": "C"}]}',
    );
    expect(error).toBeUndefined();
    expect(ops).toHaveLength(1);
    expect(ops[0]).toEqual({
      op: 'add',
      kind: 'fact',
      title: 'Ok',
      content: 'Fine',
      links: undefined,
      pinnedToIndex: false,
    });
  });

  it('reports an error and no ops when there is no JSON', () => {
    const {ops, error} = parseConsolidationResponse('I could not decide.');
    expect(ops).toEqual([]);
    expect(error).toBeTruthy();
  });

  it('reports an error and no ops on invalid JSON', () => {
    const {ops, error} = parseConsolidationResponse('{"ops": [broken');
    expect(ops).toEqual([]);
    expect(error).toBeTruthy();
  });
});

describe('applyConsolidationOps', () => {
  const now = 5_000;
  let idCounter = 0;
  const genId = () => `new-${++idCounter}`;

  beforeEach(() => {
    idCounter = 0;
  });

  it('corrects a wrong note in place, keeping its id', () => {
    const before = [
      record({id: 'm1', title: 'Loves cilantro', content: 'Puts cilantro on everything.'}),
    ];
    const {memories, applied, skipped} = applyConsolidationOps(
      before,
      [{op: 'correct', id: 'm1', content: 'Hates cilantro now.'}],
      now,
      genId,
    );
    expect(applied).toBe(1);
    expect(skipped).toEqual([]);
    expect(memories).toHaveLength(1);
    expect(memories[0].id).toBe('m1');
    expect(memories[0].title).toBe('Loves cilantro');
    expect(memories[0].content).toBe('Hates cilantro now.');
    expect(memories[0].updatedAt).toBe(now);
  });

  it('merges duplicates into the oldest record and deletes the rest', () => {
    const before = [
      record({id: 'a', title: 'Coffee 1', content: 'Likes coffee.', createdAt: 100}),
      record({id: 'b', title: 'Coffee 2', content: 'Drinks coffee daily.', createdAt: 200}),
      record({id: 'c', title: 'Tea', content: 'Likes tea.', createdAt: 300}),
    ];
    const {memories, applied} = applyConsolidationOps(
      before,
      [{op: 'merge', ids: ['a', 'b'], title: 'Coffee', content: 'Likes coffee, drinks it daily.'}],
      now,
      genId,
    );
    expect(applied).toBe(1);
    expect(memories.map(m => m.id).sort()).toEqual(['a', 'c']);
    expect(memories.find(m => m.id === 'a')?.content).toBe(
      'Likes coffee, drinks it daily.',
    );
  });

  it('adds new notes and wiki pages, and pins/unpins for the index', () => {
    const {memories, applied} = applyConsolidationOps(
      [record({id: 'm1', title: 'Old', content: 'Old note.', pinnedToIndex: true})],
      [
        {op: 'add', kind: 'preference', title: 'Tea', content: 'Prefers green tea.'},
        {
          op: 'add',
          kind: 'page',
          title: 'Drinks',
          content: 'Coffee and tea habits.',
          links: ['Tea'],
          pinnedToIndex: true,
        },
        {op: 'unpin', id: 'm1'},
      ] as ConsolidationOp[],
      now,
      genId,
    );
    expect(applied).toBe(3);
    expect(memories).toHaveLength(3);
    const page = memories.find(m => m.kind === 'page');
    expect(page?.title).toBe('Drinks');
    expect(page?.links).toEqual(['Tea']);
    expect(page?.pinnedToIndex).toBe(true);
    expect(memories.find(m => m.id === 'm1')?.pinnedToIndex).toBe(false);
  });

  it('deletes a note and skips ops for unknown ids without failing', () => {
    const before = [record({id: 'm1'})];
    const {memories, applied, skipped} = applyConsolidationOps(
      before,
      [
        {op: 'delete', id: 'm1'},
        {op: 'correct', id: 'ghost', content: 'Nope.'},
        {op: 'merge', ids: ['ghost', 'also-ghost'], title: 'T', content: 'C'},
      ],
      now,
      genId,
    );
    expect(memories).toEqual([]);
    expect(applied).toBe(1);
    expect(skipped).toHaveLength(2);
    expect(skipped.map(s => s.reason)).toEqual([
      'unknown memory id ghost',
      'merge needs 2 known memories, found 0',
    ]);
  });

  it('does not mutate the input array', () => {
    const before = [record({id: 'm1', content: 'Original.'})];
    applyConsolidationOps(
      before,
      [{op: 'correct', id: 'm1', content: 'Changed.'}],
      now,
      genId,
    );
    expect(before[0].content).toBe('Original.');
  });
});
