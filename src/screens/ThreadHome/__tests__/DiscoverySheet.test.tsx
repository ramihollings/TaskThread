import React from 'react';
import {AppState} from 'react-native';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {applyContentPolicy} from '../../../services/privacy/contentPolicy';
import {interests} from '../../../services/interests/store';
import {presets} from '../../../services/interests/feed';
import {ThreadHomeScreen} from '../ThreadHomeScreen';
import {AppNavigationShell} from '../../../navigation/AppNavigationShell';
import {ActivityScreen} from '../ActivityScreen';
import {DiscoverySheet} from '../DiscoverySheet';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: jest.fn()}),
}));
jest.mock('../../../components/ThreadAvatar', () => ({
  ThreadAvatar: () => null,
  ThreadCustomizationSheet: () => null,
  useThreadAvatarState: () => ({aiState: 'IDLE'}),
  useThreadAvatarConfig: () => ({config: {}, updateConfig: jest.fn()}),
}));
jest.mock('../useThreadActivity', () => ({
  useThreadActivity: () => ({tasks: [], meetings: []}),
}));

const source = presets[0];
const note = {id: 'one', text: 'Ravens remember faces #birds', updated: 4};
const story = {
  title: 'Ravens at play',
  source,
  summary: 'New observations. Unrelated details.',
  url: 'https://research.example/birds?utm_campaign=old',
  image: '',
  date: 3,
};
const before = AppState.currentState;
beforeEach(async () => {
  AppState.currentState = 'active';
  applyContentPolicy({hydrated: true, localOnly: true});
  await interests.load();
  await interests.update({
    sources: [source],
    stories: [story],
    saved: [],
    notes: [note],
    mutedFeeds: [],
    skippedStories: [],
    homeChecks: [],
    updated: Date.now(),
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  AppState.currentState = before;
  applyContentPolicy({hydrated: true, localOnly: false});
});

it('starts with one offline Home hint and saves only the approved text, link and tag', async () => {
  const refresh = jest.spyOn(interests, 'refresh');
  const view = render(<ThreadHomeScreen />);
  fireEvent.press(view.getByText('1 thread match'));
  fireEvent.press(view.getByLabelText(story.title));
  expect(view.getByText('Matched “ravens” in #birds')).toBeTruthy();
  expect(view.getByText(note.text)).toBeTruthy();
  fireEvent.press(view.getByText('Edit excerpt'));
  fireEvent.changeText(view.getByLabelText('Excerpt'), 'New observations.');
  fireEvent.press(view.getByText('Connect to #birds'));
  const text =
    'Ravens at play\nFeed · Cloudflare\nhttps://research.example/birds\nNew observations.\n#birds';
  expect(view.getByText(text)).toBeTruthy();
  expect(interests.data.notes).toEqual([note]);
  fireEvent.press(view.getByText('Save knot'));
  expect(await view.findByText('Saved to Notebook.')).toBeTruthy();
  expect(interests.data.notes.map(n => n.text)).toEqual([text, note.text]);
  expect(interests.discoveries).toHaveLength(0);
  expect(refresh).not.toHaveBeenCalled();
});
it('lets the reader skip a match, undo it, and keep the original feed untouched', async () => {
  const view = render(<DiscoverySheet onClose={jest.fn()} />);
  fireEvent.press(view.getByLabelText(story.title));
  fireEvent.press(view.getByText('Skip this story'));
  fireEvent.press(await view.findByText('Undo skip'));
  expect(await view.findByLabelText(story.title)).toBeTruthy();
  expect(interests.data.stories).toEqual([story]);
  expect(interests.data.notes).toEqual([note]);
  expect(interests.snapshot()).not.toHaveProperty('skippedStories');
});
it('invalidates a review if a refresh changes the supplied text or evidence', async () => {
  const view = render(<DiscoverySheet onClose={jest.fn()} />);
  fireEvent.press(view.getByLabelText(story.title));
  expect(view.getByText('Save knot')).toBeTruthy();
  await act(async () =>
    interests.update({stories: [{...story, summary: 'Changed.'}]}),
  );
  expect(view.queryByText('Save knot')).toBeNull();
  fireEvent.press(view.getByText('All matches'));
  fireEvent.press(view.getByLabelText(story.title));
  await act(async () => interests.update({notes: []}));
  expect(view.getByText(/This match changed/)).toBeTruthy();
  expect(view.queryByText('Save knot')).toBeNull();
});
it('pauses matches from Feed without unfollowing or syncing the control', async () => {
  const view = render(
    <AppNavigationShell routeName="Activity" onNavigate={jest.fn()}>
      <ActivityScreen />
    </AppNavigationShell>,
  );
  fireEvent.press(view.getByText('Ideas'));
  expect(view.getByText('1 thread match')).toBeTruthy();
  fireEvent.press(view.getByText('Reading'));
  fireEvent.press(view.getByTestId('add-to-thread'));
  fireEvent.press(view.getByText('Feeds'));
  fireEvent.press(view.getByText('Cloudflare'));
  fireEvent.press(view.getByLabelText('Suggest matches from Cloudflare'));
  await waitFor(() => expect(interests.data.mutedFeeds).toEqual([source.url]));
  view.unmount();
  const ideas = render(<ActivityScreen />);
  fireEvent.press(ideas.getByText('Ideas'));
  expect(ideas.queryByText('1 thread match')).toBeNull();
  expect(interests.snapshot().sources).toEqual([source]);
  expect(interests.snapshot()).not.toHaveProperty('mutedFeeds');
});

it('lets a reader opt a source into daily checks and invokes the check on visible Home', async () => {
  applyContentPolicy({hydrated: true, localOnly: false});
  const check = jest.spyOn(interests, 'checkHome').mockResolvedValue();
  const view = render(
    <AppNavigationShell routeName="Activity" onNavigate={jest.fn()}>
      <ActivityScreen />
    </AppNavigationShell>,
  );
  fireEvent.press(view.getByTestId('add-to-thread'));
  fireEvent.press(view.getByText('Feeds'));
  fireEvent.press(view.getByText('Cloudflare'));
  fireEvent.press(view.getByLabelText('Check Cloudflare daily on Home'));
  await waitFor(() =>
    expect(interests.data.homeChecks).toEqual([{url: source.url, at: 0}]),
  );
  expect(check).not.toHaveBeenCalled();
  view.unmount();
  const home = render(<ThreadHomeScreen />);
  await waitFor(() => expect(check).toHaveBeenCalledTimes(1));
  const [signal] = check.mock.calls[0];
  expect(signal.aborted).toBe(false);
  home.unmount();
  expect(signal.aborted).toBe(true);
});
