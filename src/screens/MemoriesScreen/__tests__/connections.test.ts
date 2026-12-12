import type {MemoryRecord} from '../../../services/memory/types';
import {connectionsFor} from '../connections';

const note = (id: string, patch: Partial<MemoryRecord> = {}): MemoryRecord => ({
  id,
  title: id,
  content: '',
  createdAt: 0,
  updatedAt: 0,
  kind: 'fact',
  links: [],
  pinnedToIndex: false,
  scope: 'global',
  ...patch,
});
const scopeOf = (item: MemoryRecord) => item.scope ?? null;

it('resolves links by id, title and wiki markup, including reciprocal links once', () => {
  const root = note('garden', {
    links: ['tools', 'tools', ' Cactus ', 'garden', 'gone'],
    content: 'Water [[Fern]] weekly.',
  });
  const tools = note('tools', {title: 'Spade', links: ['Garden']});
  const cactus = note('succulent', {title: 'Cactus'});
  const fern = note('plant', {title: 'Fern'});
  const soil = note('soil', {content: 'For the [[garden]] in spring.'});
  const edges = connectionsFor(
    root,
    [root, tools, cactus, fern, soil],
    scopeOf,
  );
  expect(edges.map(e => e.note.id)).toEqual([
    'tools',
    'succulent',
    'plant',
    'soil',
  ]);
  expect(edges[0].reason).toBe('Linked both ways');
  expect(edges[3].reason).toBe('Links to this memory');
});

it('keeps project notes private even on exact links, backlinks, shared topics and session matches', () => {
  const root = note('one', {
    scope: 'project:one',
    title: 'Launch',
    links: ['two', 'public'],
    sourceSessionId: 'chat',
  });
  const two = note('two', {
    scope: 'project:two',
    title: 'Launch',
    sourceSessionId: 'chat',
    links: ['one'],
  });
  const list = [root, two, note('public')];
  expect(connectionsFor(root, list, scopeOf)).toEqual([]);
  expect(connectionsFor(two, list, scopeOf)).toEqual([]);
  expect(connectionsFor(root, list, () => null)).toEqual([]);
});

it('does not guess which note an ambiguous title refers to', () => {
  const root = note('one', {content: '[[Trains]]'});
  const two = note('two', {title: 'Trains'});
  const three = note('three', {title: 'trains'});
  expect(connectionsFor(root, [root, two, three], scopeOf)).toEqual([]);
  expect(connectionsFor(root, [root, two], scopeOf)[0].note).toBe(two);
});

it('ranks a limited set of related notes after saved links without writing suggestions', () => {
  const root = note('fern', {sourceSessionId: 'chat'});
  const source = note('spore', {sourceSessionId: 'chat'});
  const linked = note('linked', {links: ['fern']});
  const others = [1, 2, 3, 4].map(i =>
    note('visit' + i, {content: 'Fern', updatedAt: i}),
  );
  const edges = connectionsFor(
    root,
    [root, ...others, source, linked],
    scopeOf,
  );
  expect(edges.map(e => e.note.id)).toEqual([
    'linked',
    'spore',
    'visit4',
    'visit3',
  ]);
  expect(edges[1].reason).toBe('From the same chat');
  expect(edges[2].reason).toContain('fern');
  expect(root.links).toEqual([]);
});
