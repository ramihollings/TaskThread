import {discover, storyKey, type Preferences} from '../notebook/discovery';
import {homeMap} from '../notebook/homeMap';
import {avatarPresence} from '../avatarPresence';
import {v4 as uuid} from 'uuid';
import {Buffer} from 'buffer';
import {NotebookSyncCapacityError, type Note, type Snapshot} from './snapshot';
import {loadRows, saveRows, indexed} from '../vault/rows';
import {removeKnotPreview, pruneKnotPreviews} from '../share/previews';
import {reconcileLiving, type LivingData} from '../living';
import {pruneCollections, type AgentCollections} from '../notebook/collections';
import {makeAutoObservable, observable, runInAction} from 'mobx';
import native from '../../specs/NativeInterestFeed';
import {
  isContentNetworkAllowed,
  withContentRequest,
  subscribeContentPolicy,
} from '../privacy/contentPolicy';
import {MAX_FEEDS, Source, Story, merge, parseFeed} from './feed';

let seq = 0;
export function readPublic(url: string, image = false, parent?: AbortSignal) {
  return withContentRequest(
    'Interest feed',
    async signal => {
      const id = String(++seq);
      if (!native) throw Error('Feed unavailable');
      const cancel = () => native?.cancel(id);
      signal.addEventListener('abort', cancel);
      try {
        return await native.read(id, url, image);
      } finally {
        signal.removeEventListener('abort', cancel);
      }
    },
    parent,
  );
}

const storageKey = 'thread.feed.v1';
export type Data = Preferences & {
  living?: LivingData;
  homePins?: string[]; // Local map layout. Excluded from sync and exports.
  collections?: AgentCollections;
  autoImages?: boolean; // This device only. Never sync preview preferences or bytes.
  homeChecks?: {url: string; at: number}[]; // Per-device opt-in for public feeds.
  notes: Note[];
  sources: Source[];
  stories: Story[];
  saved: Story[];
  updated: number;
};
let writes = Promise.resolve();
let generation = 0;
export const bookSettled = () => writes;
class Interests {
  data: Data = {notes: [], sources: [], stories: [], saved: [], updated: 0};
  scheduled: string[] = [];
  scheduleRevision = 0;
  scheduling = false;
  busy = false;
  restoring = false;
  ready = false;
  notice = '';
  constructor() {
    makeAutoObservable(this, {data: observable.ref});
  }
  async load() {
    if (this.ready || this.busy) return;
    this.busy = true;
    try {
      const next = await loadRows('book', storageKey, this.data, raw => {
        const data = raw as Data;
        if (
          ![data.stories, data.saved, data.sources, data.notes ?? []].every(
            Array.isArray,
          )
        )
          throw Error();
        return {...data, notes: data.notes ?? []};
      });
      next.living = reconcileLiving(next.living, next);
      next.collections = pruneCollections(next.collections, next);
      if (next.homePins) next.homePins = homeMap(next).pins;
      await pruneKnotPreviews(next.notes.map(n => n.id)).catch(() => {});
      runInAction(() => {
        this.data = {...next, notes: next.notes ?? []};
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
  get canSchedule() {
    return !!native?.setScheduled;
  }
  async schedule(url: string, enable: boolean) {
    if (!native?.setScheduled || this.scheduling || !this.ready) return;
    const next = this.scheduled.filter(current => current !== url);
    if (enable) {
      if (
        !isContentNetworkAllowed() ||
        !this.data.sources.some(s => s.url === url) ||
        !storyKey(url)
      )
        return;
      if (next.length >= 4) {
        this.notice = 'Choose up to four background feeds.';
        return;
      }
      next.push(url);
    }
    const revision = ++this.scheduleRevision;
    this.scheduling = true;
    try {
      if (!(await native.setScheduled(next))) throw Error();
      if (revision !== this.scheduleRevision || !isContentNetworkAllowed())
        return;
      const active = next.filter(candidate =>
        this.data.sources.some(s => s.url === candidate),
      );
      if (active.length !== next.length) await native.setScheduled(active);
      if (revision !== this.scheduleRevision || !isContentNetworkAllowed())
        return;
      runInAction(() => {
        this.scheduled = active;
        this.notice = '';
      });
      if (enable && this.data.homeChecks?.some(c => c.url === url))
        await this.checkOnHome(url, false);
    } catch {
      runInAction(() => {
        this.notice = 'Couldn’t update background feeds. Please try again.';
      });
    } finally {
      runInAction(() => {
        this.scheduling = false;
      });
    }
  }
  async loadScheduled(readCache = true) {
    if (
      !native?.scheduled ||
      !this.ready ||
      this.scheduling ||
      !isContentNetworkAllowed()
    )
      return;
    try {
      const revision = this.scheduleRevision;
      const all = await native.scheduled();
      if (
        revision !== this.scheduleRevision ||
        !isContentNetworkAllowed() ||
        this.scheduling
      )
        return;
      const urls = all.filter(
        url => this.data.sources.some(s => s.url === url) && !!storyKey(url),
      );
      runInAction(() => {
        this.scheduled = urls;
      });
      if (urls.length !== all.length) await native.setScheduled(urls);
      if (!readCache) return;
      for (const url of urls) {
        if (
          !isContentNetworkAllowed() ||
          this.busy ||
          this.scheduling ||
          !this.scheduled.includes(url)
        )
          return;
        const cached = await native.cached(url);
        const source = this.data.sources.find(s => s.url === url);
        if (
          !source ||
          !cached.xml ||
          cached.at <= this.data.updated ||
          this.busy ||
          this.scheduling ||
          !isContentNetworkAllowed() ||
          !this.scheduled.includes(url)
        )
          continue;
        let stories: Story[];
        try {
          stories = parseFeed(cached.xml, source).slice(0, 8);
          if (!stories.length) continue;
        } catch {
          continue;
        }
        const next = merge([
          ...stories,
          ...this.data.stories.filter(s => s.source.url !== url),
        ]);
        if (JSON.stringify(next) !== JSON.stringify(this.data.stories))
          await this.update({stories: next});
      }
    } catch {
      runInAction(() => {
        this.notice = 'Background updates unavailable. Refresh manually.';
      });
    }
  }
  // Computed from the current local cache. Never refresh a source to rank it.
  get discoveries() {
    return this.ready ? discover(this.data) : [];
  }
  async skipStory(id: string, skip: boolean) {
    const skippedStories = (this.data.skippedStories ?? []).filter(
      key => key !== id,
    );
    if (skip) skippedStories.unshift(id);
    await this.update({skippedStories});
  }
  async suggestFrom(url: string, enabled: boolean) {
    const mutedFeeds = (this.data.mutedFeeds ?? []).filter(key => key !== url);
    if (!enabled) mutedFeeds.push(url);
    await this.update({mutedFeeds});
  }
  async checkOnHome(url: string, enabled: boolean) {
    const checks = this.data.homeChecks ?? [];
    if (enabled) {
      if (!isContentNetworkAllowed() || checks.some(c => c.url === url)) return;
      await this.update({homeChecks: [...checks, {url, at: 0}]});
    } else {
      await this.update({homeChecks: checks.filter(c => c.url !== url)});
    }
  }

  // Foreground only. A failed read consumes its slot and keeps the old cache.
  // Nothing from the notebook goes into a request.
  async checkHome(signal: AbortSignal, now = Date.now()) {
    if (
      !this.ready ||
      this.busy ||
      !isContentNetworkAllowed() ||
      signal.aborted ||
      !(this.data.notes.length || this.data.saved.length)
    )
      return;
    const due = this.data.homeChecks?.filter(
      c => !c.at || now - c.at >= 86400000,
    );
    if (!due?.length) return;
    this.busy = true;
    try {
      await withContentRequest(
        'Home feed',
        async active => {
          for (const check of due) {
            if (active.aborted) return;
            const source = this.data.sources.find(s => s.url === check.url);
            if (
              !source ||
              this.data.mutedFeeds?.includes(source.url) ||
              !this.data.homeChecks?.includes(check)
            )
              continue;
            const slot = {...check, at: now};
            await this.update({
              homeChecks: this.data.homeChecks.map(c =>
                c === check ? slot : c,
              ),
            });
            if (active.aborted || !this.data.homeChecks?.includes(slot))
              continue;
            let items: Story[];
            try {
              const xml = await readPublic(source.url, false, active);
              items = parseFeed(xml, source).slice(0, 8);
            } catch {
              continue;
            }
            if (active.aborted || !this.data.homeChecks?.includes(slot))
              continue;
            const other = this.data.stories.filter(
              s => s.source.url !== source.url,
            );
            await this.update({stories: merge([...items, ...other])});
          }
        },
        signal,
      );
    } catch {
      // Cancellation and storage errors stop the batch. update() reports write failures.
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }
  async capture(text: string, id = uuid()) {
    await this.load();
    if (!this.ready) throw Error('Notebook is loading. Try again.');
    const value = text.trim();
    if (!value || value.length > 4000)
      throw Error('Use 1–4,000 characters for a note.');
    if (!indexed && this.data.notes.length >= 150)
      throw Error('Notebook full. Remove a note first.');
    if (this.data.notes.some(n => n.id === id)) throw Error('Already saved.');
    const note = {id, text: value, updated: Date.now()};
    await this.update({notes: [note, ...this.data.notes]});
    return note.id;
  }
  snapshot(personal = false): Snapshot {
    if (!this.ready || this.busy) throw Error('Feed busy');
    const {sources, saved, notes} = this.data;
    // The optional legacy Firebase channel is a single, bounded snapshot.
    // Refuse an oversized upload instead of silently truncating a library.
    if (!personal && (notes.length > 150 || saved.length > 40))
      throw new NotebookSyncCapacityError();
    return {sources, saved, notes};
  }
  async applySync(
    expected: string,
    next: Snapshot,
    current: () => void,
    personal = false,
  ) {
    await writes;
    current();
    if (JSON.stringify(this.snapshot(personal)) !== expected)
      throw Error('Feed changed');
    const stories = this.data.stories.filter(s =>
      next.sources.some(t => s.source.url === t.url),
    );
    const result = this.update({...next, stories, updated: 0});
    await result;
  }
  update(patch: Partial<Data>) {
    if (this.restoring) {
      const rejected = Promise.reject<void>(Error('Restore in progress.'));
      void rejected.catch(() => {});
      return rejected;
    }
    const previous = this.data;
    const next = {...previous, ...patch};
    if (patch.notes || patch.saved) {
      next.living = reconcileLiving(next.living, next);
      next.collections = pruneCollections(next.collections, next);
    }
    if (
      next.homePins &&
      (patch.notes || patch.saved || 'living' in patch || patch.homePins)
    ) {
      const valid = homeMap(next).pins;
      next.homePins = valid.length ? valid : undefined;
    }
    if (patch.sources || patch.mutedFeeds || patch.homeChecks) {
      const active = new Set(next.sources.map(source => source.url));
      if (patch.sources && this.scheduled.some(url => !active.has(url))) {
        this.scheduled = this.scheduled.filter(url => active.has(url));
        void native?.setScheduled?.(this.scheduled).catch(() => {
          runInAction(() => {
            this.notice = 'Check your background feed permissions.';
          });
        });
      } else if (
        patch.sources &&
        previous.sources.some(source => !active.has(source.url))
      ) {
        // Sync can remove a subscription before the inbox ever mounts.
        void this.loadScheduled(false);
      }
      next.mutedFeeds = next.mutedFeeds?.filter(url => active.has(url));
      next.homeChecks = next.homeChecks?.filter(
        c => active.has(c.url) && !next.mutedFeeds?.includes(c.url),
      );
    }
    if (patch.stories || patch.skippedStories) {
      const current = new Set(next.stories.map(story => storyKey(story.url)));
      next.skippedStories = next.skippedStories?.filter(id => current.has(id));
    }
    // Keep the single Android AsyncStorage row below the cursor window.
    if (!indexed) {
      let raw = JSON.stringify(next);
      while (next.stories.length > 8 && Buffer.byteLength(raw) > 1800000) {
        next.stories = next.stories.slice(
          0,
          Math.floor(next.stories.length * 0.75),
        );
        raw = JSON.stringify(next);
      }
      if (Buffer.byteLength(raw) > 1800000) {
        next.stories = [];
        next.skippedStories = [];
        next.updated = 0;
        raw = JSON.stringify(next);
      }
      if (Buffer.byteLength(raw) > 1800000) {
        this.notice =
          'Storage limit reached. Shorten a note or remove a saved item.';
        const failure = Promise.reject<void>(Error(this.notice));
        void failure.catch(() => {});
        return failure;
      }
    }
    this.data = next;
    const epoch = generation;
    const result = writes.then(async () => {
      // Optimistic changes after a failed write depend on an uncommitted base.
      if (epoch !== generation) throw Error('Retry from last saved state.');
      await saveRows('book', storageKey, previous, next);
      if (patch.notes) {
        const active = new Map(next.notes.map(n => [n.id, n]));
        for (const n of previous.notes) {
          if (
            !active.has(n.id) ||
            (patch.sources && active.get(n.id)?.text !== n.text)
          )
            await removeKnotPreview(n.id).catch(() => {});
        }
      }
    });
    if (patch.notes || patch.saved) {
      void result.then(
        () => avatarPresence.signal('SUCCESS'),
        () => avatarPresence.signal('ERROR'),
      );
    }
    writes = result.catch(() => {
      runInAction(() => {
        if (generation !== epoch) return;
        generation++;
        this.data = previous;
        this.notice = 'Could not save changes to this device.';
      });
    });
    return result;
  }
  toggle(story: Story) {
    const saved = this.data.saved.filter(s => s.url !== story.url);
    if (saved.length === this.data.saved.length) {
      if (!indexed && saved.length >= 40) {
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
    if (add && sources.length >= MAX_FEEDS) {
      this.notice = 'Unfollow a source to add another.';
      return false;
    }
    this.busy = true;
    this.notice = '';
    const failed: string[] = [];
    const results: Story[] = [];
    try {
      const pending = add ? [add] : sources;
      for (let i = 0; i < pending.length; i += 3) {
        if (!isContentNetworkAllowed()) return false;
        await Promise.all(
          pending.slice(i, i + 3).map(async source => {
            if (!isContentNetworkAllowed()) return false;
            try {
              results.push(
                ...parseFeed(await readPublic(source.url), source).slice(0, 8),
              );
            } catch {
              failed.push(source.name);
              results.push(...stories.filter(s => s.source.url === source.url));
            }
          }),
        );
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

subscribeContentPolicy(() => {
  if (!isContentNetworkAllowed())
    runInAction(() => {
      interests.scheduleRevision++;
      interests.scheduled = [];
    });
});
