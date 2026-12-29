import React from 'react';
import {Alert, Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {act, fireEvent, render} from '@testing-library/react-native';
import {KnowledgeBackup} from '../KnowledgeBackup';
import {
  saveArchive,
  openArchive,
  restoreArchive,
} from '../../services/vault/backup';
import {workspaceSyncStore as sync} from '../../store/WorkspaceSyncStore';

jest.mock('../../services/vault/rows', () => ({indexed: true}));
jest.mock('../../config/distribution', () => ({standalone: false}));
jest.mock('../../store/WorkspaceSyncStore', () => ({
  workspaceSyncStore: {ready: true, enabled: false, busy: false},
}));
jest.mock('../../services/vault/backup', () => ({
  saveArchive: jest.fn(),
  openArchive: jest.fn(async () => ({
    saved: [{}, {}],
    notes: [{text: 'private note'}, {}],
    reading: {copies: []},
  })),
  restoreArchive: jest.fn(async (_data, allowed) => {
    if (!allowed()) throw Error('Disable sync first');
  }),
}));

const os = Object.getOwnPropertyDescriptor(Platform, 'OS')!;
const version = Object.getOwnPropertyDescriptor(Platform, 'Version')!;
beforeEach(async () => {
  Object.defineProperty(Platform, 'OS', {configurable: true, value: 'android'});
  Object.defineProperty(Platform, 'Version', {configurable: true, value: 26});
  sync.enabled = false;
  await AsyncStorage.clear();
  jest.clearAllMocks();
});
afterEach(() => {
  jest.restoreAllMocks();
  Object.defineProperty(Platform, 'OS', os);
  Object.defineProperty(Platform, 'Version', version);
});

const passphrase = 'sample only password';
function form() {
  const view = render(<KnowledgeBackup />);
  fireEvent.press(view.getByTestId('knowledge-backup'));
  const enter = () =>
    fireEvent.changeText(view.getByLabelText('Backup passphrase'), passphrase);
  const confirm = (text = passphrase) =>
    fireEvent.changeText(
      view.getByLabelText('Confirm backup passphrase'),
      text,
    );
  const press = (text: string) => fireEvent.press(view.getByText(text));
  const check = async () => {
    press('Check & restore');
    enter();
    await act(async () => press('Check backup'));
  };
  return {...view, enter, confirm, press, check};
}

it('hides the export control before Android 8', () => {
  Object.defineProperty(Platform, 'Version', {configurable: true, value: 25});
  expect(render(<KnowledgeBackup />).toJSON()).toBeNull();
});

it('requires matching passphrases and records only the export time across sessions', async () => {
  const page = form();
  page.enter();
  page.confirm('incorrect');
  page.press('Choose where to save');
  expect(saveArchive).not.toHaveBeenCalled();
  page.confirm();
  await act(async () => page.press('Choose where to save'));
  expect(saveArchive).toHaveBeenCalledWith(passphrase);
  expect(page.getByText(/check the upload/i)).toBeTruthy();
  expect(page.getByLabelText('Backup passphrase').props.value).toBe('');
  const keys = await AsyncStorage.getAllKeys();
  expect(keys).toEqual(['TaskThread.backup.lastExport']);
  expect(await AsyncStorage.getItem(keys[0])).toMatch(/^\d{4}-\d\d-\d\dT/);
  page.unmount();
  const next = render(<KnowledgeBackup />);
  expect(await next.findByText(/Last export/)).toBeTruthy();
});

it('does not report a cancelled or failed export as saved', async () => {
  const page = form();
  jest
    .mocked(saveArchive)
    .mockRejectedValueOnce({code: 'OPERATION_CANCELED'})
    .mockRejectedValueOnce(Error('provider private URI'));
  for (let i = 0; i < 2; i++) {
    page.enter();
    page.confirm();
    await act(async () => page.press('Choose where to save'));
    expect(
      page.queryByText(/Last export|Backup exported|private URI/),
    ).toBeNull();
    expect(page.getByLabelText('Backup passphrase').props.value).toBe('');
    expect(!!page.queryByText(/Backup failed/)).toBe(i === 1);
  }
});

it('checks a backup without writing, including when sync is on', async () => {
  sync.enabled = true;
  const page = form();
  await page.check();
  expect(openArchive).toHaveBeenCalledWith(passphrase);
  expect(
    page.getByText(/2 knots · 2 saved stories · 0 reading copies/),
  ).toBeTruthy();
  expect(page.queryByText(/private note/)).toBeNull();
  page.press('Done');
  expect(restoreArchive).not.toHaveBeenCalled();
  expect(page.queryByText('Backup verified')).toBeNull();
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});

it('restores only after confirmation and checks sync again at that point', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const page = form();
  await page.check();
  page.press('Restore backup');
  expect(restoreArchive).not.toHaveBeenCalled();
  sync.enabled = true;
  await act(async () => alert.mock.calls[0][2]?.[1].onPress?.());
  expect(page.getByText(/Pause sync before/)).toBeTruthy();
  sync.enabled = false;
  await page.check();
  page.press('Restore backup');
  await act(async () => alert.mock.calls[1][2]?.[1].onPress?.());
  expect(page.getByText(/Library restored/)).toBeTruthy();
});

it('clears the passphrase when switching modes and reports invalid files without revealing errors', async () => {
  jest.mocked(openArchive).mockRejectedValueOnce(Error('provider private URI'));
  const page = form();
  page.enter();
  page.press('Check & restore');
  expect(page.getByLabelText('Backup passphrase').props.value).toBe('');
  await page.check();
  expect(page.queryByText(/private URI/)).toBeNull();
  expect(page.getByText(/Check the file and passphrase/)).toBeTruthy();
  expect(restoreArchive).not.toHaveBeenCalled();
});
