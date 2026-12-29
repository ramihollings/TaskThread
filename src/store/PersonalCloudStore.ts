import {AppState, Platform} from 'react-native';
import {comparer, makeAutoObservable, reaction, runInAction} from 'mobx';
import * as Keychain from 'react-native-keychain';
import {DocumentDirectoryPath} from '@dr.pogodin/react-native-fs';
import {v4 as uuid} from 'uuid';
import {z} from 'zod';
import {standalone} from '../config/distribution';
import vault from '../specs/NativeKnowledgeVault';
import {createWorkspaceFileStorage} from '../services/workspace/storage';
import {bookSettled, interests} from '../services/interests/store';
import {
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../services/privacy/contentPolicy';
import {
  parseBook,
  readHead,
  reconcile,
  ReviewChanges,
  SyncIssue,
  type Decision,
} from '../services/cloud/notebook';

const options = {service: 'taskthread.personal-cloud.v1'};
const credential = z
  .object({
    url: z
      .string()
      .max(4096)
      .refine(value => {
        try {
          const u = new URL(value);
          return (
            u.protocol === 'https:' &&
            /^https:\/\//i.test(value) &&
            !!u.hostname &&
            !u.username &&
            !u.password &&
            !u.port &&
            !/[?#\\]/.test(value) &&
            u.pathname.endsWith('.ttsync')
          );
        } catch {
          return false;
        }
      }),
    username: z
      .string()
      .trim()
      .min(1)
      .max(512)
      .refine(v => !v.includes(':')),
    password: z.string().min(1).max(512),
    passphrase: z
      .string()
      .max(256)
      .refine(v => v.trim().length >= 12),
  })
  .refine(v => v.passphrase !== v.password);
export type Credentials = z.infer<typeof credential>;
export const validCloud = (values: Credentials) =>
  credential.safeParse(values).success;
const profile = z.object({
  id: z.string().uuid(),
  enabled: z.boolean(),
  values: credential,
});
type Profile = z.infer<typeof profile>;
const storage = (id: string) =>
  createWorkspaceFileStorage(
    DocumentDirectoryPath + '/personal-cloud/' + id,
    undefined,
    2097152,
  );
const messages: Record<string, string> = {
  E_AUTH: 'Check your WebDAV username and app password.',
  E_CONFLICT:
    'The file changed or its folder is missing. Check the folder and sync again.',
  E_DECRYPT:
    'Couldn’t unlock this file. Check your encryption passphrase on both devices.',
  E_UNSUPPORTED:
    'Use a direct HTTPS WebDAV file with strong ETags and conditional writes.',
  E_LIMIT: 'Check your storage space. The sync limit is 4 MiB.',
  E_NETWORK: 'Couldn’t reach your cloud. Your changes are still on this phone.',
};
function problem(error: unknown) {
  if (error instanceof SyncIssue) return error.message;
  return (
    messages[(error as {code?: string})?.code ?? ''] ??
    'Couldn’t finish sync. Check the file and try again.'
  );
}
async function loadProfile() {
  const entry = await Keychain.getGenericPassword(options);
  return entry ? profile.parse(JSON.parse(entry.password)) : undefined;
}
export const supportsPersonalCloud = () =>
  standalone &&
  Platform.OS === 'android' &&
  Number(Platform.Version) >= 26 &&
  !!vault?.cloudRead;

export class PersonalCloudStore {
  ready = false;
  busy = false;
  enabled = false;
  host = '';
  lastSync = 0;
  notice = '';
  review: ReviewChanges | null = null;
  private generation = 0;
  private active = true;

  constructor() {
    makeAutoObservable(this, {}, {autoBind: true});
  }

  private show(p?: Profile) {
    this.host = p ? new URL(p.values.url).hostname : '';
    this.enabled = !!p?.enabled;
    this.notice = '';
    this.review = null;
    this.ready = true;
  }

  async load() {
    if (this.busy || !supportsPersonalCloud()) return;
    this.busy = true;
    try {
      const p = await loadProfile();
      const head = p ? readHead(await storage(p.id).read()) : null;
      runInAction(() => {
        this.show(p);
        this.lastSync = head?.synced ?? 0;
      });
    } catch {
      runInAction(() => {
        this.ready = false;
        this.notice =
          'Couldn’t open your cloud settings. Unlock this device and retry.';
      });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }

  start() {
    if (!supportsPersonalCloud()) return;
    this.active = AppState.currentState !== 'background';
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const refresh = (delay = 800) => {
      clearTimeout(timer);
      if (
        !stopped &&
        this.enabled &&
        this.active &&
        !this.review &&
        isContentNetworkAllowed()
      ) {
        timer = setTimeout(() => {
          void this.sync();
        }, delay);
      }
    };
    const stopChanges = reaction(
      () => [
        interests.data.notes,
        interests.data.sources,
        interests.data.saved,
      ],
      () => refresh(6000),
      {equals: comparer.shallow},
    );
    const stopPolicy = subscribeContentPolicy(() => {
      if (!isContentNetworkAllowed()) this.cancel();
      refresh();
    });
    const state = AppState.addEventListener('change', value => {
      runInAction(() => {
        this.active = value === 'active';
      });
      if (!this.active) this.cancel();
      refresh();
    });
    void this.load().then(() => refresh());
    return () => {
      stopped = true;
      clearTimeout(timer);
      stopChanges();
      stopPolicy();
      state.remove();
      this.cancel();
    };
  }

  cancel() {
    this.generation++;
    if (this.busy) void vault?.cloudCancel().catch(() => {});
  }

  // Store credentials only in the OS keychain. A new connection must never
  // inherit another file's deletion history.
  async configure(value: Credentials | 'pause' | 'resume' | 'disconnect') {
    if (this.busy || !this.ready || !supportsPersonalCloud()) return;
    this.busy = true;
    try {
      let p: Profile | undefined;
      if (value === 'disconnect') {
        if (!(await Keychain.resetGenericPassword(options))) throw Error();
      } else {
        if (typeof value === 'object') {
          if (this.host || !isContentNetworkAllowed()) return;
          p = {values: credential.parse(value), id: uuid(), enabled: true};
        } else {
          const old = await loadProfile();
          if (!old || (value === 'resume' && !isContentNetworkAllowed()))
            return;
          p = {...old, enabled: value === 'resume'};
        }
        if (
          !(await Keychain.setGenericPassword(
            'personal',
            JSON.stringify(p),
            options,
          ))
        )
          throw Error();
      }
      runInAction(() => {
        this.show(p);
        if (!p) this.lastSync = 0;
      });
    } catch {
      runInAction(() => {
        this.notice =
          'Couldn’t update the secure settings. Check your screen lock and retry.';
      });
      return;
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
    if (this.enabled) await this.sync();
  }

  async sync(decision?: Decision) {
    const generation = this.generation;
    const allowed = () =>
      this.ready &&
      this.enabled &&
      this.active &&
      generation === this.generation &&
      isContentNetworkAllowed();
    if (
      this.busy ||
      !allowed() ||
      !supportsPersonalCloud() ||
      (this.review && !decision)
    )
      return;
    const check = () => {
      if (!allowed()) throw Error();
    };
    this.busy = true;
    this.notice = '';
    this.review = null;
    let saved: Profile | undefined;
    try {
      await interests.load();
      await bookSettled();
      if (interests.restoring) throw Error();
      const local = JSON.stringify(interests.snapshot(true));
      parseBook(local);
      saved = await loadProfile();
      if (!saved?.enabled) throw Error();
      const {url, username, password, passphrase} = saved.values;
      const args = [url, username, password, passphrase] as const;
      const disk = storage(saved.id);
      const base = readHead(await disk.read());
      check();
      const file = z
        .object({etag: z.string(), payload: z.string()})
        .parse(JSON.parse(await vault!.cloudRead(...args)));
      check();
      if (Boolean(file.etag) !== Boolean(file.payload)) throw Error();
      const result = reconcile(local, file.payload, base, decision);
      const unchanged = () => {
        check();
        if (
          interests.restoring ||
          JSON.stringify(interests.snapshot(true)) !== local
        )
          throw new SyncIssue('New edits are waiting. Sync again.');
      };
      unchanged();
      if (result.upload) {
        if (!(await vault!.cloudWrite(...args, file.etag, result.upload)))
          throw Error();
        unchanged();
      }
      if (result.next)
        await interests.applySync(local, result.next, check, true);
      check();
      if (base?.revision !== result.head.revision)
        await disk.write(JSON.stringify(result.head));
      runInAction(() => {
        this.lastSync = result.head.synced;
      });
    } catch (error) {
      const code = (error as {code?: string})?.code;
      // Never keep resubmitting rejected credentials on edits or app resume.
      if (saved && allowed() && (code === 'E_AUTH' || code === 'E_DECRYPT')) {
        let paused = false;
        try {
          paused = !!(await Keychain.setGenericPassword(
            'personal',
            JSON.stringify({...saved, enabled: false}),
            options,
          ));
        } catch {
          /* Still stop this session. */
        }
        runInAction(() => {
          this.enabled = false;
          this.notice =
            problem(error) +
            (paused
              ? ' Sync paused. Disconnect to change credentials.'
              : ' Pause could not be saved. Disconnect before restarting.');
        });
        return;
      }
      runInAction(() => {
        if (error instanceof ReviewChanges) this.review = error;
        else if (allowed()) this.notice = problem(error);
      });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }
}
export const personalCloud = new PersonalCloudStore();
