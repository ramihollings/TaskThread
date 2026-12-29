import React from 'react';
import {Alert, Platform} from 'react-native';
import {fireEvent, render} from '@testing-library/react-native';
import {workspaceSyncStore as sync} from '../../../store/WorkspaceSyncStore';
import {WorkspaceSyncPanel} from '../WorkspaceSyncPanel';

jest.mock('../../../store/ThreadHubStore', () => ({
  threadHubStore: {user: {provider: 'password', uid: 'one'}},
}));
jest.mock('../../../store/WorkspaceSyncStore', () => ({
  workspaceSyncStore: {ready: true, enabled: false, toggle: jest.fn()},
}));
const platform = Platform.OS;
beforeEach(() => {
  Object.defineProperty(Platform, 'OS', {configurable: true, value: 'android'});
  jest.clearAllMocks();
});
afterEach(() => {
  jest.restoreAllMocks();
  Object.defineProperty(Platform, 'OS', {configurable: true, value: platform});
});
it('offers the limited sync scope without enabling workspace sync and requires explicit confirmation', () => {
  const dialog = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = render(<WorkspaceSyncPanel />);
  fireEvent.press(view.getByText('Sync only Notebook and feed'));
  expect(sync.toggle).not.toHaveBeenCalled();
  const [, description, buttons] = dialog.mock.calls[0];
  expect(description).toMatch(/not end-to-end encrypted/);
  expect(description).toMatch(/Workspace sync stays off/);
  buttons?.find(button => button.text === 'Enable')?.onPress?.();
  expect(sync.toggle).toHaveBeenCalledWith('one', true, 'notebook');
});

it('hides broader sync until requested and never opts in while browsing', () => {
  const dialog = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = render(<WorkspaceSyncPanel />);
  expect(view.queryByText('Enable workspace sync')).toBeNull();
  fireEvent.press(view.getByText('Other sync options'));
  fireEvent.press(view.getByText('Enable workspace sync'));
  expect(dialog.mock.calls[0][1]).toContain('not end-to-end encrypted');
  expect(sync.toggle).not.toHaveBeenCalled();
  fireEvent.press(view.getByText('Hide other sync options'));
  expect(view.queryByText('Enable workspace sync')).toBeNull();
});
