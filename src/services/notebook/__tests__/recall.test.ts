import {
  collections,
  entry,
  generalMemories,
  noteEntry,
  related,
  searchEntries,
  candidates,
} from '../recall';
import {revisit, ReviewHistory} from '../revisit';
import type {MemoryRecord} from '../../memory/types';
import type {WorkspaceTask} from '../../workspace/types';
import AsyncStorage from '@react-native-async-storage/async-storage';

const day = 86400000;
const now = new Date(2026, 4, 20, 14).getTime();
const note = (id: string, text: string, days = 10) => ({
  id,
  text,
  updated: now - days * day,
});
const basil = note('1', 'Buy seeds #basil');
const tomato = note('2', 'Tomatoes in containers');
const ticket = note('3', 'Hotel in Tokyo #basilisk');
const entries = [basil, tomato, ticket].map(noteEntry);

it('organizes by tags, concepts and repeated terms without rewriting notes', () => {
  const saved = JSON.stringify(entries);
  const groups = collections(entries);
  expect(groups.find(g => g.label === 'Garden')?.keys.size).toBe(2);
  expect(groups.find(g => g.label === '#basil')?.keys.size).toBe(1);
  expect(JSON.stringify(entries)).toBe(saved);
  const names = [note('a', 'Orion roadmap'), note('b', 'Orion funding')].map(
    noteEntry,
  );
  expect(collections(names)[0].label).toBe('orion');
  expect(collections(names.slice(0, 1))).toEqual([]);
});
it('keeps tags precise and ranks literal matches before semantic ones', () => {
  const scores = new Map([
    [entries[0].key, 0.51],
    [entries[2].key, 0.91],
  ]);
  expect(searchEntries(entries, '#basil', scores).map(h => h.entry.id)).toEqual(
    ['1'],
  );
  expect(
    searchEntries(entries, 'Tomatoes', scores).map(h => h.entry.id),
  ).toEqual(['2', '3', '1']);
  expect(searchEntries(entries, 'vacation')[0].entry.id).toBe('3');
  expect(
    searchEntries(entries, 'stuff', new Map([[entries[0].key, 0.1]])),
  ).toHaveLength(0);
});
it('connects to other kinds by concept, not to itself or identical clips', () => {
  const linked = entry('Task', '1', {}, 'Get pots for seedlings', now);
  const matches = related(entries[0], [
    ...entries,
    linked,
    noteEntry({...basil, id: 'copy'}),
  ]);
  expect(matches.map(h => h.entry.kind)).toEqual(['Task', 'Note']);
  expect(matches[0].why).toBe('Garden');
});
it('does not expose project or legacy linked memories in general recall', () => {
  const rows = [
    {id: 'g', scope: 'global'},
    {id: 'p', scope: 'project:secret'},
    {id: 'l', sourceSessionId: 'private'},
    {id: 'linked'},
  ].map(r => ({
    ...r,
    title: 'Stuff',
    content: 'saved',
    updatedAt: now,
  })) as MemoryRecord[];
  const memories = generalMemories(rows, (_, id) =>
    ['private', 'linked'].includes(id),
  );
  expect(memories.map(e => e.id)).toEqual(['g']);
  expect(searchEntries(memories, '')).toEqual([]);
  expect(searchEntries(memories, 'saved')[0].entry.id).toBe('g');
});
it('bounds embedding work but preserves old notes and full text matching', () => {
  const tasks = Array.from({length: 300}, (_, i) =>
    entry('Task', String(i), {}, 'Task ' + i, now + i),
  );
  const all = [...tasks, ...entries];
  expect(candidates(all)).toHaveLength(256);
  expect(candidates(all)[0].id).toBe(entries[0].key);
  expect(searchEntries(all, 'Task 0')[0].entry.id).toBe('0');
});
it('prefers relevant dormant notes, respects pauses and avoids recent material', () => {
  const old = note('4', 'Old address', 54);
  const task = {
    id: 'task',
    title: 'Reserve Tokyo flight',
    updatedAt: now,
  } as WorkspaceTask;
  const context = {
    notes: [old, ticket, note('new', 'Tokyo itinerary', 2)],
    saved: [],
    tasks: [task],
  };
  expect(revisit(context, {paused: {}}, now)?.note).toBe(ticket);
  expect(revisit(context, {paused: {'3': now + day}}, now)?.note).toBe(old);
  expect(
    revisit({...context, notes: [basil]}, {paused: {}}, now),
  ).toBeUndefined();
});
it('keeps one suggestion per day and persists a two-week pause locally', async () => {
  const history = new ReviewHistory();
  await history.load();
  history.shown('1', now);
  const context = {
    notes: [basil, note('old', 'old item', 60)],
    saved: [],
    tasks: [],
  };
  expect(revisit(context, history.data, now)?.note.id).toBe('1');
  await history.pause('1', now);
  expect(revisit(context, history.data, now)).toBeUndefined();
  expect(revisit(context, history.data, now + day)?.note.id).toBe('old');
  expect(history.data.paused['1']).toBe(now + 14 * day);
  expect(
    JSON.stringify(jest.mocked(AsyncStorage.setItem).mock.calls),
  ).not.toContain('seeds');
});
it('rotates old items and avoids repeated resurfacing before a fortnight', () => {
  const a = note('a', 'Old material', 46);
  const b = note('b', 'Another item', 42);
  const h = {shown: {id: 'a', at: now}, paused: {}};
  const data = {notes: [a, b], tasks: [], saved: []};
  expect(revisit(data, h, now)?.note.id).toBe('a');
  expect(revisit(data, h, now + day)?.note.id).toBe('b');
  expect(revisit({...data, notes: [a]}, h, now + day)).toBeUndefined();
  expect(revisit(data, h, now + 14 * day)?.note.id).toBe('a');
});
