import native from '../../../specs/NativeInterestFeed';
import {applyContentPolicy} from '../../privacy/contentPolicy';
import {interests} from '../store';
import {presets} from '../feed';
import {parseSnapshot} from '../snapshot';
jest.mock('../../../specs/NativeInterestFeed', () => ({
  __esModule: true,
  default: {
    scheduled: jest.fn(),
    cached: jest.fn(),
    setScheduled: jest.fn(),
    read: jest.fn(),
  },
}));
const bridge = jest.mocked(native!);
const xml =
  '<rss><channel><item><title>Moonlight</title><link>https://reader.example/moon</link></item></channel></rss>';
const {url} = presets[0];
beforeEach(async () => {
  applyContentPolicy({hydrated: true, localOnly: true});
  applyContentPolicy({hydrated: true, localOnly: false});
  jest.clearAllMocks();
  await interests.load();
  await interests.update({sources: presets, updated: 3, stories: []});
  bridge.setScheduled.mockResolvedValue(true);
});
it('schedules only selected sources, caps at four and revokes on local-only', async () => {
  for (const s of presets.slice(0, 5)) await interests.schedule(s.url, true);
  expect(bridge.setScheduled).toHaveBeenCalledTimes(4);
  expect(interests.snapshot()).not.toHaveProperty('scheduled');
  applyContentPolicy({hydrated: true, localOnly: true});
  expect(bridge.setScheduled).toHaveBeenLastCalledWith([]);
  expect(interests.scheduled).toEqual([]);
  await interests.schedule(url, true);
  expect(bridge.setScheduled).toHaveBeenCalledTimes(5);
});
it('merges newer public cache and revokes unfollowed feeds without another request', async () => {
  bridge.scheduled.mockResolvedValue([url, 'https://no.example/']);
  bridge.cached.mockResolvedValue({at: 6, xml});
  await interests.loadScheduled();
  expect(bridge.setScheduled).toHaveBeenCalledWith([url]);
  expect(interests.data.stories[0].title).toBe('Moonlight');
  expect(bridge.read).not.toHaveBeenCalled();
  interests.remove(url);
  expect(bridge.setScheduled).toHaveBeenLastCalledWith([]);
});
it('blocks stale cache and enforces the expanded subscription limit', async () => {
  bridge.scheduled.mockResolvedValue([url]);
  bridge.cached.mockResolvedValue({at: 1, xml});
  await interests.loadScheduled();
  expect(interests.data.stories).toHaveLength(0);
  const list = Array.from({length: 33}, (_, i) => ({
    name: String(i),
    url: 'https://test.example/' + i,
  }));
  const check = (n: number) =>
    parseSnapshot(
      JSON.stringify({sources: list.slice(0, n), saved: [], notes: []}),
    );
  expect(check(32).sources).toHaveLength(32);
  expect(() => check(33)).toThrow();
});

it('does not restore a pending permission after a local-only round trip', async () => {
  const pending = interests.schedule(url, true);
  applyContentPolicy({hydrated: true, localOnly: true});
  applyContentPolicy({hydrated: true, localOnly: false});
  await pending;
  expect(interests.scheduled).toEqual([]);
  expect(bridge.setScheduled).toHaveBeenLastCalledWith([]);
});
it('revokes a saved background permission when a source disappears before inbox opens', async () => {
  bridge.scheduled.mockResolvedValue([url]);
  await interests.update({sources: []});
  expect(bridge.setScheduled).toHaveBeenLastCalledWith([]);
  expect(bridge.cached).not.toHaveBeenCalled();
});
