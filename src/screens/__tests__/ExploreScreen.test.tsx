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
