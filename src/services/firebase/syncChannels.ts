import {parseSnapshot, type Snapshot} from '../interests/snapshot';
import {interests} from '../interests/store';
import {documentStore} from '../../store/DocumentStore';
import {meetingStore} from '../../store/MeetingStore';
import {documentRepository, parseDocuments} from '../documents/repository';
import {meetingRepository, parseMeetings} from '../meetings/meetingFiles';
import {workspaceStore} from '../../store/WorkspaceStore';
import {memoryStore, type PortableMemory} from '../../store/MemoryStore';
import {chatSessionStore} from '../../store/ChatSessionStore';
import {threadHubStore} from '../../store/ThreadHubStore';
import {skillStore, decode} from '../../store/SkillStore';
import {validateMemoryScope} from '../memory/types';
import {spaceStore, parseStored, portableSpaces} from '../spaces/store';
import type {ThoughtDot} from './mcpDlcAndDots';
import {chatDataset} from './chatSync';
import {
  type Dataset,
  mergeWorkspace,
  parseWorkspace,
  mergeRows,
  syncDataset,
  type Resolve,
} from './workspaceSync';
import {createWorkspaceFileStorage} from '../workspace/storage';
import {DocumentDirectoryPath} from '@dr.pogodin/react-native-fs';

const strings = (v: string[]) =>
  Array.isArray(v) && v.every(s => typeof s === 'string');
function rows<T extends {id: string}>(
  raw: string,
  valid: (row: T) => boolean,
  max = 10000,
): T[] {
  const values: T[] = JSON.parse(raw);
  if (
    !Array.isArray(values) ||
    values.length > max ||
    new Set(values.map(v => v.id)).size !== values.length ||
    !values.every(
      v =>
        typeof v.id === 'string' &&
        /^[a-zA-Z0-9_-]{1,128}$/.test(v.id) &&
        valid(v),
    )
  )
    throw Error('Invalid sync rows');
  return values;
}
export const channels = [
  'workspace',
  'memories',
  'dots',
  'chats',
  'skills',
  'spaces',
  'documents',
  'meetings',
  'interests',
] as const;
export type Channel = (typeof channels)[number];
export async function syncChannel(
  channel: Channel,
  uid: string,
  current: () => void,
  resolution?: Resolve,
) {
  // The local workspace is bound to one account. Baselines include the owner UID.
  const storage = createWorkspaceFileStorage(
    DocumentDirectoryPath + '/sync-v1/' + channel,
    undefined,
    4194304 + 2048,
  );
  const run = <T>(dataset: Omit<Dataset<T>, 'channel'>) =>
    syncDataset(uid, {...dataset, channel}, storage, current, resolution);
  switch (channel) {
    case 'interests':
      // Stop before a remote read if the existing server format cannot hold this library.
      await interests.load();
      interests.snapshot();
      return run<Snapshot>({
        async read() {
          await interests.load();
          return interests.snapshot();
        },
        parse: parseSnapshot,
        merge(base, a, b, choose) {
          const byUrl = <T extends {url: string}>(
            old: T[],
            here: T[],
            there: T[],
            label: string,
          ) =>
            mergeRows(
              old.map(item => ({id: item.url, item})),
              here.map(item => ({id: item.url, item})),
              there.map(item => ({id: item.url, item})),
              choose,
              label,
            ).map(row => row.item);
          return {
            sources: byUrl(
              base?.sources ?? [],
              a.sources,
              b.sources,
              'a subscription',
            ),
            saved: byUrl(base?.saved ?? [], a.saved, b.saved, 'a saved story'),
            notes: mergeRows(
              base?.notes ?? [],
              a.notes,
              b.notes,
              choose,
              'a note',
            ).sort((x, y) => y.updated - x.updated),
          };
        },
        apply: (...args) => interests.applySync(...args),
      });
    case 'documents':
      return run({
        read: () => documentRepository.syncSnapshot(),
        parse: parseDocuments,
        merge: (base, a, b, choose) =>
          mergeRows(base ?? [], a, b, choose, 'a document').sort(
            (x, y) => y.createdAt - x.createdAt,
          ),
        async apply(expected, next, check) {
          await documentRepository.applySync(expected, next, check);
          await documentStore.load();
        },
      });
    case 'meetings':
      return run({
        read: () => meetingRepository.syncSnapshot(),
        parse: parseMeetings,
        merge: (base, a, b, choose) =>
          mergeRows(base ?? [], a, b, choose, 'a meeting').sort(
            (x, y) => y.updatedAt - x.updatedAt,
          ),
        async apply(expected, next, check) {
          await meetingRepository.applySync(expected, next, () => {
            check();
            if (meetingStore.isBusy || meetingStore.dirty)
              throw Error('Capture busy');
          });
          await meetingStore.refreshAfterSync();
        },
      });
    case 'workspace':
      return run({
        parse: parseWorkspace,
        read: () => workspaceStore.syncSnapshot(),
        merge: mergeWorkspace,
        apply: (...args) => workspaceStore.applySync(...args),
      });
    case 'chats':
      return run(chatDataset(chatSessionStore));
    case 'memories':
      return run<PortableMemory[]>({
        read: () => memoryStore.syncSnapshot(),
        parse: raw =>
          rows<PortableMemory>(
            raw,
            m =>
              ['fact', 'preference', 'decision', 'page'].includes(m.kind) &&
              typeof m.title === 'string' &&
              !!m.title.trim() &&
              typeof m.content === 'string' &&
              !!m.content.trim() &&
              strings(m.links) &&
              typeof m.pinnedToIndex === 'boolean' &&
              (!m.sourceSessionId || typeof m.sourceSessionId === 'string') &&
              !!m.scope &&
              validateMemoryScope(m.scope) === m.scope,
          ),
        merge: (base, a, b, choose) =>
          mergeRows(base ?? [], a, b, choose, 'a memory').sort((x, y) =>
            x.id.localeCompare(y.id),
          ),
        apply: (...args) => memoryStore.applySync(...args),
      });
    case 'dots':
      return run<ThoughtDot[]>({
        read: async () => {
          await threadHubStore.load();
          if (threadHubStore.loadFailed) throw Error('Hub unavailable');
          return threadHubStore.dots;
        },
        parse: raw =>
          rows<ThoughtDot>(
            raw,
            d =>
              typeof d.text === 'string' &&
              strings(d.tags) &&
              strings(d.mentions) &&
              strings(d.linkedDotIds) &&
              typeof d.canvasPosition.cluster === 'string' &&
              Number.isFinite(d.canvasPosition.x) &&
              Number.isFinite(d.canvasPosition.y) &&
              Number.isFinite(d.createdAt) &&
              ['idea', 'commitment', 'question', 'reference'].includes(
                d.intent,
              ),
            500,
          ),
        merge: (base, a, b, choose) =>
          mergeRows(base ?? [], a, b, choose, 'a Dot').sort(
            (x, y) => y.createdAt - x.createdAt,
          ),
        apply: (...args) => threadHubStore.applySyncedDots(...args),
      });
    case 'skills':
      return run({
        read: async () => {
          await skillStore.load();
          return skillStore.skills;
        },
        parse: raw =>
          decode(JSON.stringify({version: 1, skills: JSON.parse(raw)})),
        merge: (base, a, b, choose) =>
          mergeRows(base ?? [], a, b, choose, 'a skill'),
        apply: (...args) => skillStore.applySync(...args),
      });
    case 'spaces':
      return run({
        read: () => spaceStore.syncSnapshot(),
        parse: raw => portableSpaces(parseStored(raw)),
        merge: (base, a, b, choose) =>
          mergeRows(base ?? [], a, b, choose, 'a Space'),
        apply: (...args) => spaceStore.applySync(...args),
      });
  }
}
