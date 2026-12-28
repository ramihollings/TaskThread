import {indexed, loadRows, saveRows} from '../vault/rows';
import {Buffer} from 'buffer';
import {makeAutoObservable, observable, runInAction} from 'mobx';
import {z} from 'zod';
import {
  copySchema,
  type Item,
  type Copy,
  type Flags,
  type Marks,
} from './items';

const key = 'thread.reading.v1';
const flag = z.boolean().optional();
export const readingSchema = z.object({
  compact: z.boolean(),
  marks: z.record(
    z.string().regex(/^(local|doc|web|note):/),
    z.object({
      star: flag,
      later: flag,
      read: flag,
      archive: flag,
      folder: z.string().trim().min(1).max(36).optional(),
      page: z.number().int().positive().max(500).optional(),
    }),
  ),
  copies: z.array(copySchema),
});
export type Data = z.infer<typeof readingSchema>;
function mark(marks: Marks, id: string, patch: Flags) {
  const {[id]: old, ...rest} = marks;
  return Object.fromEntries(
    [[id, {...old, ...patch}], ...Object.entries(rest)].slice(
      0,
      indexed && !id.startsWith('mail:') ? undefined : 600,
    ),
  );
}

export class ReadingStore {
  data: Data = {compact: false, marks: {}, copies: []};
  mailMarks: Marks = {};
  restoring = false;
  ready = false;
  notice = '';
  private chain = Promise.resolve();
  constructor() {
    makeAutoObservable<this, 'chain'>(
      this,
      {data: observable.ref, mailMarks: observable.ref, chain: false},
      {autoBind: true},
    );
  }
  get marks() {
    return {...this.data.marks, ...this.mailMarks};
  }
  load() {
    if (this.ready) return Promise.resolve();
    return (this.chain = this.chain.then(async () => {
      if (this.ready) return;
      try {
        const data = await loadRows('reading', key, this.data, v =>
          readingSchema.parse(v),
        );
        runInAction(() => {
          this.data = data;
          this.ready = true;
          this.notice = '';
        });
      } catch {
        runInAction(() => {
          this.notice = 'Couldn’t read the inbox. Reopen to retry.';
        });
      }
    }));
  }
  // Serialize from the last committed value. A failed write must never become
  // part of the next saved operation, even on quick consecutive taps.
  private write(change: (state: Data) => Data) {
    const result = this.chain.then(async () => {
      if (!this.ready || this.restoring) return false;
      try {
        const next = change(this.data);
        if (
          !indexed &&
          (next.copies.length > 80 ||
            Buffer.byteLength(JSON.stringify(next)) > 1600000)
        ) {
          runInAction(() => {
            this.notice =
              'Copy too large or inbox full. Remove a local copy or save a shorter excerpt.';
          });
          return false;
        }
        // Validate only changed articles. Keep unchanged objects for SQLite deltas.
        const old = new Set(this.data.copies);
        next.copies = next.copies.map(copy =>
          old.has(copy) ? copy : copySchema.parse(copy),
        );
        next.marks = readingSchema.shape.marks.parse(next.marks);
        await saveRows('reading', key, this.data, next);
        runInAction(() => {
          this.data = next;
          this.notice = '';
        });
        return true;
      } catch {
        runInAction(() => {
          this.notice = 'Couldn’t save on this device. Try again.';
        });
        return false;
      }
    });
    this.chain = result.then(() => {});
    return result;
  }
  settled() {
    return this.chain;
  }
  clearMail() {
    this.mailMarks = {};
  }
  set(id: string, flags: Flags) {
    if (id.startsWith('mail:')) {
      this.mailMarks = mark(this.mailMarks, id, flags);
      return Promise.resolve(true);
    }
    return this.write(d => ({...d, marks: mark(d.marks, id, flags)}));
  }
  pin(item: Item, patch: Flags) {
    if (item.kind !== 'RSS' || item.local || !item.id.startsWith('web:'))
      return this.set(item.id, patch);
    return this.write(d => {
      const marks = mark(d.marks, item.id, patch);
      const current = marks[item.id];
      const copies = d.copies.filter(c => c.id !== item.id || !c.pinned);
      if (
        (current.star || current.later || current.folder) &&
        !copies.some(c => c.id === item.id)
      )
        copies.push(copySchema.parse({...item, pinned: true}));
      return {...d, marks, copies};
    });
  }
  layout(compact: boolean) {
    return this.write(d => ({...d, compact}));
  }
  add(copy: Copy) {
    return this.write(d => {
      const old = d.copies.find(c => c.id === copy.id);
      const current =
        old?.offline && !copy.offline
          ? old
          : copy.offline
            ? {...copy, pinned: undefined}
            : copy;
      return {
        ...d,
        copies: [current, ...d.copies.filter(c => c.id !== current.id)],
        marks: mark(d.marks, current.id, {archive: false}),
      };
    });
  }
  remove(id: string) {
    return this.write(d => {
      const marks = {...d.marks};
      delete marks[id];
      return {...d, marks, copies: d.copies.filter(c => c.id !== id)};
    });
  }
}
export const inbox = new ReadingStore();
