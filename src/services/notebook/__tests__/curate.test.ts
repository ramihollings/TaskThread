import {compareNotes, savedInsight} from '../curate';
import {noteEntry, entry} from '../recall';
const note = (id: string, text: string) => ({id, text, updated: 1});
const compare = (a: string, b: string) =>
  compareNotes(noteEntry(note('a', a)), noteEntry(note('b', b)));
const closes = 'Lisbon check-in closes at 6 pm.';
const arrives = 'My Lisbon train arrives at 7:15 pm.';
const budget = 'Studio budget is $1,200.';
const quote = 'Studio quote is $1,450.';
it('compares notes regardless of the order they were saved', () => {
  expect(compare(closes, arrives)?.headline).toBe(
    'Arrival is 75 min after check-in closes.',
  );
  expect(compare(arrives, closes)).toEqual(compare(closes, arrives));
  expect(compare(closes, 'Lisbon arrival at 5:35 pm.')?.headline).toContain(
    '25 min before',
  );
  expect(
    compare('Lisbon check-in ends at 12 pm.', 'Lisbon arrival 11:50 am.')
      ?.headline,
  ).toContain('10 min before');
  expect(compare(budget, quote)?.headline).toBe(
    'The quote is $250 over budget.',
  );
  expect(compare(quote, budget)).toEqual(compare(budget, quote));
  expect(compare('Budget $500 #x', 'Quote $499.50 #x')?.headline).toContain(
    '$0.50 under',
  );
});
it.each([
  [closes, 'Lisbon arrival 13:05 pm.'],
  [closes, 'Lisbon train arrives tomorrow at 9 pm.'],
  [closes, 'Lisbon train arrives 7 pm UTC.'],
  [closes, 'Lisbon train arrives 7 pm on 1/20.'],
  [closes, 'Paris train arrives at 8 pm.'],
  [closes, 'Lisbon arrival 6:61 pm.'],
  [closes, 'Lisbon arrival 6 pm or 7 pm.'],
  [budget, 'Studio quote $100 per month'],
  [budget, 'Studio quote $2k'],
  [budget, 'Studio quote $1,450 or $1,100.'],
  [budget, 'Studio quote was $2,500.'],
  [budget, 'Studio quote $1,450?'],
  [budget + ' #personal', quote + ' #client'],
])('abstains for %s and %s', (a, b) => {
  expect(compare(a, b)).toBeUndefined();
});
it('skips non-notes, finds the actionable match and keeps a first save searchable', () => {
  const n = note('1', closes);
  expect(
    compareNotes(noteEntry(n), entry('Task', '2', {}, arrives, 3)),
  ).toBeUndefined();
  expect(savedInsight(n, [n]).query).toBe('lisbon');
  const result = savedInsight(n, [
    n,
    note('2', 'Lisbon check-in closes early'),
    note('3', arrives),
  ]);
  expect(result.hit?.entry.id).toBe('3');
  expect(result.connection?.topic).toBe('lisbon');
});
it.each([
  [arrives, 'Lisbon check-in closes at '],
  [closes, 'Lisbon arrival at '],
  [quote, 'Studio budget is $'],
  [budget, 'Studio quote is $'],
  ['Kitchen cabinets budget is $500.', 'Kitchen cabinets quote is $'],
  ['Maybe Studio budget is $1,200.', undefined],
  ['Lisbon arrival at 23:01 pm.', undefined],
  ['Budget is $1,200.', undefined],
])('suggests an editable second detail for %s', (text, draft) => {
  expect(savedInsight(note('n', text), []).prompt?.draft).toBe(draft);
});
