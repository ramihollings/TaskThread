import {Buffer} from 'buffer';
import {firebaseNativeBridge as bridge} from './firebaseNativeBridge';
import {verifyAccount} from './deviceDraft';
import {assertContentNetworkAllowed} from '../privacy/contentPolicy';
import type {WorkspaceStorage} from '../workspace/storage';
import {
  emptyWorkspace,
  parseWorkspaceSnapshot,
  type WorkspaceSnapshot,
} from '../workspace/types';

export type Choice = 'local' | 'remote';
export class SyncConflict extends Error {
  constructor(
    public channel: string,
    public revision: number,
    public local: string,
    public label: string,
  ) {
    super('Both devices changed ' + label);
  }
}
export type Resolve = {conflict: SyncConflict; choice: Choice};
export type Dataset<T> = {
  channel: string;
  read: () => Promise<T>;
  parse: (raw: string) => T;
  merge: (
    base: T | null,
    local: T,
    remote: T,
    choose: (label: string) => Choice,
  ) => T;
  apply: (expected: string, next: T, current: () => void) => Promise<void>;
};
const json = JSON.stringify;
export function mergeRows<T extends {id: string}>(
  base: T[],
  local: T[],
  remote: T[],
  choose: (label: string) => Choice,
  label: string,
  key = (r: T) => r.id,
): T[] {
  const index = (rows: T[]) => new Map(rows.map(r => [key(r), r]));
  const old = index(base),
    here = index(local),
    there = index(remote);
  const result: T[] = [];
  for (const id of new Set([...there.keys(), ...here.keys()])) {
    const a = here.get(id),
      b = there.get(id),
      prev = old.get(id);
    const selected =
      json(a) === json(b) || json(b) === json(prev)
        ? a
        : json(a) === json(prev)
          ? b
          : choose(label) === 'local'
            ? a
            : b;
    if (selected) result.push(selected);
  }
  return result;
}
export const mergeWorkspace: Dataset<WorkspaceSnapshot>['merge'] = (
  base,
  here,
  there,
  choose,
) => {
  const prev = base ?? emptyWorkspace();
  const projects = mergeRows(
    prev.projects,
    here.projects,
    there.projects,
    choose,
    'a project',
  );
  const ids = new Set(projects.map(p => p.id));
  const normalize = <T extends {projectId: string | null}>(t: T) =>
    t.projectId && !ids.has(t.projectId) ? {...t, projectId: null} : t;
  return {
    version: 1,
    activeProjectId: null,
    projects,
    tasks: mergeRows(prev.tasks, here.tasks, there.tasks, choose, 'a task').map(
      normalize,
    ),
    resources: mergeRows(
      prev.resources,
      here.resources,
      there.resources,
      choose,
      'a project link',
      r => r.kind + ':' + r.id,
    ).filter(r => ids.has(r.projectId)),
    activity: mergeRows(
      prev.activity,
      here.activity,
      there.activity,
      () => 'local',
      'activity',
    )
      .map(normalize)
      .sort((a, b) => b.at - a.at)
      .slice(0, 250),
  };
};
export function parseWorkspace(raw: string) {
  const parsed = parseWorkspaceSnapshot(raw);
  return {...parsed, activeProjectId: null};
}

type Head = {revision: number; count: number; version: number};
type Part = {revision: number; data: string};
const invalid = () =>
  new Error('Incomplete or unsupported sync data. Local changes kept.');
// Only the small header is fetched on idle checks. Each channel has its own
// acknowledged baseline. Missing rows are deletions only relative to that baseline.
export async function syncDataset<T>(
  uid: string,
  set: Dataset<T>,
  storage: WorkspaceStorage,
  check: () => void,
  resolution?: Resolve,
) {
  const current = () => {
    assertContentNetworkAllowed('Workspace sync');
    check();
  };
  current();
  await verifyAccount(uid);
  const path = 'users/' + uid + '/syncHeads';
  const saved = await storage.read();
  const prior = saved ? JSON.parse(saved) : null;
  if (
    saved &&
    (!prior ||
      prior.uid !== uid ||
      !Number.isSafeInteger(prior.revision) ||
      prior.revision < 0 ||
      prior.value == null)
  )
    throw invalid();
  const base = prior ? set.parse(json(prior.value)) : null;
  current();
  const head = await bridge.firestoreGetDoc<Head>(path, set.channel);
  let revision = head?.revision ?? 0;
  if (
    (head &&
      (head.version !== 1 ||
        !Number.isSafeInteger(revision) ||
        revision <= 0 ||
        !Number.isInteger(head.count) ||
        head.count < 1 ||
        head.count > 10)) ||
    revision < (prior?.revision ?? 0)
  )
    throw invalid();
  let cloud = base;
  if (head && revision !== prior?.revision) {
    let encoded = '';
    for (let i = 0; i < head.count; i++) {
      current();
      const p = await bridge.firestoreGetDoc<Part>(
        path + '/' + set.channel + '/parts',
        String(i),
      );
      if (
        !p ||
        p.revision !== revision ||
        typeof p.data !== 'string' ||
        p.data.length > 640000 ||
        !p.data
      )
        throw invalid();
      encoded += p.data;
    }
    cloud = set.parse(Buffer.from(encoded, 'base64').toString('utf8'));
  }
  current();
  const raw = json(await set.read());
  const local = set.parse(raw);
  const choose = (label: string) => {
    const c = resolution?.conflict;
    if (
      c &&
      c.channel === set.channel &&
      c.revision === revision &&
      c.local === raw
    )
      return resolution!.choice;
    throw new SyncConflict(set.channel, revision, raw, label);
  };
  const merged =
    cloud === null
      ? local
      : set.parse(json(set.merge(base, local, cloud, choose)));
  const value = json(merged);
  if (Buffer.byteLength(value) > 4194304)
    throw new Error('Sync size limit reached');
  if (value !== json(cloud)) {
    await verifyAccount(uid);
    current();
    const encoded = Buffer.from(value).toString('base64');
    const parts: string[] = [];
    for (let i = 0; i < encoded.length; i += 640000)
      parts.push(encoded.slice(i, i + 640000));
    if (
      !parts ||
      !(await bridge.firestoreSetDoc(path, set.channel, {
        revision: ++revision,
        parts,
      }))
    )
      throw invalid();
  }
  await verifyAccount(uid);
  current();
  if (raw !== value) await set.apply(raw, merged, current);
  current();
  if (prior?.revision !== revision)
    await storage.write(json({uid, revision, value: merged}));
  return revision;
}
