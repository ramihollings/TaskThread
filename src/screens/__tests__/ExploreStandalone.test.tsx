import React from 'react';
import {fireEvent, render} from '../../../jest/test-utils';
import {ExploreScreen} from '../ExploreScreen';

const mockNavigate = jest.fn();
jest.mock('../../config/distribution', () => ({
  ...jest.requireActual('../../config/distribution'),
  standalone: true,
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate}),
}));

it('keeps unavailable account screens out of standalone search', () => {
  const view = render(<ExploreScreen />, {withSafeArea: true});
  const search = view.getByLabelText('Find a feature or setting');
  fireEvent.changeText(search, 'sync');
  expect(view.queryByLabelText('Account & sync')).toBeNull();
  fireEvent.press(view.getByLabelText('Data & privacy'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Settings', {
    section: 'privacy',
  });
  fireEvent.changeText(search, 'firebase');
  expect(view.queryByLabelText('Account & sync')).toBeNull();
});
