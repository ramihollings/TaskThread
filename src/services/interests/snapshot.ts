import {z} from 'zod';
import {MAX_FEEDS, safe} from './feed';
const address = z
  .string()
  .max(2048)
  .refine(v => !!v && safe(v) === v);
const source = z.object({name: z.string().min(1).max(256), url: address});
export const story = z.object({
  source,
  title: z.string().min(1).max(180),
  url: address,
  summary: z.string().max(350),
  image: z.union([address, z.literal('')]),
  date: z.number().finite(),
});
export const note = z.object({
  id: z.string().min(1).max(80),
  text: z.string().trim().min(1).max(4000),
  updated: z.number().finite(),
});
export class NotebookSyncCapacityError extends Error {
  constructor() {
    super(
      'Notebook sync supports up to 150 notes and 40 saved stories. Your larger library stays on this phone.',
    );
  }
}
const schema = z.object({
  sources: z.array(source).max(MAX_FEEDS),
  saved: z.array(story).max(40),
  notes: z.array(note).max(150),
});
const personal = schema.extend({
  saved: z.array(story).max(5000),
  notes: z.array(note).max(5000),
});
export type Snapshot = z.infer<typeof schema>;
export type Note = z.infer<typeof note>;
export function parseSnapshot(raw: string, usePersonalCloud = false): Snapshot {
  const result = (usePersonalCloud ? personal : schema).parse(JSON.parse(raw));
  for (const keys of [
    result.sources.map(s => s.url),
    result.saved.map(s => s.url),
    result.notes.map(n => n.id),
  ]) {
    if (new Set(keys).size !== keys.length) throw Error('Duplicate item');
  }
  return result;
}
