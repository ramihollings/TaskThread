import React from 'react';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {WorkspaceHomeScreen} from '../../screens/WorkspaceHome';
import {ThreadHomeScreen} from '../../screens/ThreadHome/ThreadHomeScreen';
import {AppNavigationShell} from '../AppNavigationShell';
import {ExploreScreen} from '../../screens/ExploreScreen';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate, openDrawer: jest.fn()}),
}));

describe('workspace hubs', () => {
  beforeEach(() => mockNavigate.mockClear());

  it('keeps tools out of the saved library and gives each one place in More', () => {
    const library = render(<WorkspaceHomeScreen />);
    fireEvent.press(library.getByText('Projects'));
    expect(library.queryByText('Project tools')).toBeNull();
    expect(library.queryByText('Routines')).toBeNull();
    fireEvent.press(library.getByText('Agreements'));
    expect(library.getByText('Open device drafts')).toBeTruthy();
    library.unmount();
    const view = render(<ExploreScreen />);
    for (const [title, route] of [
      ['Routines', 'Routines'],
      ['Memories', 'Memories'],
      ['Assistant styles', 'Pals (experimental)'],
      ['Benchmarks', 'Benchmark'],
    ]) {
      if (title !== 'Memories') fireEvent.press(view.getByLabelText('Tools'));
      fireEvent.press(view.getByText(title));
      expect(mockNavigate).toHaveBeenLastCalledWith(route);
    }
    expect(view.queryByText('Phone agent')).toBeNull();
    expect(view.queryByText('Account & sync')).toBeNull();
  });
});

it('manages files in the Library and opens voice capture from the dock', async () => {
  const view = render(<WorkspaceHomeScreen />);
  fireEvent.press(view.getByText('Files'));
  fireEvent.press(await view.findByText('Manage documents'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Documents');
  fireEvent.press(view.getByText('Media'));
  expect(view.queryByText('Record or import audio')).toBeNull();
  view.unmount();
  const home = render(
    <AppNavigationShell routeName="Workspace" onNavigate={mockNavigate}>
      <WorkspaceHomeScreen />
    </AppNavigationShell>,
  );
  fireEvent.press(home.getByTestId('add-to-thread'));
  fireEvent.press(home.getByTestId('add-voice'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Capture');
});
it('captures a tagged note on Home and finds it in Library without a duplicate composer', async () => {
  const home = render(<ThreadHomeScreen />);
  const input = home.getByTestId('home-draft');
  fireEvent.changeText(input, 'Garden notes #basil');
  await waitFor(() => expect(home.getByText('Review knot')).toBeEnabled());
  await act(async () => fireEvent.press(home.getByText('Review knot')));
  await act(async () => fireEvent.press(home.getByText('Save to #basil')));
  await waitFor(() => expect(home.queryByText('Review your knot')).toBeNull());
  home.unmount();
  const view = render(<WorkspaceHomeScreen />);
  expect(view.queryByLabelText('Note or link')).toBeNull();
  expect(await view.findByText('Garden notes #basil')).toBeTruthy();
  fireEvent.changeText(
    view.getByPlaceholderText('Search notes, #tags, stories and titles'),
    '#unrelated',
  );
  expect(view.queryByText('Garden notes #basil')).toBeNull();
});
