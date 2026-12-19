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
  expect(view.getByText('Notebook')).toBeTruthy();
  fireEvent.press(view.getByLabelText('Settings'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Settings');
  find('firebase');
  fireEvent.press(view.getByText('Account & sync'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Library', {
    section: 'account',
  });
  find('RSS');
  fireEvent.press(view.getByText('Feed'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Activity', {section: 'feed'});
  find('notes');
  fireEvent.press(view.getByText('Notebook'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Workspace', {
    section: 'notebook',
  });
  find('Hugging Face');
  fireEvent.press(view.getByText('Assistant settings'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Models', undefined);
  find('xxx');
  expect(view.getByText(/No matches/)).toBeTruthy();
  find('agreements');
  fireEvent.press(view.getByText('My agreements'));
  expect(view.getByText('Open device drafts')).toBeTruthy();
});

it('opens the reading inbox and finds it by source type, alongside the RSS feed', () => {
  const view = render(<ExploreScreen />, {withSafeArea: true});
  const search = view.getByLabelText('Find a feature or setting');
  expect(view.getByRole('header', {name: 'Capture & remember'})).toBeTruthy();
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
  expect(view.getByText('Feed')).toBeTruthy();
  fireEvent.changeText(search, 'mcp');
  expect(view.getByText('Connections')).toBeTruthy();
  expect(view.queryByText('Reading inbox')).toBeNull();
  fireEvent.press(view.getByRole('button', {name: 'Clear search'}));
  expect(search.props.value).toBe('');
  expect(view.getByText('Reading inbox')).toBeTruthy();
  expect(view.queryByLabelText('Clear search')).toBeNull();
});

it('keeps files, media and chat documents together behind one disclosure', () => {
  const view = render(<ExploreScreen />, {withSafeArea: true});
  expect(view.queryByText('Files')).toBeNull();
  fireEvent.press(view.getByText('Files & media'));
  fireEvent.press(view.getByText('Media'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Workspace', {
    section: 'media',
  });
  fireEvent.press(view.getByText('Files'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Workspace', {
    section: 'files',
  });
  fireEvent.press(view.getByText('Documents'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Documents', undefined);
  fireEvent.press(view.getByText('Files & media'));
  expect(view.queryByText('Media')).toBeNull();
});
