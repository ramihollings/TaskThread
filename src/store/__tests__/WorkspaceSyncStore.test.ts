import {NotebookSyncCapacityError} from '../../services/interests/snapshot';
import {AppState} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {applyContentPolicy} from '../../services/privacy/contentPolicy';
import {firebaseNativeBridge} from '../../services/firebase/firebaseNativeBridge';
import {syncChannel} from '../../services/firebase/syncChannels';
import {threadHubStore} from '../ThreadHubStore';
import {WorkspaceSyncStore} from '../WorkspaceSyncStore';

jest.mock('@env', () => ({FIREBASE_PROJECT_ID: 'task-thread-e8aad'}));
jest.mock('../ThreadHubStore', () => ({
  threadHubStore: {user: {provider: 'password', uid: 'one'}},
}));
jest.mock('../../services/firebase/firebaseNativeBridge', () => ({
  firebaseNativeBridge: {getStatus: jest.fn()},
}));
jest.mock('../../services/firebase/syncChannels', () => ({
  channels: ['workspace', 'memories', 'interests'],
  syncChannel: jest.fn(),
}));
const status = (uid: string) =>
  ({
    initialized: true,
    projectId: 'task-thread-e8aad',
    currentUser: {uid, provider: 'password'},
  }) as any;
const original = AppState.currentState;
beforeEach(() => {
  jest.clearAllMocks();
  AppState.currentState = 'active';
  threadHubStore.user.uid = 'one';
  applyContentPolicy({hydrated: true, localOnly: false});
  jest.mocked(firebaseNativeBridge.getStatus).mockResolvedValue(status('one'));
});
afterEach(() => {
  AppState.currentState = original;
  applyContentPolicy({hydrated: false, localOnly: true});
});
it('requires explicit consent and native identity, then blocks another account', async () => {
  const s = new WorkspaceSyncStore();
  s.ready = true;
  await s.sync();
  expect(syncChannel).not.toHaveBeenCalled();
  jest
    .mocked(firebaseNativeBridge.getStatus)
    .mockResolvedValueOnce(status('other'));
  await s.toggle('one', true);
  expect(s.enabled).toBe(false);
  await s.toggle('one', true);
  expect(syncChannel).toHaveBeenCalledTimes(2);
  expect(s.notice).toMatch(/Synced/);
  threadHubStore.user.uid = 'other';
  await s.toggle('other', true);
  await s.sync();
  expect(syncChannel).toHaveBeenCalledTimes(2);
  expect(s.owner).toBe('one');
});
it('pauses during a transfer and does not claim a successful sync', async () => {
  const s = new WorkspaceSyncStore();
  s.ready = true;
  jest
    .mocked(syncChannel)
    .mockImplementationOnce(async (_channel, _uid, check) => {
      await s.toggle('one', false);
      check();
      return 1;
    });
  await s.toggle('one', true);
  expect(syncChannel).toHaveBeenCalledTimes(1);
  expect(s.notice).not.toMatch(/Synced/);
  expect(s.enabled).toBe(false);
  expect(AsyncStorage.setItem).toHaveBeenCalledWith(
    'TaskThread.sync.v1',
    JSON.stringify({uid: 'one', enabled: false, interests: false}),
  );
});
it('blocks uploads while backgrounded and when device-only mode is enabled', async () => {
  const s = new WorkspaceSyncStore();
  s.ready = true;
  AppState.currentState = 'background';
  await s.toggle('one', true);
  AppState.currentState = 'active';
  applyContentPolicy({hydrated: true, localOnly: true});
  await s.sync();
  expect(syncChannel).not.toHaveBeenCalled();
});
it('reports each incomplete category without hiding successful ones', async () => {
  const s = new WorkspaceSyncStore();
  s.ready = true;
  jest.mocked(syncChannel).mockRejectedValueOnce(new Error('failed'));
  await s.toggle('one', true);
  expect(syncChannel).toHaveBeenCalledTimes(2);
  expect(s.notice).toContain('Waiting to sync workspace.');
});
it('only syncs interests after separate opt-in', async () => {
  const store = new WorkspaceSyncStore();
  store.ready = true;
  await store.toggle('one', true);
  const calls = () =>
    jest.mocked(syncChannel).mock.calls.filter(c => c[0] === 'interests');
  expect(calls()).toHaveLength(0);
  await store.setInterests(true);
  expect(calls()).toHaveLength(1);
  await store.setInterests(false);
  await store.sync();
  expect(calls()).toHaveLength(1);
});

it('limits sync to the existing interests channel and cannot silently widen on downgrade or resume', async () => {
  const store = new WorkspaceSyncStore();
  store.ready = true;
  await store.toggle('one', true, 'notebook');
  expect(store.enabled).toBe(true);
  expect(store.notebookOnly).toBe(true);
  expect(AsyncStorage.setItem).toHaveBeenCalledWith(
    'TaskThread.sync.v1',
    JSON.stringify({
      uid: 'one',
      enabled: false,
      interests: true,
      notebookOnly: true,
    }),
  );
  await store.setInterests(false);
  await store.toggle('one', true);
  await store.sync();
  const channels = () => jest.mocked(syncChannel).mock.calls.map(c => c[0]);
  expect(channels()).toEqual(['interests', 'interests']);
  await store.toggle('one', false);
  await store.sync();
  expect(store.includeInterests).toBe(false);
  expect(channels()).toHaveLength(2);
  await store.toggle('one', true);
  expect(channels().slice(2)).toEqual(['workspace', 'memories']);
});
it('restores limited sync without polling and rejects malformed scope preferences', async () => {
  const {Platform} = require('react-native');
  const platform = Platform.OS;
  Platform.OS = 'android';
  jest.useFakeTimers();
  try {
    for (const enabled of [false, true]) {
      jest.clearAllMocks();
      jest.mocked(AsyncStorage.getItem).mockResolvedValueOnce(
        JSON.stringify({
          uid: 'one',
          enabled,
          interests: true,
          notebookOnly: true,
        }),
      );
      const store = new WorkspaceSyncStore();
      const stop = store.start();
      try {
        await jest.advanceTimersByTimeAsync(240000);
        expect(store.enabled).toBe(!enabled);
        expect(jest.mocked(syncChannel).mock.calls.map(c => c[0])).toEqual(
          enabled ? [] : ['interests'],
        );
      } finally {
        stop?.();
      }
    }
  } finally {
    jest.useRealTimers();
    Platform.OS = platform;
  }
});

it('reports a local-only oversized notebook without suggesting a network retry', async () => {
  const store = new WorkspaceSyncStore();
  store.ready = true;
  jest
    .mocked(syncChannel)
    .mockRejectedValueOnce(new NotebookSyncCapacityError());
  await store.toggle('one', true, 'notebook');
  expect(store.notice).toContain('larger library stays on this phone');
  expect(store.notice).not.toContain('Check your connection');
});
