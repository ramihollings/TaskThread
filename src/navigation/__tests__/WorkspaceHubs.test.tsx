import React from 'react';
import {fireEvent, render, waitFor} from '@testing-library/react-native';
import {WorkspaceHomeScreen} from '../../screens/WorkspaceHome';
import {LibraryHomeScreen} from '../../screens/LibraryHome';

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

  it('keeps specialist tools in one closed group and model management in Settings', () => {
    const view = render(<LibraryHomeScreen />);
    expect(view.queryByTestId('library-link-Benchmark')).toBeNull();
    fireEvent.press(view.getByText('Assistant tools'));
    fireEvent.press(view.getByTestId('library-link-Pals (experimental)'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Pals (experimental)');
    expect(view.queryByTestId('library-link-Models')).toBeNull();
    fireEvent.press(view.getByTestId('library-link-Benchmark'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Benchmark');
    expect(view.queryByTestId('library-link-Settings')).toBeNull();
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
  await waitFor(() => expect(view.getByText('Save note')).toBeEnabled());
  fireEvent.press(view.getByText('Save note'));
  expect(await view.findByText('Garden notes #basil')).toBeTruthy();
  fireEvent.changeText(
    view.getByPlaceholderText('Search notes, #tags, stories and titles'),
    '#unrelated',
  );
  expect(view.queryByText('Garden notes #basil')).toBeNull();
});
