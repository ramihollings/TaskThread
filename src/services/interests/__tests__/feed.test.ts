import {follow, merge, parseFeed, presets} from '../feed';
import {interests, readPublic} from '../store';
import native from '../../../specs/NativeInterestFeed';
import {applyContentPolicy} from '../../privacy/contentPolicy';
jest.mock('../../../specs/NativeInterestFeed', () => ({
  read: jest.fn(),
  cancel: jest.fn(),
}));
const rss =
  '<rss><channel><item><title>A &amp; B</title><link>https://example.com/x#foo</link><description><![CDATA[<p>Test</p><img src="/a.jpg"/>]]></description></item></channel></rss>';
const atom =
  '<feed><entry><title>Update</title><link rel="self" href="/feed"/><link rel="alternate" href="/x"/><updated>2026-01-01T12:00:00Z</updated></entry></feed>';
it('reads plain text excerpts and resolves images and alternate links', () => {
  const [story] = parseFeed(rss, presets[0]);
  expect(story).toMatchObject({
    title: 'A & B',
    summary: 'Test',
    image: 'https://example.com/a.jpg',
    url: 'https://example.com/x',
  });
  const [entry] = parseFeed(atom, presets[0]);
  expect(entry.url).toBe('https://blog.cloudflare.com/x');
  expect(merge([story, entry, story])).toEqual([entry, story]);
});
it('rejects unsafe content and escapes topics', () => {
  expect(follow('a & b')?.url).toContain('a%20%26%20b');
  for (const bad of [
    'file:///abc',
    'http://foo.org',
    'https://me:pw@example.com',
    'https://localhost',
  ])
    expect(follow(bad)).toBeNull();
  for (const xml of [
    '<!DOCTYPE x>' + rss,
    '<html/>',
    rss.replace('https://example.com/x', 'data:text/plain,hello'),
  ])
    expect(() => parseFeed(xml, presets[0])).toThrow();
});
it('retains cached stories on failure and saved excerpts after unfollowing', async () => {
  applyContentPolicy({hydrated: true, localOnly: false});
  await interests.load();
  (native!.read as jest.Mock)
    .mockResolvedValueOnce(rss)
    .mockRejectedValueOnce(Error());
  expect(await interests.refresh(presets[0])).toBe(true);
  const story = interests.data.stories[0];
  interests.toggle(story);
  expect(await interests.refresh()).toBe(false);
  expect(interests.data.stories).toEqual([story]);
  interests.remove(presets[0].url);
  expect(interests.data.stories).toEqual([]);
  expect(interests.data.saved).toEqual([story]);
});
it('cancels previews and blocks requests in local-only mode', async () => {
  applyContentPolicy({hydrated: true, localOnly: false});
  (native!.read as jest.Mock).mockResolvedValueOnce('late');
  const pending = readPublic(presets[0].url, true);
  applyContentPolicy({hydrated: true, localOnly: true});
  await expect(pending).rejects.toThrow();
  expect(native!.cancel).toHaveBeenCalled();
  await expect(readPublic(presets[0].url)).rejects.toThrow();
});

it('selects public image previews from media groups, Atom enclosures and lazy HTML', () => {
  const sample = (media: string) =>
    parseFeed(atom.replace('<updated>', media + '<updated>'), presets[0])[0]
      .image;
  expect(
    sample(
      '<media:group><media:content medium="video" url="https://example.com/movie"/><media:thumbnail url="/cover.webp"/></media:group>',
    ),
  ).toBe('https://blog.cloudflare.com/cover.webp');
  expect(
    sample('<link rel="enclosure" type="image/png" href="/atom.png"/>'),
  ).toBe('https://blog.cloudflare.com/atom.png');
  expect(
    sample('<summary><![CDATA[<img data-src="/lazy.jpg">]]></summary>'),
  ).toBe('https://blog.cloudflare.com/lazy.jpg');
  expect(sample('<media:content url="javascript:alert(1)"/>')).toBe('');
});

it('cancels an in-flight image when its tab goes away', async () => {
  applyContentPolicy({hydrated: true, localOnly: false});
  const controller = new AbortController();
  (native!.read as jest.Mock).mockResolvedValueOnce('late');
  const pending = readPublic(presets[0].url, true, controller.signal);
  controller.abort();
  await expect(pending).rejects.toThrow();
  expect(native!.cancel).toHaveBeenCalled();
});
