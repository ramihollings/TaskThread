import {rank, brief} from '../brief';
import {parseSnapshot} from '../snapshot';
import {presets} from '../feed';
import {interests} from '../store';
const story = {
  title: 'Growing basil',
  source: presets[0],
  url: 'https://example.org/story',
  date: 1,
  summary: 'Garden',
  image: '',
};
it('personalizes without changing chronological order', () => {
  const recent = {...story, title: 'Other', date: 200, source: presets[1]};
  const list = [recent, story];
  expect(rank(list, [story], 300)).toEqual([story, recent]);
  expect(list[0]).toBe(recent);
});
it('rejects malformed subscriptions and avoids overwriting concurrent changes', async () => {
  const data = {notes: [], sources: [presets[0]], saved: [story]};
  expect(parseSnapshot(JSON.stringify(data))).toEqual(data);
  expect(() =>
    parseSnapshot(
      JSON.stringify({...data, sources: [{name: 'bad', url: 'file:///abc'}]}),
    ),
  ).toThrow();
  await interests.load();
  const expected = JSON.stringify(interests.snapshot());
  await interests.applySync(expected, data, () => {});
  expect(interests.snapshot()).toEqual(data);
  await expect(interests.applySync(expected, data, () => {})).rejects.toThrow();
});
it('requires cloud consent and releases the assistant after a local briefing', async () => {
  const release = jest.fn();
  const completion = jest.fn().mockResolvedValue({text: 'Today'});
  const target = {
    isRemote: true,
    key: 'x',
    inputBytes: 400,
    engine: {completion},
  };
  const runtime = {resolve: () => target, acquire: () => release} as any;
  await expect(brief(runtime, ['x'])).rejects.toThrow();
  expect(completion).not.toHaveBeenCalled();
  target.isRemote = false;
  expect(await brief(runtime, ['x'])).toBe('Today');
  expect(release).toHaveBeenCalledTimes(1);
});
