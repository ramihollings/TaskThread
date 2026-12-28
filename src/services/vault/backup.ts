import {z} from 'zod';
import {Buffer} from 'buffer';
import {runInAction} from 'mobx';
import {pick, saveDocuments, types} from '@react-native-documents/picker';
import * as fs from '@dr.pogodin/react-native-fs';
import vault from '../../specs/NativeKnowledgeVault';
import {bookSettled, interests} from '../interests/store';
import {inbox, readingSchema} from '../inbox/store';
import {livingSchema, reconcileLiving} from '../living';
import {
  agentCollectionsSchema,
  pruneCollections,
} from '../notebook/collections';
import {note, story} from '../interests/snapshot';
import {commit, patch} from './rows';

const archive = z
  .object({
    format: z.literal('task-thread.library.v1'),
    notes: z.array(note),
    saved: z.array(story),
    living: livingSchema.optional(),
    collections: agentCollectionsSchema.optional(),
    reading: readingSchema,
  })
  .strict();

export function parseArchive(raw: string) {
  const value = archive.parse(JSON.parse(raw));
  const {notes, saved, reading} = value;
  for (const ids of [
    notes.map(n => n.id),
    saved.map(s => s.url),
    reading.copies.map(c => c.id),
  ])
    if (new Set(ids).size !== ids.length) throw Error('Duplicate ID');
  return value;
}

async function ready() {
  await Promise.all([interests.load(), inbox.load()]);
  await Promise.all([bookSettled(), inbox.settled()]);
  if (!interests.ready || !inbox.ready || interests.busy || interests.restoring)
    throw Error('Library busy');
}

export async function saveArchive(passphrase: string) {
  await ready();
  // Positive allowlist. No network permissions, accounts, mail or file paths.
  const {notes, saved, living, collections} = interests.data;
  const value = archive.parse({
    format: 'task-thread.library.v1',
    notes,
    saved,
    living,
    collections,
    reading: inbox.data,
  });
  const raw = JSON.stringify(value);
  if (Buffer.byteLength(raw) > 16 * 1024 * 1024)
    throw Error('Archive too large');
  const path = await vault!.encryptArchive(raw, passphrase);
  try {
    const [result] = await saveDocuments({
      sourceUris: [encodeURI('file://' + path)],
      fileName:
        'Task-Thread-' + new Date().toISOString().slice(0, 10) + '.ttbackup',
      mimeType: 'application/octet-stream',
    });
    if (!result?.uri || result.error) throw Error('Not saved');
  } finally {
    await fs.unlink(path).catch(() => {});
  }
}

export async function openArchive(passphrase: string) {
  const [selected] = await pick({
    type: types.allFiles,
    allowMultiSelection: false,
  });
  if (!selected?.uri) throw Error('No selection');
  return parseArchive(await vault!.decryptArchive(selected.uri, passphrase));
}

// Restore both stores in one native SQLite transaction. Refuse to overwrite
// personal material or use a file to grant feed, sync or image permissions.
export async function restoreArchive(
  value: ReturnType<typeof parseArchive>,
  canRestore: () => boolean,
) {
  await ready();
  if (!canRestore()) throw Error('Disable sync first');
  runInAction(() => {
    interests.restoring = true;
    inbox.restoring = true;
  });
  try {
    await Promise.all([bookSettled(), inbox.settled()]);
    const old = interests.data;
    const before = inbox.data;
    if (
      !canRestore() ||
      interests.busy ||
      old.notes.length ||
      old.saved.length ||
      old.collections?.length ||
      old.living ||
      before.copies.length ||
      Object.keys(before.marks).length
    )
      throw Error('Use an empty library');
    const {notes, saved, reading} = value;
    const next = {
      ...old,
      notes,
      saved,
      living: reconcileLiving(value.living, value),
      collections: pruneCollections(value.collections, value),
      autoImages: false,
    };
    await commit(patch('book', old, next), patch('reading', before, reading));
    runInAction(() => {
      interests.data = next;
      inbox.data = reading;
    });
  } finally {
    runInAction(() => {
      interests.restoring = false;
      inbox.restoring = false;
    });
  }
}
