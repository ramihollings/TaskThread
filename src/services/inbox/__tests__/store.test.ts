import {briefing, folders} from '../briefing';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {ReadingStore} from '../store';
import {collect, select, type Copy} from '../items';

const url = 'https://read.example/path';
const copy: Copy = {
  id: 'web:' + url,
  kind: 'Article',
  url,
  title: 'Reading list',
  source: 'read.example',
  text: 'Saved paragraphs',
  date: 11,
  offline: true,
};
const [story] = collect(
  [],
  [
    {
      title: 'Gallery',
      url,
      source: {name: 'Photos', url: 'https://read.example/feed'},
      summary: 'Photo essay',
      image: 'https://read.example/art.jpg',
      date: 9,
    },
  ],
  [],
  [],
  [],
  [],
);
const [mail] = collect(
  [],
  [],
  [],
  [],
  [],
  [
    {
      id: 'private',
      title: 'Member update',
      text: 'Unpublished newsletter',
      sender: 'casey@example.org',
      date: 5,
      newsletter: true,
    },
  ],
);
const visible = (store: ReadingStore) =>
  collect(store.data.copies, [], [], [], [], []);
async function open() {
  const store = new ReadingStore();
  await store.load();
  return store;
}
beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});
afterEach(() => {
  jest.restoreAllMocks();
});

it('serializes rapid actions and reloads layout, marks and offline text after reopening', async () => {
  const store = await open();
  await Promise.all([
    store.add(copy),
    store.layout(true),
    store.set(copy.id, {read: true}),
    store.set(copy.id, {star: true}),
  ]);
  await store.add({...copy, text: '', offline: false});
  const restored = await open();
  expect(restored.data.compact).toBe(true);
  expect(restored.marks[copy.id]).toMatchObject({read: true, star: true});
  const matching = select(
    visible(restored),
    restored.marks,
    'Offline',
    'paragraphs',
  );
  expect(matching).toHaveLength(1);
  expect(matching[0]).toMatchObject(copy);
  await restored.remove(copy.id);
  const empty = await open();
  expect(empty.data.copies).toEqual([]);
  expect(empty.marks[copy.id]).toBeUndefined();
});

it('keeps a feed summary after refresh until the last pin is removed', async () => {
  const store = await open();
  await store.pin(story, {star: true});
  const restored = await open();
  const [pinned] = visible(restored);
  expect(pinned).toMatchObject({
    title: story.title,
    image: story.image,
    text: story.text,
  });
  await restored.pin(pinned, {later: true});
  await restored.pin(pinned, {star: false});
  expect(select(visible(restored), restored.marks, 'Later', '')).toHaveLength(
    1,
  );
  await restored.pin(pinned, {later: false});
  expect((await open()).data.copies).toEqual([]);
});

it('does not evict an explicit offline copy when an RSS pin changes', async () => {
  const store = await open();
  await store.add(copy);
  await store.pin(story, {later: true});
  await store.pin(story, {later: false});
  expect((await open()).data.copies).toEqual([copy]);
});

it('keeps live mail flags in memory, rejects mailbox copies and drops transient fields from accepted records', async () => {
  const store = await open();
  await store.pin(mail, {star: true});
  await store.set(mail.id, {read: true, archive: true});
  expect(store.marks[mail.id]).toEqual({star: true, read: true, archive: true});
  expect(
    await store.add({
      ...copy,
      id: mail.id,
      kind: 'Newsletter',
      text: mail.text,
    }),
  ).toBe(false);
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  const transient = {...copy, sender: mail.sender, noteId: mail.id};
  expect(await store.add(transient)).toBe(true);
  const disk = JSON.stringify(jest.mocked(AsyncStorage.setItem).mock.calls);
  expect(disk).not.toContain(mail.id);
  expect(disk).not.toContain(mail.sender!);
  expect(disk).not.toContain(mail.text);
  expect((await open()).marks[mail.id]).toBeUndefined();
  store.clearMail();
  expect(store.marks[mail.id]).toBeUndefined();
});

it('rolls back a failed operation before applying the next queued edit', async () => {
  const store = await open();
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(Error('disk'));
  const attempted = store.add(copy);
  const next = store.layout(true);
  expect(await attempted).toBe(false);
  expect(await next).toBe(true);
  expect((await open()).data).toEqual({compact: true, marks: {}, copies: []});
});

it('keeps the last good state after an oversized write and refuses to overwrite corrupt storage', async () => {
  const store = await open();
  await store.add(copy);
  expect(await store.add({...copy, text: 'x'.repeat(120001)})).toBe(false);
  expect(store.notice).toBeTruthy();
  expect((await open()).data.copies).toEqual([copy]);
  jest.spyOn(AsyncStorage, 'getItem').mockResolvedValueOnce('corrupt');
  const broken = await open();
  expect(broken.ready).toBe(false);
  expect(broken.notice).toBeTruthy();
  expect(await broken.layout(true)).toBe(false);
  await broken.load();
  expect(broken.data.copies).toEqual([copy]);
});

it('keeps filed feed stories offline, drops empty folders and never persists mail folders', async () => {
  const store = await open();
  await store.pin(story, {folder: 'Research'});
  await store.pin(mail, {folder: 'Private'});
  expect(folders(store.marks)).toEqual(['Private', 'Research']);
  const restored = await open();
  expect(folders(restored.marks)).toEqual(['Research']);
  expect(visible(restored)[0].title).toBe(story.title);
  await restored.pin(story, {folder: undefined});
  expect(folders(restored.marks)).toEqual([]);
  expect(visible(restored)).toHaveLength(0);
});
it('prioritizes thread matches, varies publishers and excludes mail, archived and read items', () => {
  const candidates = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, date) => ({
    ...copy,
    id,
    date,
    source: date < 3 ? 'same' : id,
  }));
  const marks = {a: {star: true}, e: {read: true}, f: {archive: true}};
  const links = new Map([
    ['b', '#thread'],
    [mail.id, '#mail'],
  ]);
  expect(briefing([mail, ...candidates], marks, links).map(i => i.id)).toEqual([
    'b',
    'd',
    'a',
  ]);
});
