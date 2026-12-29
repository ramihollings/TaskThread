import {reconcile, ReviewChanges} from '../notebook';
jest
  .spyOn(require('uuid'), 'v4')
  .mockReturnValue('12708752-f504-4863-b215-d62a5ac1129b');

const book = (...texts: string[]) =>
  JSON.stringify({
    sources: [],
    saved: [],
    notes: texts.map(text => ({id: text[0], text, updated: 1})),
  });
const first = reconcile(book('a note'), '', null);
const file = first.upload!;

it('pairs without overwriting, retains independent edits and propagates deletion only from a common checkpoint', () => {
  const second = reconcile(book('b note'), file, null);
  expect(second.next?.notes.map(n => n.id)).toEqual(['a', 'b']);
  expect(JSON.stringify(second.head)).not.toContain('a note');
  const a = reconcile(book('a edited'), second.upload!, first.head);
  const b = reconcile(book('a note'), a.upload!, second.head);
  expect(b.next?.notes.map(n => n.text)).toEqual(['a edited']);
  const again = reconcile(book('a edited'), b.upload!, b.head);
  expect(again.upload).toBeNull();
  expect(again.next).toBeNull();
});

it('binds conflict choices to the exact pair of versions, covering edit versus deletion', () => {
  const remote = reconcile(book('a edits'), file, first.head);
  const local = book();
  let conflict: ReviewChanges | undefined;
  try {
    reconcile(local, remote.upload!, first.head);
  } catch (error) {
    conflict = error as ReviewChanges;
  }
  expect(conflict).toBeInstanceOf(ReviewChanges);
  expect(conflict?.examples).toEqual([{phone: 'Deleted', cloud: 'a edits'}]);
  const token = conflict!.token;
  expect(
    reconcile(local, remote.upload!, first.head, {token, keep: 'cloud'}).next
      ?.notes[0].text,
  ).toBe('a edits');
  expect(
    JSON.parse(
      reconcile(local, remote.upload!, first.head, {token, keep: 'phone'})
        .upload!,
    ).notebook.notes,
  ).toEqual([]);
  expect(() =>
    reconcile(book('a different edit'), remote.upload!, first.head, {
      token,
      keep: 'phone',
    }),
  ).toThrow(ReviewChanges);
});

it('fails closed on rollback, cloud file disappearance and corrupted rows', () => {
  const second = reconcile(book('a new'), file, first.head);
  for (const changed of [
    file,
    '',
    file.replace('a note', 'changed'),
    file.replace('12708752', '98708752'),
  ]) {
    expect(() => reconcile(book(), changed, second.head)).toThrow();
  }
  expect(() =>
    reconcile(book(), file.replace('a note', 'changed'), first.head),
  ).toThrow();
  expect(() => reconcile(book('a', 'another'), file, first.head)).toThrow();
  expect(() => reconcile(book(), '{}', null)).toThrow();
});

it('syncs saved stories and subscriptions, excluding device-only fields', () => {
  const source = {name: 'Field notes', url: 'https://example.com/rss'};
  const saved = {
    source,
    title: 'Ravens',
    summary: '',
    date: 9,
    url: 'https://example.com/ravens',
    image: '',
  };
  const local = {
    sources: [source],
    saved: [saved],
    notes: [],
    homePins: ['local'],
    stories: [{title: 'unread'}],
    autoImages: true,
  };
  const a = reconcile(JSON.stringify(local), '', null);
  const b = reconcile(book(), a.upload!, null);
  expect(b.next).toEqual({sources: [source], saved: [saved], notes: []});
  expect(b.upload).toBeNull();
  expect(JSON.stringify(b.head)).not.toContain(source.url);
});

it('supports more than 150 notes and rejects oversize inputs without clipping', () => {
  const notes = Array.from({length: 151}, (_, i) => ({
    id: String(i),
    text: 'hello',
    updated: i,
  }));
  const value = JSON.stringify({sources: [], saved: [], notes});
  expect(
    JSON.parse(reconcile(value, '', null).upload!).notebook.notes,
  ).toHaveLength(151);
  expect(() => reconcile(value + ' '.repeat(4194304), '', null)).toThrow(
    /4 MiB/,
  );
});
