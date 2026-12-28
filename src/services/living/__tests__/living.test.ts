import {discover} from '../../notebook/discovery';
import {knowledgeThreads} from '../../notebook/threads';
import {digest} from '../digest';
import {noteEntry, storyEntry} from '../../notebook/recall';
import {
  currentSource,
  followQuestion,
  livingSchema,
  reconcileLiving,
  record,
  reference,
  statusOf,
  undo,
  undoable,
} from '..';
import {canFollow, questionMatches, review, withPages} from '../questions';

const note = {id: 'n1', text: 'Ravens remember faces #birds', updated: 1};
const source = {name: 'Birds', url: 'https://birds.test/feed'};
const story = {
  source,
  title: 'Ravens recognize familiar faces',
  summary: 'Field evidence',
  url: 'https://birds.test/new?utm_source=test',
  date: 2,
  image: '',
};
const entry = noteEntry(note);
const initial = {notes: [note], saved: []};
const question = 'How do ravens remember faces?';
const book = {
  ...initial,
  sources: [source],
  stories: [story],
  living: followQuestion(initial, '#birds', question, entry),
};
const item = questionMatches(book, [entry]).get('#birds')!;

it('compares only available text, including evidence shared with a previously saved knot', () => {
  expect(canFollow('Why?')).toBe(false);
  expect(canFollow(question)).toBe(true);
  expect(item.story).toBe(story);
  expect(item.source).toBe(entry);
  expect(item.shared).toEqual(['ravens', 'faces']);
  expect(item.preview).toBe(
    'Ravens recognize familiar faces\nFeed · Birds\nhttps://birds.test/new\nField evidence\n#birds',
  );
  const changes = [
    {stories: [{...story, title: 'Ravens'}]},
    {stories: [{...story, url: 'https://birds.test/?token=abc'}]},
    {sources: []},
    {mutedFeeds: [source.url]},
    {skippedStories: ['https://birds.test/new']},
    {stories: []},
    {saved: [story]},
  ];
  for (const patch of changes)
    expect(questionMatches({...book, ...patch}, [entry]).size).toBe(0);
  expect(
    questionMatches(
      {...book, living: followQuestion(book, '#birds', '', entry)},
      [entry],
    ).size,
  ).toBe(0);
  expect(book.notes).toEqual([note]);
});
it('dismisses a revision, allows an edited article through and permits undo', () => {
  const next = {...book, ...review(book, item, 'dismiss')};
  const [recent] = next.living.history;
  expect(next.notes).toEqual(initial.notes);
  expect(questionMatches(next, [entry]).size).toBe(0);
  expect(discover(next)).toEqual([]);
  expect(
    questionMatches({...next, stories: [{...story, summary: 'Revised'}]}, [
      entry,
    ]).size,
  ).toBe(1);
  expect(
    questionMatches({...next, living: undo(next.living, recent)}, [entry]).size,
  ).toBe(1);
});
it('records reversible replacements, holds uncertain knots for review and drops stale references', () => {
  const next = {...book, ...review(book, item, 'replace')};
  const [change] = next.living.history;
  const target = noteEntry(next.notes[0]);
  expect(livingSchema.parse(JSON.parse(JSON.stringify(next.living)))).toEqual(
    next.living,
  );
  expect(statusOf(next.living, entry.key)).toBe('Earlier');
  expect(currentSource(next.living, entry.key)).toBe(false);
  expect(currentSource(next.living, target.key)).toBe(true);
  const undone = undo(next.living, change);
  expect(statusOf(undone, target.key)).toBe('Needs review');
  expect(currentSource(undone, target.key)).toBe(false);
  expect(currentSource(undone, entry.key)).toBe(true);
  const verified = record(
    {...next, living: undone},
    {from: reference(target), label: '#birds', action: 'verify', at: 4},
  );
  expect(currentSource(verified, target.key)).toBe(true);
  expect(undoable(verified, undone.history[0])).toBe(false);
  expect(statusOf(reconcileLiving(next.living, initial), entry.key)).toBe(
    'Needs review',
  );
  expect(
    statusOf(
      reconcileLiving(undone, {notes: [next.notes[0]], saved: []}),
      target.key,
    ),
  ).toBe('Needs review');
  expect(
    reconcileLiving(next.living, {
      ...next,
      notes: [{...note, updated: 3}, next.notes[0]],
    }),
  ).toBeUndefined();
  expect(reconcileLiving(next.living, {...next, notes: []})).toBeUndefined();
});
it('names a page for approved sources even if the inferred topic disappears', () => {
  const next = {...book, ...review(book, item, 'context')};
  const map = knowledgeThreads(next);
  const pinned = withPages({...map, groups: []}, next.living);
  expect(pinned.groups[0].items).toHaveLength(2);
  expect(pinned.groups[0].label).toBe('#birds');
  expect(withPages(map, next.living).groups[0].items).toHaveLength(2);
});
it('rejects invalid revision metadata and duplicate topic questions on restore', () => {
  expect(
    livingSchema.safeParse({
      ...book.living,
      questions: [...book.living.questions, ...book.living.questions],
    }).success,
  ).toBe(false);
  expect(
    livingSchema.safeParse({
      ...book.living,
      history: [
        {from: reference(entry), label: '#birds', at: 3, action: 'replace'},
      ],
    }).success,
  ).toBe(false);
});

it('shows recurring concepts once per source, with exact quotes and verified evidence first', () => {
  const extra = noteEntry({
    text: 'Ravens remember faces and voices #birds https://ignore.test/birds',
    updated: 5,
    id: 'b',
  });
  const oldest = noteEntry({
    text: 'Facial memory in birds #birds',
    updated: 2,
    id: 'c',
  });
  const unrelated = noteEntry({
    text: 'Pigeons and homing #birds',
    updated: 7,
    id: 'd',
  });
  const hidden = noteEntry({
    text: 'Pigeons and memory #birds',
    updated: 9,
    id: 'e',
  });
  const saved = storyEntry({
    ...story,
    title: 'Birds recognize faces',
    summary: 'Ravens remember voices.',
  });
  const living = {
    questions: [],
    history: [
      {
        label: '#birds',
        action: 'verify' as const,
        from: reference(oldest),
        at: 6,
      },
      {
        label: '#birds',
        action: 'flag' as const,
        from: reference(unrelated),
        at: 7,
      },
      {
        label: '#birds',
        action: 'replace' as const,
        from: reference(hidden),
        to: reference(saved),
        at: 9,
      },
    ],
  };
  const summary = digest(
    '#birds',
    [entry, extra, oldest, unrelated, hidden, saved],
    living,
  );
  expect(summary.concepts).toEqual([
    ['ravens', 3],
    ['faces', 3],
    ['voices', 2],
  ]);
  expect(summary.quotes.map(q => q.item.id)).toEqual(['c', 'b']);
  for (const {item: sourceItem, quote} of summary.quotes)
    expect(sourceItem.title).toContain(quote);
  const empty = digest('#birds', [unrelated, hidden], living);
  expect(empty).toEqual({concepts: [], quotes: []});
});
