import AsyncStorage from '@react-native-async-storage/async-storage';
import {makeAutoObservable, runInAction} from 'mobx';
import {applyContentPolicy} from '../services/privacy/contentPolicy';

export const PRIVACY_STORAGE_KEY = 'TaskThread.ContentPrivacy.v1';
type Storage = Pick<typeof AsyncStorage, 'getItem' | 'setItem'>;

export class PrivacyStore {
  localOnly = true;
  hydrated = false;
  saving = false;
  error: string | null = null;
  private loading: Promise<void> | null = null;
  private writes: Promise<void> = Promise.resolve();
  private revision = 0;

  constructor(private storage: Storage = AsyncStorage) {
    makeAutoObservable(
      this,
      {
        storage: false,
        loading: false,
        writes: false,
        revision: false,
      } as Parameters<typeof makeAutoObservable>[1],
      {autoBind: true},
    );
  }

  load(): Promise<void> {
    if (this.hydrated) {
      return Promise.resolve();
    }
    if (this.loading) {
      return this.loading;
    }
    const revision = this.revision;
    this.loading = (async () => {
      // Assign the shared promise before a storage adapter can throw synchronously.
      await Promise.resolve();
      try {
        const raw = await this.storage.getItem(PRIVACY_STORAGE_KEY);
        let localOnly = false;
        if (raw !== null) {
          const value: unknown = JSON.parse(raw);
          if (
            !value ||
            typeof value !== 'object' ||
            (value as {version?: unknown}).version !== 1 ||
            typeof (value as {localOnly?: unknown}).localOnly !== 'boolean'
          ) {
            throw new Error(
              'Privacy preference could not be read. Content connections remain paused.',
            );
          }
          localOnly = (value as {localOnly: boolean}).localOnly;
        }
        runInAction(() => {
          if (revision === this.revision && !this.saving) {
            this.localOnly = localOnly;
          }
          this.hydrated = true;
          this.error = null;
          applyContentPolicy({hydrated: true, localOnly: this.localOnly});
        });
      } catch (error) {
        runInAction(() => {
          this.localOnly = true;
          this.error =
            error instanceof Error
              ? error.message
              : 'Privacy preference could not be loaded.';
          applyContentPolicy({hydrated: false, localOnly: true});
        });
        throw error;
      } finally {
        this.loading = null;
      }
    })();
    return this.loading;
  }

  setLocalOnly(value: boolean): Promise<void> {
    ++this.revision;
    // Tightening policy is synchronous, even while hydration/disk is pending.
    if (value) {
      this.localOnly = true;
      applyContentPolicy({hydrated: this.hydrated, localOnly: true});
    }
    this.saving = true;
    const revision = this.revision;
    const write = this.writes
      .catch(() => undefined)
      .then(async () => {
        // Explicit user changes can repair a corrupt record, but never unlock
        // content requests until the new preference has been saved successfully.
        await this.load().catch(() => undefined);
        try {
          await this.storage.setItem(
            PRIVACY_STORAGE_KEY,
            JSON.stringify({version: 1, localOnly: value}),
          );
          runInAction(() => {
            if (revision === this.revision) {
              this.localOnly = value;
              this.hydrated = true;
              this.error = null;
              applyContentPolicy({hydrated: true, localOnly: value});
            }
          });
        } catch (error) {
          runInAction(() => {
            this.localOnly = true;
            this.error =
              'Could not save your privacy preference. Content connections remain paused for this session. Retry before closing the app.';
            applyContentPolicy({hydrated: this.hydrated, localOnly: true});
          });
          throw error;
        } finally {
          runInAction(() => {
            if (revision === this.revision) {
              this.saving = false;
            }
          });
        }
      });
    this.writes = write;
    return write;
  }
}

export const privacyStore = new PrivacyStore();
// Root startup also awaits load(); this call protects early service imports.
void privacyStore.load().catch(() => undefined);
