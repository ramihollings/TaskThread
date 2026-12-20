import type {DocumentRecord} from '../../documents/types';
import {previewInput} from '../../notebook/intake';
import {
  articleURL,
  clipping,
  collect,
  fromIntake,
  select,
  type Filter,
} from '../items';

const url = 'https://reads.example/story?edition=5';
const story = {
  source: {name: 'Field notes', url: 'https://reads.example/feed'},
  title: 'Coastal birds',
  url: url + '&utm_source=feed#photos',
  image: 'https://images.example/gallery.jpg',
  date: 6,
  summary: 'Kestrels hunt at dawn.',
};
const doc: DocumentRecord = {
  id: 'doc-1',
  title: 'Atlas',
  kind: 'pdf',
  createdAt: 2,
  size: 54,
  pageCount: 3,
  charCount: 25,
  chunkCount: 1,
  status: 'ready',
};
const mail = {
  id: '1',
  title: 'Field trip',
  sender: 'Casey <casey@example.org>',
  text: 'Bring binoculars.',
  date: 3,
  newsletter: false,
};
const newsletter = {
  ...mail,
  id: '2',
  title: 'Weekly round-up',
  date: 5,
  newsletter: true,
};
const file = fromIntake(
  {
    kind: 'file',
    source: 'File · journal.EML',
    detail: 'First page',
    excerpts: ['Morning', 'Observations'],
  },
  4,
);
const items = collect(
  [file],
  [story],
  [{...story, url}],
  [
    {id: '1', text: 'File · chapter.pdf\nIllustrations', updated: 1},
    {id: '2', text: 'An ordinary thought', updated: 9},
  ],
  [doc],
  [mail, newsletter],
);

it('merges dated sources, deduplicates saved stories and separates local files from live mail', () => {
  expect(items.map(i => i.title)).toEqual([
    'Coastal birds',
    'Weekly round-up',
    'journal.EML',
    'Field trip',
    'Atlas',
    'chapter.pdf',
  ]);
  expect(items[0]).toMatchObject({
    kind: 'RSS',
    image: story.image,
    source: 'Field notes',
  });
  expect(items[2]).toMatchObject({
    kind: 'Newsletter',
    text: 'Morning\n\nObservations',
    local: true,
  });
  expect(items[4]).toMatchObject({documentId: doc.id, kind: 'PDF'});
  expect(items[5]).toMatchObject({
    noteId: '1',
    kind: 'PDF',
    text: 'Illustrations',
  });
  expect(collect([file], [], [], [], [], [])).toEqual([{...file, local: true}]);
});

it('retains edition parameters and uses feed artwork without replacing an offline text', () => {
  const link = fromIntake(previewInput(url + '#part-2'), 10);
  const second = fromIntake(previewInput(url.replace('5', '6')), 9);
  const list = collect(
    [link, second],
    [story],
    [],
    [{id: '1', text: url, updated: 5}],
    [],
    [],
  );
  expect(list).toHaveLength(2);
  expect(list[0]).toMatchObject({
    kind: 'RSS',
    url: link.url,
    text: story.summary,
    image: story.image,
    local: true,
  });
  const offline = {
    ...link,
    text: 'Saved article',
    title: 'Offline title',
    offline: true,
  };
  expect(collect([offline], [story], [], [], [], [])).toEqual([
    {...offline, kind: 'RSS', local: true},
  ]);
});

it('searches locally across fields and respects archive and type filters', () => {
  const marks = {
    [items[0].id]: {star: true, read: true},
    [items[1].id]: {later: true},
    [items[5].id]: {archive: true, star: true},
  };
  const filtered = (filter: Filter, query = '') =>
    select(items, marks, filter, query).map(i => i.title);
  expect(filtered('Unread')).toEqual([
    'Weekly round-up',
    'journal.EML',
    'Field trip',
    'Atlas',
  ]);
  expect(filtered('Starred')).toEqual(['Coastal birds']);
  expect(filtered('Later')).toEqual(['Weekly round-up']);
  expect(filtered('Email', 'CASEY  binoculars trip')).toEqual(['Field trip']);
  expect(filtered('Newsletters')).toEqual(['Weekly round-up', 'journal.EML']);
  expect(filtered('Files')).toEqual(['journal.EML', 'Atlas']);
  expect(filtered('PDFs')).toEqual(['Atlas']);
  expect(filtered('Archive', 'illustrations')).toEqual(['chapter.pdf']);
  expect(filtered('Articles', 'field KESTRELS')).toEqual(['Coastal birds']);
  expect(filtered('RSS')).toEqual(['Coastal birds']);
  expect(filtered('All', 'illustrations')).toEqual([]);
});

it('keeps credentials, signed links, device addresses and insecure schemes out of reader mode', () => {
  for (const value of [
    'http://reads.example/story',
    'file:///srv/x',
    'https://192.168.1.5/',
    'https://a.local/article',
    'https://a.internal/',
    'https://u:p@reads.example/',
    'https://reads.example:8080/story',
    url + '&Token=123',
    url + '&X-Amz-Signature=123',
  ])
    expect(articleURL(value)).toBeFalsy();
  const signed = {...story, url: url + '&token=private'};
  expect(collect([], [signed], [signed], [], [], [])).toEqual([]);
  expect(articleURL(url + '#part-1')).toBe(url);
  const bookmark = fromIntake(previewInput('http://reads.example/article'));
  expect(bookmark.id).toMatch(/^local:/);
  expect(clipping(bookmark).excerpts).toEqual([bookmark.url]);
});

it('bounds attributed clippings and includes only the chosen passage of a message', () => {
  const preview = clipping(items[3], 'A short invitation');
  expect(preview.excerpts).toEqual(['A short invitation']);
  expect(preview.source).toContain(mail.sender);
  expect(JSON.stringify(preview)).not.toContain('binoculars');
  const body = 'x'.repeat(3699) + '🌻' + 'y'.repeat(2000);
  expect(clipping(items[0], body).excerpts[0]).toBe('x'.repeat(3699));
  const long = clipping(
    {...items[0], url: url + '&id=' + 'a'.repeat(1900)},
    body,
  );
  expect(long.source.length + long.excerpts[0].length + 8).toBeLessThanOrEqual(
    4000,
  );
  expect(long.detail).toContain('First excerpt');
});

it('recognizes a captioned Android link while keeping multiple addresses as plain text', () => {
  const page = fromIntake(previewInput('Old growth forests\n' + url));
  expect(page).toMatchObject({title: 'Old growth forests', url});
  const two = fromIntake(previewInput(url + ' and https://other.example/path'));
  expect(two.url).toBeUndefined();
  expect(two.text).toContain(url);
});
