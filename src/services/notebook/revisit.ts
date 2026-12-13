import AsyncStorage from '@react-native-async-storage/async-storage';
import {makeAutoObservable, runInAction} from 'mobx';
import {entry, noteEntry, related, storyEntry} from './recall';
import type {Note} from '../interests/snapshot';
import type {Story} from '../interests/feed';
import type {WorkspaceTask} from '../workspace/types';

const day = 86400000;
const key = 'thread.notebook.revisit.v1';
type History = {
  shown?: {id: string; at: number};
  paused: Record<string, number>;
};
type Context = {notes: Note[]; saved: Story[]; tasks: WorkspaceTask[]};

// Prefer a dormant note connected to current work. Only fall back to a
// standalone note after a full month. Never pull from assistant memories.
export function revisit(
  {notes, saved, tasks}: Context,
  history: History,
  now: number,
) {
  if (!notes.length) return;
  const today =
    history.shown &&
    new Date(history.shown.at).toDateString() === new Date(now).toDateString()
      ? history.shown.id
      : null;
  const active = [
    ...tasks.slice(0, 8).map(t => entry('Task', t.id, t, t.title, t.updatedAt)),
    ...notes
      .filter(n => now - n.updated < day * 7)
      .slice(0, 8)
      .map(noteEntry),
    ...saved.slice(0, 5).map(storyEntry),
  ];
  let best: {note: Note; reason: string; score: number} | undefined;
  for (const note of notes) {
    if (today && note.id !== today) continue;
    if (
      !today &&
      history.shown?.id === note.id &&
      now - history.shown.at < day * 14
    )
      continue;
    const age = Math.floor((now - note.updated) / day);
    if (
      !Number.isFinite(age) ||
      age < 7 ||
      note.updated <= 0 ||
      !note.text.trim() ||
      (history.paused[note.id] ?? 0) > now
    )
      continue;
    const match = related(noteEntry(note), active).find(hit => hit.score >= 2);
    if (!match && age < 30 && !today) continue;
    const score =
      Math.min(age, 90) / 90 +
      (match ? match.score + (match.entry.kind === 'Task' ? 4 : 0) : 0);
    if (!best || score > best.score) {
      const reason = match
        ? (match.entry.kind === 'Task'
            ? 'For your task'
            : match.entry.kind === 'Story'
              ? 'From your reading'
              : 'Related to') +
          ' · ' +
          match.entry.title.slice(0, 64)
        : 'Last edited ' + age + ' days ago';
      best = {note, score, reason};
    }
  }
  return best;
}

// Activity on one phone does not get published in the Firebase snapshot.
// Persist only note IDs and dates, with a bounded retention period.
export class ReviewHistory {
  data: History = {paused: {}};
  ready = false;
  private pending?: Promise<void>;
  private writes = Promise.resolve();
  constructor() {
    makeAutoObservable<this, 'pending' | 'writes'>(this, {
      pending: false,
      writes: false,
    });
  }
  load() {
    if (!this.pending)
      this.pending = AsyncStorage.getItem(key)
        .then(raw => {
          const data = raw ? JSON.parse(raw) : null;
          runInAction(() => {
            if (data && data.paused && typeof data.paused === 'object')
              this.data = data;
            this.ready = true;
          });
        })
        .catch(() => {
          this.pending = undefined;
        });
    return this.pending;
  }
  private persist(data: History) {
    this.data = data;
    const value = JSON.stringify(data);
    this.writes = this.writes
      .then(() => AsyncStorage.setItem(key, value))
      .catch(() => {});
  }
  shown(id: string, at: number) {
    const previous = this.data.shown;
    if (
      previous &&
      new Date(previous.at).toDateString() === new Date(at).toDateString()
    )
      return;
    const paused = Object.fromEntries(
      Object.entries(this.data.paused).filter(([, until]) => until > at),
    );
    if (previous)
      paused[previous.id] = Math.max(
        paused[previous.id] ?? 0,
        previous.at + day * 14,
      );
    this.persist({shown: {id, at}, paused});
  }
  async pause(id: string, at = Date.now()) {
    await this.load();
    runInAction(() =>
      this.persist({
        ...this.data,
        paused: {...this.data.paused, [id]: at + day * 14},
      }),
    );
  }
}
export const reviews = new ReviewHistory();
