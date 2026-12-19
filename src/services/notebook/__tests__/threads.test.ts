import {knowledgeThreads} from '../threads';
const note = (text: string, updated = 1) => ({
  id: String(updated),
  text,
  updated,
});
const book = {
  notes: [
    note('Street trees cool the city #climate #cities', 4),
    note('Bird migration #cities', 3),
  ],
  saved: [],
};
it('keeps one original in every named thread, even with identical membership', () => {
  const {knots, groups} = knowledgeThreads({notes: [book.notes[0]], saved: []});
  expect(groups.map(g => g.label)).toEqual(['#climate', '#cities']);
  expect(groups[0].items[0]).toBe(knots[0]);
  expect(groups[1].items[0]).toBe(knots[0]);
  expect(
    knowledgeThreads(book).groups.find(g => g.label === '#cities')?.items,
  ).toHaveLength(2);
});
it('finds a recurring topic across saved reading and notes without seeing the feed', () => {
  const story = {
    title: 'Inside the kelp forest',
    summary: 'Hidden habitats',
    source: {name: 'Ocean', url: 'https://ocean.test/feed'},
    date: 4,
    image: '',
    url: 'https://ocean.test/post',
  };
  const all = {
    notes: [note('Restoring kelp along the coast')],
    saved: [story],
    stories: [{...story, title: 'Secret'}],
  };
  const {groups, knots} = knowledgeThreads(all);
  expect(groups.find(g => g.label === 'Kelp')?.items.map(k => k.kind)).toEqual([
    'Story',
    'Note',
  ]);
  expect(knots).toHaveLength(2);
  expect(knowledgeThreads({...all, saved: []}).groups).toEqual([]);
});
it('rebuilds from current tags, deduplicates repetitions, and keeps unclassified saves', () => {
  const {groups, knots} = knowledgeThreads({
    notes: [note('#Birds #birds #BIRDS'), note('A line worth keeping', 2)],
    saved: [],
  });
  expect(groups.map(g => g.label)).toEqual(['#birds']);
  expect(groups[0].items).toHaveLength(1);
  expect(knots).toHaveLength(2);
  expect(knowledgeThreads({notes: [], saved: []})).toEqual({
    groups: [],
    knots: [],
  });
});
