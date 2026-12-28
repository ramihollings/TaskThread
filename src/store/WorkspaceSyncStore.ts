import {FIREBASE_PROJECT_ID} from '@env';
import {NotebookSyncCapacityError} from '../services/interests/snapshot';
import {avatarPresence} from '../services/avatarPresence';
import {AppState, Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {makeAutoObservable, reaction, runInAction} from 'mobx';
import {threadHubStore} from './ThreadHubStore';
import {
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../services/privacy/contentPolicy';
import {firebaseNativeBridge} from '../services/firebase/firebaseNativeBridge';
import {SyncConflict, type Resolve} from '../services/firebase/workspaceSync';
import type {Channel} from '../services/firebase/syncChannels';

const key = 'TaskThread.sync.v1';
const project = FIREBASE_PROJECT_ID?.trim();
const signedIn = () =>
  threadHubStore.user?.provider !== 'anonymous'
    ? threadHubStore.user?.uid
    : undefined;
export class WorkspaceSyncStore {
  owner = '';
  includeInterests = false;
  notebookOnly = false;
  ready = false;
  enabled = false;
  busy = false;
  notice = '';
  conflict: SyncConflict | null = null;
  private generation = 0;
  constructor() {
    makeAutoObservable(this, {}, {autoBind: true});
  }

  start() {
    if (Platform.OS !== 'android') return;
    let disposed = false;
    const refresh = () => {
      this.generation++;
      this.conflict = null;
      this.notice = '';
      if (!disposed) void this.sync();
    };
    const reset = () => runInAction(refresh);
    const disposeUser = reaction(signedIn, reset);
    const disposePolicy = subscribeContentPolicy(reset);
    const foreground = AppState.addEventListener('change', reset);
    const timer = setInterval(() => {
      if (!this.notebookOnly) void this.sync();
    }, 120000);
    void AsyncStorage.getItem(key)
      .then(raw => {
        const pref = raw ? JSON.parse(raw) : null;
        if (disposed) return;
        runInAction(() => {
          this.includeInterests = pref?.interests === true;
          this.owner = pref?.uid ?? '';
          // Old builds must see limited sync as disabled, even after a downgrade.
          this.notebookOnly =
            pref?.notebookOnly === true &&
            pref.enabled === false &&
            this.includeInterests;
          this.enabled =
            !!this.owner &&
            (this.notebookOnly ||
              (pref.notebookOnly === undefined && pref.enabled === true));
          this.ready = true;
          refresh();
        });
      })
      .catch(() => {
        runInAction(() => {
          this.notice = 'Could not read sync preferences. Restart Task Thread.';
        });
      });
    return () => {
      disposed = true;
      reset();
      disposeUser();
      disposePolicy();
      foreground.remove();
      clearInterval(timer);
    };
  }

  async setInterests(enabled: boolean) {
    if (
      this.notebookOnly ||
      this.busy ||
      !this.enabled ||
      this.owner !== signedIn()
    )
      return;
    this.busy = true;
    try {
      await AsyncStorage.setItem(
        key,
        JSON.stringify({uid: this.owner, enabled: true, interests: enabled}),
      );
      runInAction(() => {
        this.includeInterests = enabled;
        if (this.conflict?.channel === 'interests') this.conflict = null;
      });
    } catch {
      runInAction(() => {
        this.notice = 'Unable to save sync preference.';
      });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
    if (enabled) await this.sync();
  }
  async toggle(
    uid: string,
    enabled: boolean,
    scope: 'workspace' | 'notebook' = 'workspace',
  ) {
    const limited = enabled && scope === 'notebook';
    if (
      !this.ready ||
      (enabled && (this.enabled || this.busy)) ||
      !uid ||
      uid !== signedIn() ||
      (this.owner && this.owner !== uid)
    )
      return;
    const version = ++this.generation;
    this.enabled = false;
    this.conflict = null;
    try {
      if (enabled) {
        if (!isContentNetworkAllowed()) throw Error();
        const status = await firebaseNativeBridge.getStatus();
        if (
          !status.initialized ||
          !project ||
          status.projectId !== project ||
          status.currentUser?.uid !== uid ||
          status.currentUser.provider === 'anonymous'
        )
          throw Error();
      }
      if (version !== this.generation || uid !== signedIn()) return;
      await AsyncStorage.setItem(
        key,
        JSON.stringify(
          limited
            ? {uid, enabled: false, interests: true, notebookOnly: true}
            : {uid, enabled, interests: false},
        ),
      );
      runInAction(() => {
        this.owner = uid;
        this.notebookOnly = limited;
        this.includeInterests = limited;
        this.enabled = enabled;
        this.notice = '';
      });
      if (enabled) await this.sync();
    } catch {
      runInAction(() => {
        this.notice = enabled
          ? 'Check Firebase configuration and sign in again.'
          : 'Pause failed to save. Turn on Stay on this device before restarting.';
      });
    }
  }

  async sync(resolution?: Resolve) {
    const uid = this.owner,
      version = this.generation;
    const allowed = () =>
      this.enabled &&
      !!uid &&
      version === this.generation &&
      uid === signedIn() &&
      isContentNetworkAllowed() &&
      AppState.currentState === 'active';
    if (!allowed() || this.busy || (this.conflict && !resolution)) return;
    this.busy = true;
    this.conflict = null;
    const current = () => {
      if (!allowed()) throw Error('Sync paused');
    };
    const failures: Channel[] = [];
    let capacityNotice = '';
    try {
      const status = await firebaseNativeBridge.getStatus();
      if (
        !status.initialized ||
        status.currentUser?.provider === 'anonymous' ||
        !project ||
        status.projectId !== project ||
        status.currentUser?.uid !== uid
      )
        throw Error('Wrong account');
      const {channels, syncChannel} =
        require('../services/firebase/syncChannels') as typeof import('../services/firebase/syncChannels');
      for (const name of channels) {
        if (this.notebookOnly && name !== 'interests') continue;
        if (name === 'interests' && !this.includeInterests) continue;
        current();
        try {
          await syncChannel(name, uid, current, resolution);
        } catch (error) {
          if (error instanceof SyncConflict) throw error;
          if (error instanceof NotebookSyncCapacityError)
            capacityNotice = error.message;
          else failures.push(name);
        }
      }
      current();
      runInAction(() => {
        avatarPresence.signal(
          failures.length || capacityNotice ? 'ERROR' : 'SUCCESS',
        );
        this.notice = failures.length
          ? 'Waiting to sync ' +
            failures.join(', ') +
            '. Check your connection, close active chats and retry. Each category supports up to 4 MiB.' +
            (capacityNotice ? ' ' + capacityNotice : '')
          : capacityNotice || 'Synced at ' + new Date().toLocaleTimeString();
      });
    } catch (error) {
      if (allowed())
        runInAction(() => {
          avatarPresence.signal('ERROR');
          if (error instanceof SyncConflict) {
            this.conflict = error;
            this.notice =
              error.message +
              '. Choose which version to keep for conflicting records in ' +
              error.channel +
              '.';
          } else
            this.notice =
              'Could not verify your Firebase account. Sign in again.';
        });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }
}
export const workspaceSyncStore = new WorkspaceSyncStore();
