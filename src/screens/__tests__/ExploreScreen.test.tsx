import React from 'react';
import {fireEvent, render} from '../../../jest/test-utils';
import {ExploreScreen} from '../ExploreScreen';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate}),
}));

it('links to specific tools and keeps account sync separate from model setup', () => {
  const view = render(<ExploreScreen />, {withSafeArea: true});
  const find = (term: string) =>
    fireEvent.changeText(
      view.getByLabelText('Find a feature or setting'),
      term,
    );
  expect(view.queryByText('Try a sample review')).toBeNull();
  expect(view.queryByText('Notebook')).toBeNull();
  fireEvent.press(view.getByLabelText('Settings'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Settings');
  find('firebase');
  fireEvent.press(view.getByText('Account & sync'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Library', {
    section: 'account',
  });
  find('RSS');
  fireEvent.press(view.getByText('Reading inbox'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Activity', {section: 'inbox'});
  find('notes');
  fireEvent.press(view.getByText('Notebook'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Workspace', {
    section: 'notebook',
  });
  find('Hugging Face');
  fireEvent.press(view.getByText('Assistant settings'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Models');
  find('xxx');
  expect(view.getByText(/No matches/)).toBeTruthy();
  find('agreements');
  fireEvent.press(view.getByText('Projects'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Workspace', {
    section: 'overview',
  });
});

it('opens the reading inbox and finds it by source type, without another feed menu', () => {
  const view = render(<ExploreScreen />, {withSafeArea: true});
  const search = view.getByLabelText('Find a feature or setting');
  expect(view.queryByText('Reading inbox')).toBeNull();
  fireEvent.changeText(search, 'rss');
  fireEvent.press(view.getByRole('button', {name: 'Reading inbox'}));
  expect(mockNavigate).toHaveBeenLastCalledWith('Activity', {section: 'inbox'});

  for (const phrase of [
    'newsletter',
    'pdf',
    'Email login',
    'web articles',
    'RSS',
  ]) {
    fireEvent.changeText(search, phrase);
    expect(view.getByText('Reading inbox')).toBeTruthy();
  }
  expect(view.queryByText('Feed')).toBeNull();
  fireEvent.changeText(search, 'mcp');
  fireEvent.press(view.getByText('Connections'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Activity', {
    section: 'connections',
  });
  expect(view.queryByText('Reading inbox')).toBeNull();
  fireEvent.press(view.getByRole('button', {name: 'Clear search'}));
  expect(search.props.value).toBe('');
  expect(view.queryByText('Reading inbox')).toBeNull();
  expect(view.queryByLabelText('Clear search')).toBeNull();
});
it('locates Library sections on explicit search only', () => {
  const view = render(<ExploreScreen />, {withSafeArea: true});
  const search = view.getByLabelText('Find a feature or setting');
  expect(view.queryByText('Files')).toBeNull();
  fireEvent.changeText(search, 'media');
  fireEvent.press(view.getByText('Media'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Workspace', {
    section: 'media',
  });
  fireEvent.changeText(search, 'documents');
  fireEvent.press(view.getByText('Files'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Workspace', {
    section: 'files',
  });
});
