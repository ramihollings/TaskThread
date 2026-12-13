import AsyncStorage from '@react-native-async-storage/async-storage';
import {makeAutoObservable, observable, runInAction} from 'mobx';
import native from '../../specs/NativeInterestFeed';
import {
  isContentNetworkAllowed,
  withContentRequest,
} from '../privacy/contentPolicy';
import {Source, Story, merge, parseFeed} from './feed';

let seq = 0;
export function readPublic(url: string, image = false) {
  return withContentRequest('Interest feed', async signal => {
    const id = String(++seq);
    if (!native) throw Error('Feed unavailable');
    const cancel = () => native?.cancel(id);
    signal.addEventListener('abort', cancel);
    try {
      return await native.read(id, url, image);
    } finally {
      signal.removeEventListener('abort', cancel);
    }
  });
}

const key = 'thread.feed.v1';
type Data = {
  sources: Source[];
  stories: Story[];
  saved: Story[];
  updated: number;
};
let writes = Promise.resolve();
class Interests {
  data: Data = {sources: [], stories: [], saved: [], updated: 0};
  busy = false;
  ready = false;
  notice = '';
  constructor() {
    makeAutoObservable(this, {data: observable.ref});
  }
  async load() {
    if (this.ready || this.busy) return;
    this.busy = true;
    try {
      const raw = await AsyncStorage.getItem(key);
      const next: Data = raw ? JSON.parse(raw) : this.data;
      if (![next.stories, next.saved, next.sources].every(Array.isArray))
        throw Error();
      runInAction(() => {
        this.data = next;
        this.ready = true;
        this.notice = '';
      });
    } catch {
      runInAction(() => {
        this.notice =
          'Unable to read your saved feed. Reopen this tab to retry.';
      });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }
  update(patch: Partial<Data>) {
    this.data = {...this.data, ...patch};
    const raw = JSON.stringify(this.data);
    writes = writes
      .then(() => AsyncStorage.setItem(key, raw))
      .catch(() => {
        runInAction(() => {
          this.notice = 'Could not save feed changes to this device.';
        });
      });
  }
  toggle(story: Story) {
    const saved = this.data.saved.filter(s => s.url !== story.url);
    if (saved.length === this.data.saved.length) {
      if (saved.length >= 40) {
        this.notice = 'Remove a saved story before saving another.';
        return;
      }
      saved.unshift(story);
    }
    this.update({saved});
  }
  remove(url: string) {
    if (this.busy) return;
    this.update({
      sources: this.data.sources.filter(s => s.url !== url),
      stories: this.data.stories.filter(s => s.source.url !== url),
    });
    this.notice = '';
  }
  async refresh(add?: Source) {
    if (!this.ready || this.busy || !isContentNetworkAllowed()) return false;
    const {sources, stories} = this.data;
    if (add && sources.some(s => s.url === add.url)) {
      this.notice = 'Already following this source.';
      return false;
    }
    if (add && sources.length >= 10) {
      this.notice = 'Unfollow a source to add another.';
      return false;
    }
    this.busy = true;
    this.notice = '';
    const failed: string[] = [];
    const results: Story[] = [];
    try {
      for (const source of add ? [add] : sources) {
        if (!isContentNetworkAllowed()) return false;
        try {
          results.push(
            ...parseFeed(await readPublic(source.url), source).slice(0, 8),
          );
        } catch {
          failed.push(source.name);
          results.push(...stories.filter(s => s.source.url === source.url));
        }
      }
      if (!isContentNetworkAllowed()) return false;
      runInAction(() => {
        if (failed.length)
          this.notice =
            'Could not read ' +
            failed.join(', ') +
            '. Check the feed or try again later.';
        if (add && failed.length) return;
        this.update({
          sources: add ? [...sources, add] : sources,
          stories: merge(add ? [...results, ...stories] : results),
          updated: add && sources.length ? this.data.updated : Date.now(),
        });
      });
      return !failed.length;
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }
}
export const interests = new Interests();
