import {buildMatcher, discover, reason, storyKey} from '../discovery';
import {interests} from '../../interests/store';
import {presets, type Story} from '../../interests/feed';

const source = presets[0];
const raven = {text: 'Ravens remember faces #birds', id: 'raven', updated: 1};
const story: Story = {
  source,
  url: 'https://nature.example/articles?id=73',
  summary: 'Field observations',
  date: 100,
  title: 'Ravens at play',
  image: '',
};
const book = {notes: [raven], sources: [source], stories: [story], saved: []};
it('matches only words in the content and shows stronger connections first', () => {
  const deeper = {
    ...story,
    url: story.url + '4',
    date: 1,
    title: 'Ravens remember faces for years',
  };
  const queue = discover({...book, stories: [story, deeper]});
  expect(queue.map(d => d.story)).toEqual([deeper, story]);
  expect(reason(queue[1].match)).toBe('“ravens” in #birds');
  expect(queue[0].match.evidence.owner).toBe(raven);
  expect(queue[0].preview).not.toContain('#birds');
  expect(book.notes).toEqual([raven]);
  expect(
    discover({
      ...book,
      stories: [{...story, title: 'Latest news', summary: 'ravens'}],
    }),
  ).toEqual([]);
  expect(
    discover({...book, notes: [{...raven, text: 'Cloudflare #infra'}]}),
  ).toEqual([]);
  expect(discover({...book, notes: []})).toEqual([]);
});
it('can use an untagged note or bookmark without inventing a tag', () => {
  const find = buildMatcher({notes: [], saved: [story]});
  const hit = find('Ravens and their field observations')!;
  expect(hit.tag).toBeUndefined();
  expect(reason(hit)).toContain('saved story');
  expect(find('Cloudflare news')).toBeUndefined();
  expect(
    buildMatcher({
      saved: [],
      notes: [{...raven, text: 'Ravens recognize faces'}],
    })('Ravens recognize'),
  ).toBeTruthy();
  expect(
    buildMatcher({saved: [], notes: [{...raven, text: 'Updates #birds'}]})(
      'Birds in spring',
    )?.tag,
  ).toBe('#birds');
});
it('filters tracked variants, ignored stories, saved links and removed feeds', () => {
  const variant = {...story, url: story.url + '&utm_source=sample#ref'};
  expect(storyKey(variant.url)).toBe(story.url);
  expect(storyKey('http://wrong.example')).toBe('');
  expect(storyKey(story.url + '&X-Amz-Signature=test')).toBe('');
  expect(storyKey(story.url + 'a'.repeat(2048))).toBe('');
  expect(
    discover({
      ...book,
      stories: [story, variant, {...story, url: story.url + '8'}],
    }),
  ).toHaveLength(2);
  for (const patch of [
    {sources: []},
    {saved: [variant]},
    {skippedStories: [story.url]},
    {mutedFeeds: [source.url]},
    {notes: [raven, {...raven, text: variant.url}]},
  ])
    expect(discover({...book, ...patch})).toHaveLength(0);
});
it('keeps decisions local and prunes them with their sources', async () => {
  await interests.load();
  await interests.update(book);
  expect(interests.discoveries).toHaveLength(1);
  await interests.skipStory(story.url, true);
  expect(interests.discoveries).toEqual([]);
  await interests.skipStory(story.url, false);
  expect(interests.discoveries).toHaveLength(1);
  await interests.suggestFrom(source.url, false);
  expect(interests.discoveries).toEqual([]);
  await interests.skipStory(story.url, true);
  expect(interests.snapshot()).toEqual({
    notes: book.notes,
    sources: book.sources,
    saved: [],
  });
  interests.remove(source.url);
  expect(interests.data.mutedFeeds).toEqual([]);
  expect(interests.data.skippedStories).toEqual([]);
});

it('does not turn a provider label from an imported knot into evidence', () => {
  for (const origin of [
    'Feed · Cloudflare',
    'MCP · cloudflare.example',
    'GitHub stars',
    'Recent Drive files',
    'Notion pages',
  ]) {
    const imported = {
      ...raven,
      text: ['Ravens at play', origin, '#birds'].join('\n'),
    };
    const match = buildMatcher({notes: [imported], saved: []});
    expect(
      match('Cloudflare GitHub stars Notion pages Drive files'),
    ).toBeUndefined();
    expect(match('Ravens and crows')?.evidence.owner).toBe(imported);
  }
});
