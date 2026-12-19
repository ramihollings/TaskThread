import AsyncStorage from '@react-native-async-storage/async-storage';
import native from '../../../specs/NativeInterestFeed';
import {applyContentPolicy} from '../../privacy/contentPolicy';
import {interests} from '../store';
import {parseFeed, presets} from '../feed';

jest.mock('../../../specs/NativeInterestFeed', () => ({
  read: jest.fn(),
  cancel: jest.fn(),
}));
const [a, b] = presets;
const xml =
  '<rss><channel><item><title>Ravens recognize faces</title><link>https://birds.example/ravens</link></item></channel></rss>';
const read = native!.read as jest.Mock;
const notes = [{text: 'Ravens recognize us #birds', updated: 51, id: '1'}];
const older = parseFeed(xml.replace('/ravens', '/older'), b);
const day = 86400000;
const check = (now = day) =>
  interests.checkHome(new AbortController().signal, now);

beforeEach(async () => {
  jest.clearAllMocks();
  read.mockResolvedValue(xml);
  applyContentPolicy({hydrated: true, localOnly: false});
  await interests.load();
  await interests.update({
    notes,
    sources: [a, b],
    stories: older,
    saved: [],
    mutedFeeds: [],
    homeChecks: [],
    skippedStories: [],
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  applyContentPolicy({hydrated: true, localOnly: false});
});

it('requires opt-in, fetches only the chosen feed and never saves a note or syncs checks', async () => {
  await check();
  expect(read).not.toHaveBeenCalled();
  await interests.checkOnHome(a.url, true);
  await Promise.all([check(), check()]);
  expect(read.mock.calls).toEqual([[expect.any(String), a.url, false]]);
  expect(interests.data.stories).toContainEqual(older[0]);
  expect(interests.discoveries.some(d => d.story.source.url === a.url)).toBe(
    true,
  );
  expect(interests.snapshot()).toEqual({notes, sources: [a, b], saved: []});
  await check(day * 2 - 1);
  expect(read).toHaveBeenCalledTimes(1);
  await check(day * 2);
  expect(read).toHaveBeenCalledTimes(2);
});

it('keeps the old cache and consumes a daily attempt on failure', async () => {
  await interests.checkOnHome(b.url, true);
  read.mockRejectedValueOnce(Error('offline'));
  await check();
  await check(day + 1);
  expect(read).toHaveBeenCalledTimes(1);
  expect(interests.data.stories).toEqual(older);
});

it('never dispatches if the attempt could not be stored', async () => {
  await interests.checkOnHome(a.url, true);
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(Error('storage'));
  await check();
  expect(read).not.toHaveBeenCalled();
  expect(interests.busy).toBe(false);
});

it('respects privacy, an empty notebook and revocation on mute or removal', async () => {
  await interests.checkOnHome(a.url, true);
  applyContentPolicy({hydrated: true, localOnly: true});
  await check();
  await interests.checkOnHome(b.url, true);
  expect(interests.data.homeChecks).toEqual([{url: a.url, at: 0}]);
  applyContentPolicy({hydrated: true, localOnly: false});
  await interests.update({notes: []});
  await check();
  await interests.update({notes});
  await interests.suggestFrom(a.url, false);
  await interests.suggestFrom(a.url, true);
  await interests.checkOnHome(b.url, true);
  interests.remove(b.url);
  await interests.update({sources: [a, b]});
  await check();
  expect(interests.data.homeChecks).toEqual([]);
  expect(read).not.toHaveBeenCalled();
});

it.each(['blur', 'privacy'])(
  'cancels the current fetch and all queued sources on %s',
  async cause => {
    await interests.checkOnHome(a.url, true);
    await interests.checkOnHome(b.url, true);
    const controller = new AbortController();
    read.mockImplementationOnce(async () => {
      if (cause === 'blur') controller.abort();
      else applyContentPolicy({hydrated: true, localOnly: true});
      return xml;
    });
    await interests.checkHome(controller.signal, day);
    expect(native!.cancel).toHaveBeenCalledWith(read.mock.calls[0][0]);
    expect(read).toHaveBeenCalledTimes(1);
    expect(interests.data.stories).toEqual(older);
    expect(interests.busy).toBe(false);
  },
);

it('does not grant daily permission to subscriptions arriving through sync', async () => {
  await interests.checkOnHome(a.url, true);
  const before = interests.snapshot();
  const imported = {...before, sources: [b, presets[2]]};
  await interests.applySync(JSON.stringify(before), imported, () => {});
  expect(interests.data.homeChecks).toEqual([]);
  await interests.applySync(JSON.stringify(imported), before, () => {});
  await check();
  expect(read).not.toHaveBeenCalled();
  expect(interests.snapshot()).toEqual(before);
});

it('keeps matching on other selected feeds when a publisher fails', async () => {
  await interests.checkOnHome(b.url, true);
  await interests.checkOnHome(a.url, true);
  read.mockRejectedValueOnce(Error('gone'));
  await check();
  expect(read.mock.calls.map(call => call[1])).toEqual([b.url, a.url]);
  expect(interests.data.stories).toContainEqual(older[0]);
  expect(interests.discoveries).toHaveLength(2);
  const persisted = JSON.parse((await AsyncStorage.getItem('thread.feed.v1'))!);
  expect(persisted.homeChecks).toEqual([
    {url: b.url, at: day},
    {url: a.url, at: day},
  ]);
  expect(persisted.notes).toEqual(notes);
  expect(persisted).not.toHaveProperty('discoveries');
});
