import {
  agentCollectionsSchema,
  pruneCollections,
  rememberSelection,
  reviewCollection,
} from '../collections';
import {entry, noteEntry} from '../recall';
import {findSources, type Source} from '../privateRecall';
import type {DocumentRecord} from '../../documents/types';

const note = {
  id: 'n1',
  text: 'A private introduction. Ravens can recognize people.',
  updated: 400,
};
const story = {
  title: 'Avian memory',
  summary: 'Birds remember faces.',
  source: {name: 'Quiet', url: 'https://private.example/feed'},
  date: 500,
  url: 'https://private.example/article',
  image: '',
};
const book = {notes: [note], saved: [story]};
const selected: Source = {
  item: noteEntry(note),
  excerpt: 'Ravens can recognize people.',
  reason: 'secret',
};
const headline: Source = {
  item: entry(
    'Story',
    story.url,
    story,
    story.title,
    story.date,
    story.summary,
  ),
  excerpt: story.title,
  reason: '',
};
const ref = rememberSelection(
  'Birds',
  new Map([
    [selected, false],
    [headline, true],
  ]),
);
const empty = {items: [], documents: []};
it('persists reference metadata only, never source text, questions, links or full objects', async () => {
  expect(JSON.stringify(ref)).not.toMatch(
    /private|Ravens|memory|secret|https/i,
  );
  const current = await reviewCollection(ref, book, empty, jest.fn());
  expect([...current.keys()].map(s => s.excerpt)).toEqual([
    selected.excerpt,
    story.title,
  ]);
  expect([...current.values()]).toEqual([
    {status: 'Unchanged', needsReview: false},
    {status: 'Unchanged', needsReview: true},
  ]);
});
it('detects edits even with identical timestamps and prunes deleted sources', async () => {
  const next = {
    notes: [{...note, text: 'Crows learn social cues.'}],
    saved: [],
  };
  const reviewed = await reviewCollection(ref, next, empty, jest.fn());
  expect([...reviewed.values()]).toEqual([
    {status: 'Updated', needsReview: true},
  ]);
  expect([...reviewed.keys()][0].excerpt).toEqual('Crows learn social cues.');
  expect(pruneCollections([ref], next)?.[0].entries).toHaveLength(1);
  expect(pruneCollections([ref], {notes: [], saved: []})).toEqual([]);
  expect(pruneCollections(undefined, next)).toBeUndefined();
});
it('reopens a selected document chunk only when personal search still allows that page', async () => {
  const doc = {
    id: 'd',
    title: 'Letter',
    createdAt: 20,
    status: 'ready',
  } as DocumentRecord;
  const scope = {documents: [doc], items: []};
  const chunk = {chunkId: 'p3-c2', page: 3, text: 'Raven rearing behavior.'};
  const [s] = findSources(scope, 'raven', [
    {...chunk, documentId: 'd', title: 'Letter'},
  ]);
  const collection = rememberSelection('Sources', new Map([[s, false]]));
  const read = jest.fn(async () => ({pages: [], chunks: [chunk]}));
  expect((await reviewCollection(collection, book, empty, read)).size).toBe(0);
  expect(read).not.toHaveBeenCalled();
  const result = await reviewCollection(collection, book, scope, read);
  expect([...result.keys()][0]).toMatchObject({excerpt: chunk.text, page: 3});
  expect(read).toHaveBeenCalledWith('d');
  expect(
    (
      await reviewCollection(collection, book, scope, async () => ({
        pages: [],
        chunks: [{...chunk, page: 1}],
      }))
    ).size,
  ).toBe(0);
});
it('dropping a task from personal search makes the reference unavailable', async () => {
  const task = entry('Task', 't', {}, 'Research migration', 23);
  const collection = rememberSelection(
    'Work',
    new Map([[{item: task, excerpt: task.title, reason: ''}, false]]),
  );
  expect(
    (await reviewCollection(collection, book, empty, jest.fn())).size,
  ).toEqual(0);
});
it('rejects duplicate labels, extra private fields, unsupported or invented excerpts', () => {
  expect(
    agentCollectionsSchema.safeParse([ref, {...ref, name: 'birds'}]).success,
  ).toBe(false);
  expect(
    agentCollectionsSchema.safeParse([{...ref, question: 'private'}]).success,
  ).toBe(false);
  expect(() => rememberSelection(' ', new Map([[selected, false]]))).toThrow();
  expect(() =>
    rememberSelection(
      'Archive',
      new Map([[{...selected, excerpt: 'fabricated'}, false]]),
    ),
  ).toThrow();
  expect(() =>
    rememberSelection(
      'Archive',
      new Map([
        [{...selected, item: {...selected.item, kind: 'Project'}}, false],
      ]),
    ),
  ).toThrow();
});
it('never revives uncertain or superseded material when opening a collection', async () => {
  const from = {key: 'Note:n1', updated: 400};
  const to = {key: 'Story:' + story.url, updated: 500};
  const living = {
    questions: [],
    history: [
      {action: 'flag' as const, from: to, label: 'Birds', at: 500},
      {action: 'replace' as const, from, to, label: 'Birds', at: 499},
    ],
  };
  const reviewed = await reviewCollection(
    ref,
    {...book, living},
    empty,
    jest.fn(),
  );
  expect(reviewed.size).toBe(0);
});
