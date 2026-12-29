import React from 'react';
import {AppState} from 'react-native';
import {act, fireEvent, render} from '@testing-library/react-native';
import {interests} from '../../../services/interests/store';
import {deepLinkStore} from '../../../store/DeepLinkStore';
import {KnowledgeMap} from '../KnowledgeMap';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate}),
}));
const previous = AppState.currentState;
const text = 'Ravens remember faces #memory #birds';
const notes = [
  {text, id: 'raven', updated: 6},
  {text: 'Swifts sleep in flight #birds', id: 'swift', updated: 4},
];
beforeEach(async () => {
  AppState.currentState = 'active';
  mockNavigate.mockClear();
  await interests.load();
  await interests.update({notes, saved: []});
});
afterEach(() => {
  deepLinkStore.clearPendingMessage();
  AppState.currentState = previous;
});
it('follows the same knot into another thread and opens the original', () => {
  const view = render(<KnowledgeMap>{null}</KnowledgeMap>);
  expect(view.getByText('2 knots  ·  2 threads')).toBeTruthy();
  fireEvent.press(view.getByLabelText('#memory, 1 knot'));
  expect(view.getByText(text)).toBeTruthy();
  expect(view.queryByText(notes[1].text)).toBeNull();
  fireEvent.press(view.getByRole('button', {name: 'Follow #birds'}));
  expect(view.getByText(notes[1].text)).toBeTruthy();
  fireEvent.press(view.getByText(text));
  expect(mockNavigate).toHaveBeenCalledWith('Workspace', {
    section: 'notebook',
    reviewId: 'raven',
    reviewKind: 'Note',
  });
});
it('clears content when the last source disappears', async () => {
  const view = render(<KnowledgeMap>{null}</KnowledgeMap>);
  fireEvent.press(view.getByLabelText('#memory, 1 knot'));
  await act(async () => interests.update({notes: []}));
  expect(view.queryByText(text)).toBeNull();
  expect(view.queryByText('#memory')).toBeNull();
  expect(view.getByText('What are you curious about?')).toBeTruthy();
});
it('only places the chosen text in an editable draft, preserving unresolved flags', () => {
  const page = render(<KnowledgeMap>{null}</KnowledgeMap>);
  fireEvent.press(page.getByLabelText('#birds, 2 knots'));
  fireEvent.press(page.getByText('Ask about these knots'));
  expect(page.getByText('Review in Chat (0)')).toBeDisabled();
  fireEvent.press(page.getByRole('checkbox', {name: /Ravens/}));
  fireEvent.press(page.getByRole('switch'));
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(deepLinkStore.pendingMessage).toBeFalsy();
  fireEvent.press(page.getByText('Review in Chat (1)'));
  expect(mockNavigate).toHaveBeenCalledWith('Chat');
  expect(deepLinkStore.pendingMessage).toContain(text);
  expect(deepLinkStore.pendingMessage).toContain('"needsReview":true');
  expect(deepLinkStore.pendingMessage).not.toContain('Swifts');
});
it('forgets selections after a source edit', async () => {
  const page = render(<KnowledgeMap>{null}</KnowledgeMap>);
  fireEvent.press(page.getByLabelText('#birds, 2 knots'));
  fireEvent.press(page.getByText('Ask about these knots'));
  fireEvent.press(page.getByRole('checkbox', {name: /Ravens/}));
  await act(async () =>
    interests.update({notes: [{...notes[0], text: 'Edited #birds'}]}),
  );
  expect(page.getByText('Review in Chat (0)')).toBeDisabled();
  expect(page.queryByText(text)).toBeNull();
});

it('keeps a pin ahead of newer topics locally and drops it with its last source', async () => {
  const page = render(<KnowledgeMap>{null}</KnowledgeMap>);
  fireEvent.press(page.getByLabelText('#memory, 1 knot'));
  await act(async () => fireEvent.press(page.getByLabelText('Pin to Home')));
  expect(interests.data.homePins).toEqual(['#memory']);
  expect(interests.snapshot()).not.toHaveProperty('homePins');
  await act(async () =>
    interests.update({
      notes: [
        ...notes,
        {text: 'New #sky #waves #sand #water', id: 'sea', updated: 11},
      ],
    }),
  );
  page.unmount();
  const view = render(<KnowledgeMap>{null}</KnowledgeMap>);
  expect(view.getByHintText('Pinned to Home').props.accessibilityLabel).toBe(
    '#memory, 1 knot',
  );
  await act(async () => interests.update({notes: [notes[1]]}));
  expect(interests.data.homePins).toBeUndefined();
  expect(view.queryByHintText('Pinned to Home')).toBeNull();
});

it('asks which pin to replace and allows removing it without changing saved knots', async () => {
  const original = [
    {text: 'Outside #land #sea #air #fire #sun', id: '1', updated: 42},
  ];
  const homePins = ['#land', '#sea', '#air', '#fire'];
  await interests.update({notes: original, homePins});
  const page = render(<KnowledgeMap>{null}</KnowledgeMap>);
  fireEvent.press(page.getByTestId('knowledge-map-all'));
  fireEvent.press(page.getByLabelText('#sun, 1 knot'));
  fireEvent.press(page.getByLabelText('Pin to Home'));
  expect(interests.data.homePins).toEqual(homePins);
  fireEvent.press(page.getByLabelText('Cancel replacement'));
  expect(page.queryByLabelText('Replace #sea')).toBeNull();
  fireEvent.press(page.getByLabelText('Pin to Home'));
  await act(async () => fireEvent.press(page.getByLabelText('Replace #sea')));
  expect(interests.data.homePins).toEqual(['#land', '#sun', '#air', '#fire']);
  await act(async () =>
    fireEvent.press(page.getByLabelText('Unpin from Home')),
  );
  expect(interests.data.homePins).toEqual(['#land', '#air', '#fire']);
  expect(interests.data.notes).toEqual(original);
});

it('linked view shows only multi-topic knots and limits chat review to that selection', () => {
  const page = render(<KnowledgeMap>{null}</KnowledgeMap>);
  fireEvent.press(page.getByTestId('knowledge-map-all'));
  fireEvent.press(page.getByText('Linked · 1'));
  expect(page.getByText(text)).toBeTruthy();
  expect(page.queryByText(notes[1].text)).toBeNull();
  fireEvent.press(page.getByText('Ask about these knots'));
  expect(page.getAllByRole('checkbox')).toHaveLength(1);
  fireEvent.press(page.getByText('Back to knots'));
  fireEvent.press(page.getByLabelText('Follow #birds'));
  expect(page.getByText(notes[1].text)).toBeTruthy();
});
