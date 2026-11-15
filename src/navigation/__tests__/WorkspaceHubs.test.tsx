import React from 'react';
import {fireEvent, render} from '@testing-library/react-native';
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
    fireEvent.press(view.getByTestId('workspace-link-Routines'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Routines');
    fireEvent.press(view.getByTestId('workspace-link-Memories'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Memories');
    expect(view.queryByTestId('workspace-link-PhoneAgent')).toBeNull();
  });

  it('routes assistants, models and benchmarks to their existing feature screens', () => {
    const view = render(<LibraryHomeScreen />);
    fireEvent.press(view.getByTestId('library-link-Pals (experimental)'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Pals (experimental)');
    fireEvent.press(view.getByTestId('library-link-Models'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Models');
    fireEvent.press(view.getByTestId('library-link-Benchmark'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Benchmark');
    fireEvent.press(view.getByTestId('library-link-Settings'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Settings');
  });
});
