import AsyncStorage from '@react-native-async-storage/async-storage';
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
const schema = z.object({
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
  copies: z.array(copySchema).max(80),
});
type Data = z.infer<typeof schema>;
function mark(marks: Marks, id: string, patch: Flags) {
  const {[id]: old, ...rest} = marks;
  return Object.fromEntries(
    [[id, {...old, ...patch}], ...Object.entries(rest)].slice(0, 600),
  );
}

export class ReadingStore {
  data: Data = {compact: false, marks: {}, copies: []};
  mailMarks: Marks = {};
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
        const raw = await AsyncStorage.getItem(key);
        const data = raw ? schema.parse(JSON.parse(raw)) : this.data;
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
      if (!this.ready) return false;
      try {
        const next = change(this.data);
        const parsed = schema.safeParse(next);
        const raw = parsed.success ? JSON.stringify(parsed.data) : '';
        if (
          next.copies.length > 80 ||
          Buffer.byteLength(raw) > 1600000 ||
          !parsed.success
        ) {
          runInAction(() => {
            this.notice =
              'Copy too large or inbox full. Remove a local copy or save a shorter excerpt.';
          });
          return false;
        }
        await AsyncStorage.setItem(key, raw);
        runInAction(() => {
          this.data = parsed.data;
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
