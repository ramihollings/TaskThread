import React from 'react';
import {Alert, Platform} from 'react-native';
import {runInAction} from 'mobx';
import {act, fireEvent, render} from '../../../jest/test-utils';
import {personalCloud} from '../../store/PersonalCloudStore';
import {applyContentPolicy} from '../../services/privacy/contentPolicy';
import {PersonalCloud} from '../PersonalCloud';
import {ReviewChanges} from '../../services/cloud/notebook';

jest.mock('../../config/distribution', () => ({standalone: true}));
jest.mock('../../specs/NativeKnowledgeVault', () => ({
  __esModule: true,
  default: {cloudRead: jest.fn()},
}));
const os = Object.getOwnPropertyDescriptor(Platform, 'OS')!;
const version = Object.getOwnPropertyDescriptor(Platform, 'Version')!;
beforeEach(() => {
  Object.defineProperty(Platform, 'OS', {configurable: true, value: 'android'});
  Object.defineProperty(Platform, 'Version', {configurable: true, value: 26});
  applyContentPolicy({hydrated: true, localOnly: false});
  runInAction(() => {
    personalCloud.ready = true;
    personalCloud.host = '';
    personalCloud.enabled = false;
    personalCloud.review = null;
  });
});
afterEach(() => {
  Object.defineProperty(Platform, 'OS', os);
  Object.defineProperty(Platform, 'Version', version);
  jest.restoreAllMocks();
});
it('asks before linking a folder and clears credentials if local-only mode is selected', () => {
  const prompt = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const screen = render(<PersonalCloud />, {
    withBottomSheetProvider: true,
    withSafeArea: true,
  });
  fireEvent.press(screen.getByLabelText('Cloud sync'));
  const type = (name: string, value: string) =>
    fireEvent.changeText(screen.getByLabelText(name), value);
  type('HTTPS WebDAV folder', 'https://example.org/dav/');
  type('Username', 'test');
  type('App password', 'only-a-test');
  type('Passphrase · 12–256 characters', 'fake encryption phrase');
  type('Confirm passphrase', 'does not match');
  fireEvent.press(screen.getByText('Connect storage'));
  expect(prompt).not.toHaveBeenCalled();
  type('Confirm passphrase', 'fake encryption phrase');
  fireEvent.press(screen.getByText('Connect storage'));
  expect(prompt).toHaveBeenCalledWith(
    'Sync with example.org?',
    expect.stringContaining('deletions'),
    expect.any(Array),
  );
  expect(personalCloud.enabled).toBe(false);
  act(() => applyContentPolicy({hydrated: true, localOnly: true}));
  expect(screen.queryByLabelText('App password')).toBeNull();
  act(() => applyContentPolicy({hydrated: true, localOnly: false}));
  expect(screen.getByLabelText('App password').props.value).toBe('');
});
it('shows both sides before offering conflict resolution', () => {
  runInAction(() => {
    personalCloud.host = 'example.org';
    personalCloud.enabled = true;
    personalCloud.review = new ReviewChanges('token', 1, [
      {phone: 'Revised idea', cloud: 'Deleted'},
    ]);
  });
  const screen = render(<PersonalCloud />, {
    withBottomSheetProvider: true,
    withSafeArea: true,
  });
  fireEvent.press(screen.getByLabelText('Cloud sync'));
  expect(screen.getByText(/Revised idea/)).toBeTruthy();
  expect(screen.getByText(/Deleted/)).toBeTruthy();
  expect(screen.queryByText('Sync now')).toBeNull();
});
