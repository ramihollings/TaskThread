import {Buffer} from 'buffer';
import {z} from 'zod';
import {v4 as uuid} from 'uuid';
import {sha256Hex as hash} from '../../api/providerConnect/sha256';
import {parseSnapshot, type Snapshot} from '../interests/snapshot';

const format = 'task-thread.sync.v1';
const json = JSON.stringify;
const digest = z.string().regex(/^[0-9a-f]{64}$/);
const envelope = z
  .object({
    format: z.literal(format),
    library: z.string().uuid(),
    revision: z.number().int().positive().safe(),
    notebook: z.unknown(),
  })
  .strict();
const checkpoint = envelope.omit({notebook: true}).extend({
  contents: digest,
  rows: z.array(z.tuple([digest, digest])).max(10032),
  synced: z.number().finite(),
});
type Head = z.infer<typeof checkpoint>;
export type Decision = {token: string; keep: 'phone' | 'cloud'};
export class ReviewChanges extends Error {
  constructor(
    public token: string,
    public count: number,
    public examples: {phone: string; cloud: string}[],
  ) {
    super('Review conflicting changes');
  }
}
export class SyncIssue extends Error {}

export function readHead(raw: string | null) {
  if (raw === null) return null;
  return checkpoint.parse(JSON.parse(raw));
}

export function parseBook(raw: string) {
  if (Buffer.byteLength(raw) > 4194304)
    throw new SyncIssue('The notebook exceeds the 4 MiB sync limit.');
  return parseSnapshot(raw, true);
}

// A checkpoint contains hashes only. Deletions are meaningful only after
// both copies acknowledged the row. Never treat a missing file as empty.
export function reconcile(
  raw: string,
  payload: string,
  previous: Head | null,
  decision?: Decision,
) {
  const local = parseBook(raw);
  const remote = payload ? envelope.parse(JSON.parse(payload)) : null;
  if (
    previous &&
    (!remote ||
      remote.library !== previous.library ||
      remote.revision < previous.revision)
  )
    throw new SyncIssue(
      'The cloud file is missing, older or different. Check the file before reconnecting.',
    );
  const other = remote ? parseBook(json(remote.notebook)) : local;
  const theirs = json(other);
  if (
    previous &&
    remote &&
    previous.revision === remote.revision &&
    previous.contents !== hash(theirs)
  )
    throw new SyncIssue(
      'The cloud file changed unexpectedly. No changes made.',
    );
  const base = new Map(previous?.rows);
  const rows: Head['rows'] = [];
  let conflicts = 0;
  const examples: ReviewChanges['examples'] = [];
  function preview(row: unknown) {
    if (!row) return 'Deleted';
    const value = row as {title?: string; text?: string; name?: string};
    const snippet = (value.text ?? value.title ?? value.name ?? '').replace(
      /\s+/g,
      ' ',
    );
    return snippet.length > 100 ? snippet.slice(0, 100) + '…' : snippet;
  }
  function merge<T extends {id: string} | {url: string}>(
    kind: string,
    here: T[],
    there: T[],
  ) {
    const index = (items: T[]) =>
      new Map(
        items.map(item => [
          hash(kind + ('id' in item ? item.id : item.url)),
          item,
        ]),
      );
    const phone = index(here),
      cloud = index(there);
    const out: T[] = [];
    for (const id of new Set([...cloud.keys(), ...phone.keys()])) {
      const a = phone.get(id),
        b = cloud.get(id),
        old = base.get(id);
      const left = a && hash(json(a)),
        right = b && hash(json(b));
      let keepPhone: boolean;
      if (left === right || right === old) keepPhone = true;
      else if (left === old) keepPhone = false;
      else {
        conflicts++;
        if (examples.length < 3)
          examples.push({phone: preview(a), cloud: preview(b)});
        keepPhone = decision?.keep === 'phone';
      }
      const chosen = keepPhone ? a : b;
      if (chosen) {
        out.push(chosen);
        rows.push([id, (keepPhone ? left : right)!]);
      }
    }
    return out;
  }
  const next: Snapshot = {
    sources: merge('source:', local.sources, other.sources),
    saved: merge('story:', local.saved, other.saved),
    notes: merge('note:', local.notes, other.notes).sort(
      (a, b) => b.updated - a.updated,
    ),
  };
  if (conflicts) {
    const token = hash(json([hash(raw), hash(payload), previous?.contents]));
    if (decision?.token !== token)
      throw new ReviewChanges(token, conflicts, examples);
  }
  const value = json(next);
  parseBook(value);
  const changed = !remote || value !== theirs;
  const meta = {
    format,
    library: remote?.library ?? uuid(),
    revision: (remote?.revision ?? 0) + (changed ? 1 : 0),
  };
  const head = checkpoint.parse({
    ...meta,
    contents: hash(value),
    rows,
    synced: Date.now(),
  });
  const upload = changed ? json({...meta, notebook: next}) : null;
  if (upload && Buffer.byteLength(upload) > 4194304)
    throw new SyncIssue('The notebook exceeds the 4 MiB sync limit.');
  return {next: value === json(local) ? null : next, upload, head};
}
