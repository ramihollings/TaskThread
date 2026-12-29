import React from 'react';
import {fireEvent, render} from '../../../jest/test-utils';
import {ExploreScreen} from '../ExploreScreen';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate}),
}));

it('shows just three destinations and keeps technical tools in one sheet', () => {
  const view = render(<ExploreScreen />, {withSafeArea: true});
  expect(
    view.getAllByRole('button').map(button => button.props.accessibilityLabel),
  ).toEqual(['Settings', 'Memories', 'Tools']);
  expect(view.queryByText('Benchmarks')).toBeNull();
  fireEvent.press(view.getByLabelText('Tools'));
  for (const label of [
    'Skills',
    'Assistant styles',
    'Patterns',
    'Routines',
    'Benchmarks',
  ])
    expect(view.getByLabelText(label)).toBeTruthy();
  fireEvent.press(view.getByTestId('sheet-close-button'));
  expect(view.queryByLabelText('Skills')).toBeNull();
  fireEvent.changeText(
    view.getByLabelText('Find a feature or setting'),
    'skills',
  );
  fireEvent.press(view.getByLabelText('Skills'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Skills');
  expect(view.queryByLabelText('Tools')).toBeNull();
});

it('opens the matching settings section or avatar directly from a search', () => {
  const view = render(<ExploreScreen />, {withSafeArea: true});
  for (const [query, label, target, section] of [
    ['dark mode', 'Appearance & voice', 'Settings', 'appearance'],
    ['encrypted backup', 'Data & privacy', 'Settings', 'privacy'],
    ['offline', 'Data & privacy', 'Settings', 'privacy'],
    ['gpu', 'Advanced', 'Settings', 'advanced'],
    ['avatar settings', 'Personalize avatar', 'Thread', 'avatar'],
    ['', 'Settings', 'Settings', 'home'],
  ]) {
    fireEvent.changeText(
      view.getByLabelText('Find a feature or setting'),
      query,
    );
    fireEvent.press(view.getByLabelText(label));
    expect(mockNavigate).toHaveBeenLastCalledWith(target, {section});
  }
});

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
  expect(mockNavigate).toHaveBeenLastCalledWith('Settings', {section: 'home'});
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
  for (const term of [
    'openai',
    'xai',
    'api key',
    'providers',
    'Hugging Face',
  ]) {
    find(term);
    expect(view.getByLabelText('Assistant settings')).toBeTruthy();
    expect(view.queryByLabelText('Advanced')).toBeNull();
  }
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

  for (const phrase of ['newsletter', 'pdf', 'web articles', 'RSS']) {
    fireEvent.changeText(search, phrase);
    expect(view.getByText('Reading inbox')).toBeTruthy();
  }
  expect(view.queryByText('Feed')).toBeNull();
  fireEvent.changeText(search, 'Email login');
  fireEvent.press(view.getByText('Mail'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Activity', {section: 'email'});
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
