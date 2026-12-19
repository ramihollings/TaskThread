import React from 'react';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {WorkspaceHomeScreen} from '../../screens/WorkspaceHome';
import {ExploreScreen} from '../../screens/ExploreScreen';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate}),
}));

describe('workspace hubs', () => {
  beforeEach(() => mockNavigate.mockClear());

  it('opens the existing routines and memories instead of leaving registered features hidden', () => {
    const view = render(<WorkspaceHomeScreen />);
    expect(view.queryByTestId('workspace-link-Routines')).toBeNull();
    fireEvent.press(view.getByText('Project tools'));
    fireEvent.press(view.getByTestId('workspace-link-Routines'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Routines');
    fireEvent.press(view.getByTestId('workspace-link-Memories'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Memories');
    expect(view.queryByTestId('workspace-link-PhoneAgent')).toBeNull();
  });

  it('groups specialist tools in Explore, separate from account sync', () => {
    const view = render(<ExploreScreen />);
    expect(view.queryByText('Benchmarks')).toBeNull();
    fireEvent.press(view.getByText('Chat & assistant tools'));
    fireEvent.press(view.getByText('Assistant styles'));
    expect(mockNavigate).toHaveBeenLastCalledWith(
      'Pals (experimental)',
      undefined,
    );
    fireEvent.press(view.getByText('Benchmarks'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Benchmark', undefined);
    expect(view.getByText('Account & sync')).toBeTruthy();
  });
});

it('keeps document and audio tools accessible from Projects', async () => {
  const view = render(<WorkspaceHomeScreen />);
  fireEvent.press(view.getByText('Files'));
  fireEvent.press(await view.findByText('Manage documents'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Documents');
  fireEvent.press(view.getByText('Media'));
  fireEvent.press(await view.findByText('Record or import audio'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Capture');
});
it('captures and searches tagged notes in the notebook', async () => {
  const view = render(<WorkspaceHomeScreen />);
  fireEvent.press(view.getByText('Notebook'));
  const input = await view.findByLabelText('Note or link');
  fireEvent.changeText(input, 'Garden notes #basil');
  await waitFor(() => expect(view.getByText('Review knot')).toBeEnabled());
  await act(async () => fireEvent.press(view.getByText('Review knot')));
  await act(async () => fireEvent.press(view.getByText('Save to #basil')));
  await waitFor(() => expect(view.queryByText('Review your knot')).toBeNull());
  expect(await view.findByText('Garden notes #basil')).toBeTruthy();
  fireEvent.changeText(
    view.getByPlaceholderText('Search notes, #tags, stories and titles'),
    '#unrelated',
  );
  expect(view.queryByText('Garden notes #basil')).toBeNull();
});
