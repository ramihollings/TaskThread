import React from 'react';
import {AppState} from 'react-native';
import {act, fireEvent, render} from '@testing-library/react-native';
import {interests} from '../../../services/interests/store';
import {currentSource} from '../../../services/living';
import {KnowledgeMap} from '../KnowledgeMap';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate}),
}));
const previous = AppState.currentState;
const note = {id: 'raven', text: 'Ravens remember faces #birds', updated: 1};
const source = {name: 'Birds', url: 'https://example.org/feed'};
const story = {
  title: 'Ravens recognize faces',
  summary: 'Field study',
  source,
  url: 'https://example.org/study',
  date: 2,
  image: '',
};
beforeEach(async () => {
  AppState.currentState = 'active';
  await interests.load();
  await interests.update({
    notes: [note],
    saved: [],
    sources: [source],
    stories: [story],
    living: undefined,
  });
});
afterEach(() => {
  AppState.currentState = previous;
});
async function follow() {
  const page = render(<KnowledgeMap>{null}</KnowledgeMap>);
  fireEvent.press(page.getByLabelText('#birds, 1 knot'));
  fireEvent.press(page.getByText('Follow a question'));
  fireEvent.changeText(
    page.getByLabelText('Question to follow'),
    'How do ravens remember faces?',
  );
  await act(async () =>
    fireEvent.press(page.getByText('Follow on this device')),
  );
  expect(page.getByText('Compare sources')).toBeTruthy();
  fireEvent.press(page.getByText('Compare sources'));
  return page;
}
it('approves a visible comparison, routes only current evidence to chat and supports undo', async () => {
  const page = await follow();
  expect(interests.data.notes).toHaveLength(1);
  expect(page.getByText(/Shared words/)).toBeTruthy();
  await act(async () =>
    fireEvent.press(page.getByText('Save and replace earlier knot')),
  );
  expect(interests.data.notes).toHaveLength(2);
  expect(page.queryByText('Compare sources')).toBeNull();
  expect(currentSource(interests.data.living, 'Note:raven')).toBe(false);
  fireEvent.press(page.getByText('Ask about these knots'));
  expect(page.getAllByRole('checkbox')).toHaveLength(1);
  fireEvent.press(page.getByText('Back to knots'));
  fireEvent.press(page.getByText('Timeline'));
  await act(async () => fireEvent.press(page.getByText('Undo last review')));
  expect(currentSource(interests.data.living, 'Note:raven')).toBe(true);
  expect(
    currentSource(interests.data.living, 'Note:' + interests.data.notes[0].id),
  ).toBe(false);
});
it('never swaps a reviewed passage while a refreshed source arrives', async () => {
  const page = await follow();
  await act(async () =>
    interests.update({stories: [{...story, summary: 'Newer information'}]}),
  );
  expect(page.queryByText('Save as context')).toBeNull();
  expect(page.getByText(/This match changed/)).toBeTruthy();
});
it('reviews local evidence without feeds and requires confirmation before superseding another knot', async () => {
  const replacement = {
    id: 'alt',
    text: 'Additional evidence about faces #birds',
    updated: 5,
  };
  await act(async () =>
    interests.update({notes: [note, replacement], stories: [], sources: []}),
  );
  const page = render(<KnowledgeMap>{null}</KnowledgeMap>);
  fireEvent.press(page.getByLabelText('#birds, 2 knots'));
  fireEvent.press(page.getByText('Review evidence'));
  fireEvent.press(page.getAllByText(note.text)[0]);
  fireEvent.press(page.getAllByText(replacement.text)[0]);
  expect(interests.data.living?.history.length ?? 0).toBe(0);
  await act(async () => fireEvent.press(page.getByText('Confirm replacement')));
  expect(currentSource(interests.data.living, 'Note:raven')).toBe(false);
  fireEvent.press(page.getByText('Earlier · 1'));
  expect(page.getByText(note.text)).toBeTruthy();
  expect(page.queryByText('Ask about these knots')).toBeNull();
  fireEvent.press(page.getByText('Timeline'));
  await act(async () => fireEvent.press(page.getByText('Undo last review')));
  expect(currentSource(interests.data.living, 'Note:raven')).toBe(true);
});

it('opens an exact digest excerpt at its original knot and hides the digest by default', async () => {
  const other = {
    id: 'c',
    text: 'Ravens notice familiar faces #birds',
    updated: 2,
  };
  await act(async () =>
    interests.update({notes: [note, other], stories: [], sources: []}),
  );
  const page = render(<KnowledgeMap>{null}</KnowledgeMap>);
  fireEvent.press(page.getByLabelText('#birds, 2 knots'));
  expect(page.queryByText(/Across sources/)).toBeNull();
  fireEvent.press(page.getByText('What I’ve saved'));
  expect(page.getByText(/ravens \(2\)/)).toBeTruthy();
  fireEvent.press(page.getByText('“Ravens notice familiar faces”'));
  expect(mockNavigate).toHaveBeenCalledWith('Workspace', {
    section: 'notebook',
    reviewId: 'c',
    reviewKind: 'Note',
  });
});

it('finds followed questions and explains why a muted source has no matches', async () => {
  const page = await follow();
  fireEvent.press(page.getByText('All threads'));
  fireEvent.press(page.getByText('Following · 1'));
  const search = page.getByLabelText('Find a question');
  fireEvent.changeText(search, 'moss');
  expect(page.getByText('No matching questions.')).toBeTruthy();
  expect(page.queryByText('Ask about these knots')).toBeNull();
  fireEvent.changeText(search, 'FACES');
  fireEvent.press(page.getByText('How do ravens remember faces?'));
  expect(page.getByText('Compare sources')).toBeTruthy();
  await act(async () => interests.update({mutedFeeds: [source.url]}));
  expect(page.getByText(/All feeds are muted/)).toBeTruthy();
  expect(page.queryByText('Compare sources')).toBeNull();
  await act(async () => interests.update({mutedFeeds: []}));
  expect(page.getByText('Compare sources')).toBeTruthy();
});
