import React from 'react';
import {AppState} from 'react-native';
import {useReducedMotion} from 'react-native-reanimated';
import {ThreadSky} from '../../ThreadHome/ThreadSky';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {pick} from '@react-native-documents/picker';
import * as fs from '@dr.pogodin/react-native-fs';
import {act, fireEvent, render} from '../../../../jest/test-utils';
import {Onboarding1Screen} from '../Onboarding1Screen';
import {KnowledgeMap} from '../../ThreadHome/KnowledgeMap';
import {tutorialStore} from '../../Tutorial/tutorialStore';
import {uiStore} from '../../../store';
import {interests} from '../../../services/interests/store';
import {composioStore} from '../../../store/ComposioStore';
import {applyContentPolicy} from '../../../services/privacy/contentPolicy';
import * as fileCopy from '../../../services/files/boundedCopy';
import {threadHubStore} from '../../../store/ThreadHubStore';

jest.mock('@react-native-documents/picker', () => ({
  ...jest.requireActual('@react-native-documents/picker'),
  types: {plainText: 'text/plain', pdf: 'application/pdf', docx: 'docx'},
  pick: jest.fn(),
}));
const prior = AppState.currentState;
const options = {withNavigation: true, withSafeArea: true};
beforeEach(async () => {
  jest.clearAllMocks();
  AppState.currentState = 'active';
  applyContentPolicy({hydrated: true, localOnly: true});
  await interests.load();
  await interests.update({notes: [], saved: [], stories: [], sources: []});
  jest.spyOn(uiStore, 'completeOnboarding').mockImplementation(() => {});
  jest.spyOn(tutorialStore, 'dismissTutorial').mockImplementation(() => {});
});
afterEach(() => {
  jest.restoreAllMocks();
  AppState.currentState = prior;
  applyContentPolicy({hydrated: true, localOnly: false});
});

it('takes an offline link from an empty welcome screen through explicit approval into a real thread', async () => {
  expect(threadHubStore.user.provider).toBe('anonymous');
  const fetchSpy = jest
    .spyOn(global, 'fetch')
    .mockRejectedValue(Error('offline'));
  const client = jest.spyOn(composioStore, 'getClient');
  const welcome = render(<Onboarding1Screen />, options);
  expect(
    welcome.queryByText(/GitHub|Composio|Product Hunt|OpenAI|Notion|MCP/),
  ).toBeNull();
  const link = 'https://example.org/tide-pools?season=winter#habitats';
  fireEvent.changeText(welcome.getByTestId('first-knot'), link);
  fireEvent.press(welcome.getByText('Review knot'));
  expect(await welcome.findByText('Link · example.org')).toBeTruthy();
  expect(welcome.getByText('Save to #inbox')).toBeTruthy();
  expect(interests.data.notes).toHaveLength(0);
  fireEvent.press(welcome.getByText('Back to edit'));
  expect(welcome.getByTestId('first-knot').props.value).toBe(link);
  fireEvent.press(welcome.getByText('Review knot'));
  fireEvent.changeText(await welcome.findByLabelText('Thread'), 'oceans');
  const expected = link + '\n#oceans';
  expect(welcome.getByText(expected)).toBeTruthy();
  expect(uiStore.completeOnboarding).not.toHaveBeenCalled();
  expect(interests.data.notes).toHaveLength(0);
  await act(async () => fireEvent.press(welcome.getByText('Save to #oceans')));
  expect(uiStore.completeOnboarding).toHaveBeenCalledWith(
    expect.objectContaining({modelId: null}),
  );
  expect(
    JSON.parse((await AsyncStorage.getItem('thread.feed.v1'))!).notes,
  ).toEqual([expect.objectContaining({text: expected})]);
  welcome.unmount();
  const home = render(<KnowledgeMap>{null}</KnowledgeMap>, options);
  fireEvent.press(home.getByLabelText('#oceans, 1 knot'));
  expect(home.getByText(expected)).toBeTruthy();
  expect(client).not.toHaveBeenCalled();
  expect(fetchSpy).not.toHaveBeenCalled();
});

it('previews, discards and trims a picked text file before adding it to a known thread', async () => {
  const original = {
    id: 'source',
    text: 'Trees in spring #woodland',
    updated: 1,
  };
  await interests.update({notes: [original]});
  (pick as jest.Mock).mockResolvedValue([
    {
      name: 'Observations.txt',
      type: 'text/plain',
      size: 55,
      uri: 'content://local/secret-folder/document',
    },
  ]);
  const copy = jest.spyOn(fileCopy, 'copyFileBounded').mockResolvedValue(55);
  (fs.exists as jest.Mock).mockResolvedValue(false);
  (fs.readFile as jest.Mock).mockResolvedValue(
    'New leaves emerge.\nPrivate field notes.',
  );
  const page = render(<Onboarding1Screen />, options);
  await act(async () => fireEvent.press(page.getByText('Choose a file')));
  expect(await page.findByText('File · Observations.txt')).toBeTruthy();
  expect(copy).toHaveBeenCalledWith(
    'content://local/secret-folder/document',
    expect.any(String),
    10485760,
    expect.any(String),
    expect.anything(),
  );
  expect(fs.unlink).toHaveBeenCalledWith(
    expect.stringContaining('/documents/attachment-'),
  );
  fireEvent.press(page.getByText('Discard preview'));
  expect(interests.data.notes).toEqual([original]);
  fireEvent.press(page.getByText('Choose a file'));
  fireEvent.press(await page.findByText('Edit excerpt'));
  fireEvent.changeText(page.getByLabelText('Excerpt'), 'New leaves emerge.');
  fireEvent.press(page.getByText('#woodland'));
  const text = 'File · Observations.txt\nNew leaves emerge.\n#woodland';
  expect(page.getByText(text)).toBeTruthy();
  expect(interests.data.notes).toEqual([original]);
  await act(async () => fireEvent.press(page.getByText('Save to #woodland')));
  expect(interests.data.notes.map(n => n.text)).toEqual([text, original.text]);
});

it('quietly cancels a picker without creating anything', async () => {
  (pick as jest.Mock).mockRejectedValueOnce({code: 'OPERATION_CANCELED'});
  const page = render(<Onboarding1Screen />, options);
  await act(async () => fireEvent.press(page.getByText('Choose a file')));
  expect(page.queryByRole('alert')).toBeNull();
  expect(interests.data.notes).toEqual([]);
  expect(uiStore.completeOnboarding).not.toHaveBeenCalled();
});

it('keeps a pasted thought local with networking allowed, and never saves it twice', async () => {
  applyContentPolicy({hydrated: true, localOnly: false});
  const fetchSpy = jest
    .spyOn(global, 'fetch')
    .mockRejectedValue(Error('unexpected request'));
  const page = render(<Onboarding1Screen />, options);
  const thought = 'Tides follow the pull of the moon.';
  fireEvent.changeText(page.getByTestId('first-knot'), thought);
  await act(async () => fireEvent.press(page.getByText('Review knot')));
  expect(page.getByText('Your text')).toBeTruthy();
  fireEvent.changeText(page.getByLabelText('Thread'), 'night sky');
  expect(page.getByText('Save knot')).toBeDisabled();
  fireEvent.changeText(page.getByLabelText('Thread'), 'sky');
  expect(interests.data.notes).toHaveLength(0);
  const save = page.getByText('Save to #sky');
  await act(async () => {
    fireEvent.press(save);
    fireEvent.press(save);
  });
  expect(interests.data.notes.map(n => n.text)).toEqual([thought + '\n#sky']);
  expect(fetchSpy).not.toHaveBeenCalled();
});

it('highlights only threads containing the confirmed knot, including with motion off', async () => {
  await interests.capture('First note #sky', 'older');
  await interests.capture('Tide pools #oceans #wildlife', 'new');
  const map = (id?: string) => (
    <KnowledgeMap motion={false} newKnot={id}>
      {null}
    </KnowledgeMap>
  );
  const page = render(map(), options);
  expect(page.queryByHintText('Includes your new knot')).toBeNull();
  page.rerender(map('new'));
  expect(page.getAllByHintText('Includes your new knot')).toHaveLength(2);
  expect(
    page.getByLabelText('#sky, 1 knot').props.accessibilityHint,
  ).toBeUndefined();
  expect(page.queryByTestId('knot-pulse')).toBeNull();
  page.rerender(map());
  expect(page.queryByHintText('Includes your new knot')).toBeNull();
});

it('animates just the matching strands and skips motion with system reduced motion', () => {
  const sky = () => (
    <ThreadSky mode="dark" count={3} lit={[true, false, true]} pulse="new" />
  );
  jest.mocked(useReducedMotion).mockReturnValue(false);
  const page = render(sky(), options);
  expect(
    page.getAllByTestId('knot-pulse', {includeHiddenElements: true}),
  ).toHaveLength(2);
  try {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    page.rerender(sky());
    expect(
      page.queryByTestId('knot-pulse', {includeHiddenElements: true}),
    ).toBeNull();
  } finally {
    jest.mocked(useReducedMotion).mockReturnValue(false);
  }
});
