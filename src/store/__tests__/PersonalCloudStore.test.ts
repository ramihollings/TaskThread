import {Platform} from 'react-native';
import {runInAction} from 'mobx';
import {PersonalCloudStore, validCloud} from '../PersonalCloudStore';
import {applyContentPolicy} from '../../services/privacy/contentPolicy';
import vault from '../../specs/NativeKnowledgeVault';
import {interests} from '../../services/interests/store';

jest
  .spyOn(require('uuid'), 'v4')
  .mockReturnValue('12708752-f504-4863-b215-d62a5ac1129b');
jest.mock('../../config/distribution', () => ({standalone: true}));
let mockSecrets = '';
let mockDisk: string | null;
jest.mock('react-native-keychain', () => ({
  getGenericPassword: async () =>
    mockSecrets ? {password: mockSecrets} : false,
  setGenericPassword: async (_name: string, pass: string) => {
    mockSecrets = pass;
    return true;
  },
  resetGenericPassword: async () => {
    mockSecrets = '';
    return true;
  },
}));
jest.mock('../../services/workspace/storage', () => ({
  createWorkspaceFileStorage: () => ({
    read: async () => mockDisk,
    write: async (value: string) => {
      mockDisk = value;
    },
  }),
}));
jest.mock('../../specs/NativeKnowledgeVault', () => ({
  __esModule: true,
  default: {
    cloudRead: jest.fn(),
    cloudWrite: jest.fn(),
    cloudCancel: jest.fn(async () => true),
    page: async () => '[]',
    commit: async () => true,
  },
}));
const os = Object.getOwnPropertyDescriptor(Platform, 'OS')!;
const version = Object.getOwnPropertyDescriptor(Platform, 'Version')!;
const values = {
  url: 'https://example.org/dav/TaskThread.ttsync',
  username: 'test',
  password: 'app-password',
  passphrase: 'independent test phrase',
};
const native = jest.mocked(vault!);
let storage = '';
let etag = '';
let device: PersonalCloudStore;
beforeEach(async () => {
  Object.defineProperty(Platform, 'OS', {configurable: true, value: 'android'});
  Object.defineProperty(Platform, 'Version', {configurable: true, value: 26});
  applyContentPolicy({hydrated: true, localOnly: false});
  mockSecrets = '';
  mockDisk = null;
  storage = '';
  etag = '';
  jest.clearAllMocks();
  native.cloudRead.mockImplementation(async () =>
    JSON.stringify({etag, payload: storage}),
  );
  native.cloudWrite.mockImplementation(
    async (_url, _user, _pass, _phrase, tag, payload) => {
      if (tag !== etag) throw {code: 'E_CONFLICT'};
      storage = payload;
      etag = '"latest"';
      return true;
    },
  );
  runInAction(() => {
    interests.ready = true;
    interests.data = {
      sources: [],
      saved: [],
      stories: [],
      updated: 0,
      notes: [],
    };
  });
  device = new PersonalCloudStore();
  await device.load();
});
afterEach(() => {
  Object.defineProperty(Platform, 'OS', os);
  Object.defineProperty(Platform, 'Version', version);
  applyContentPolicy({hydrated: true, localOnly: true});
});
it('an opt-in survives restart and pause, uses ETags, skips idle writes, and disconnect leaves the notebook alone', async () => {
  expect(native.cloudRead).not.toHaveBeenCalled();
  await device.configure(values);
  expect(device.notice).toBe('');
  expect(device.lastSync).toBeGreaterThan(0);
  expect(native.cloudWrite).toHaveBeenCalledTimes(1);
  await device.sync();
  expect(native.cloudWrite).toHaveBeenCalledTimes(1);
  await device.configure('pause');
  const again = new PersonalCloudStore();
  await again.load();
  expect(again.enabled).toBe(false);
  await interests.capture('new idea', 'one');
  await again.sync();
  expect(storage).not.toContain('new idea');
  await again.configure('resume');
  expect(storage).toContain('new idea');
  expect(native.cloudWrite.mock.calls[1][4]).toBe('"latest"');
  expect(mockDisk).not.toContain('new idea');
  await again.configure('disconnect');
  expect(mockSecrets).toBe('');
  expect(again.host).toBe('');
  expect(interests.data.notes[0].text).toBe('new idea');
});
it('withholds uploads during local-only or revoked access, even mid-read', async () => {
  applyContentPolicy({hydrated: true, localOnly: true});
  await device.configure(values);
  expect(mockSecrets).toBe('');
  applyContentPolicy({hydrated: true, localOnly: false});
  native.cloudRead.mockImplementationOnce(async () => {
    applyContentPolicy({hydrated: true, localOnly: true});
    return JSON.stringify({etag: '', payload: ''});
  });
  await device.configure(values);
  expect(native.cloudWrite).not.toHaveBeenCalled();
  expect(mockDisk).toBeNull();
});
it('never advances the baseline after a failed conditional write or changed local snapshot', async () => {
  native.cloudWrite.mockRejectedValueOnce({code: 'E_CONFLICT'});
  await device.configure(values);
  expect(device.notice).toMatch(/file changed/);
  expect(mockDisk).toBeNull();
  native.cloudRead.mockImplementationOnce(async () => {
    await interests.capture('edit', 'unique');
    return JSON.stringify({etag: '', payload: ''});
  });
  await device.sync();
  expect(device.notice).toMatch(/New edits/);
  expect(mockDisk).toBeNull();
  expect(native.cloudWrite).toHaveBeenCalledTimes(1);
});
it('blocks unsafe URLs and refuses the server password as the encryption credential', () => {
  for (const url of [
    'http://example.org/cloud.ttsync',
    'https://user@example.org/cloud.ttsync',
    'https://host.org/cloud.ttsync?secret=123',
    'https://host.org:8080/cloud.ttsync',
  ])
    expect(validCloud({...values, url})).toBe(false);
  expect(validCloud({...values, password: values.passphrase})).toBe(false);
});

it.each(['E_AUTH', 'E_DECRYPT'])(
  'pauses rejected sign-in or decryption across restarts (%s)',
  async code => {
    native.cloudRead.mockRejectedValueOnce({code});
    await device.configure(values);
    expect(device.enabled).toBe(false);
    expect(device.notice).toMatch(/Sync paused/);
    const afterRestart = new PersonalCloudStore();
    await afterRestart.load();
    await afterRestart.sync();
    expect(native.cloudRead).toHaveBeenCalledTimes(1);
    expect(native.cloudWrite).not.toHaveBeenCalled();
  },
);
