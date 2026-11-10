import {
  buildMemoryIndex,
  countLines,
  memorySystemMessage,
  utf8ByteLength,
} from '../memoryIndex';
import {
  MEMORY_INDEX_MAX_BYTES,
  MEMORY_INDEX_MAX_LINES,
  type MemoryRecord,
} from '../types';

function record(overrides: Partial<MemoryRecord> = {}): MemoryRecord {
  return {
    id: `mem-${Math.random().toString(36).slice(2)}`,
    kind: 'fact',
    title: 'title',
    content: 'content',
    links: [],
    pinnedToIndex: false,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('utf8ByteLength', () => {
  it('counts ASCII as one byte per char', () => {
    expect(utf8ByteLength('hello')).toBe(5);
  });

  it('counts multi-byte characters', () => {
    expect(utf8ByteLength('é')).toBe(2);
    expect(utf8ByteLength('€')).toBe(3);
    expect(utf8ByteLength('😀')).toBe(4);
  });
});

describe('buildMemoryIndex', () => {
  it('returns empty string when there are no memories', () => {
    expect(buildMemoryIndex([])).toBe('');
  });

  it('renders pinned memories first, most recently updated first', () => {
    const index = buildMemoryIndex([
      record({title: 'Old fact', updatedAt: 100, pinnedToIndex: false}),
      record({title: 'Pinned new', updatedAt: 300, pinnedToIndex: true}),
      record({title: 'Pinned old', updatedAt: 200, pinnedToIndex: true}),
      record({title: 'Unpinned new', updatedAt: 400, pinnedToIndex: false}),
    ]);
    const lines = index.split('\n');
    expect(lines[0]).toBe('Things to remember about the user:');
    expect(lines[1]).toContain('Pinned new');
    expect(lines[2]).toContain('Pinned old');
    expect(lines[3]).toContain('Unpinned new');
    expect(lines[4]).toContain('Old fact');
  });

  it('labels kinds and renders wiki links', () => {
    const index = buildMemoryIndex([
      record({
        kind: 'page',
        title: 'Weekend trips',
        content: 'Prefers trains over flights.',
        links: ['Trains', 'Packing list'],
      }),
    ]);
    expect(index).toContain('[Page] Weekend trips: Prefers trains over flights.');
    expect(index).toContain('(see also: Trains, Packing list)');
  });

  it('never exceeds the 200-line ceiling', () => {
    const many = Array.from({length: 300}, (_, i) =>
      record({title: `Fact ${i}`, content: `line one\nline two`, updatedAt: i}),
    );
    const index = buildMemoryIndex(many);
    expect(countLines(index)).toBeLessThanOrEqual(MEMORY_INDEX_MAX_LINES);
  });

  it('never exceeds the 25 KB ceiling', () => {
    const big = Array.from({length: 50}, (_, i) =>
      record({title: `Fact ${i}`, content: 'x'.repeat(2000), updatedAt: i}),
    );
    const index = buildMemoryIndex(big);
    expect(utf8ByteLength(index)).toBeLessThanOrEqual(MEMORY_INDEX_MAX_BYTES);
  });

  it('respects a smaller caller-supplied cap', () => {
    const memories = [
      record({title: 'First', updatedAt: 3}),
      record({title: 'Second', updatedAt: 2}),
      record({title: 'Third', updatedAt: 1}),
    ];
    const index = buildMemoryIndex(memories, {maxLines: 2, maxBytes: 1024});
    // Header + one entry fit in 2 lines; the rest are dropped whole.
    expect(index).toContain('First');
    expect(index).not.toContain('Second');
    expect(countLines(index)).toBeLessThanOrEqual(2);
  });

  it('truncates a single oversized entry instead of returning empty', () => {
    const index = buildMemoryIndex([
      record({title: 'Huge', content: 'y'.repeat(100_000)}),
    ]);
    expect(index.length).toBeGreaterThan(0);
    expect(utf8ByteLength(index)).toBeLessThanOrEqual(MEMORY_INDEX_MAX_BYTES);
    expect(index).toContain('Huge');
  });

  it('handles multi-byte content within the byte cap', () => {
    const index = buildMemoryIndex(
      [record({title: 'Emoji', content: '😀'.repeat(10_000)})],
      {maxBytes: 100},
    );
    expect(utf8ByteLength(index)).toBeLessThanOrEqual(100);
    // No dangling surrogate at the cut.
    expect(/[\uD800-\uDBFF]$/.test(index)).toBe(false);
  });
});

describe('memorySystemMessage', () => {
  it('returns null for an empty index so sessions behave as before', () => {
    expect(memorySystemMessage('')).toBeNull();
    expect(memorySystemMessage('   \n  ')).toBeNull();
  });

  it('wraps a non-empty index as a system message', () => {
    const msg = memorySystemMessage('Things to remember about the user:\n- x');
    expect(msg?.role).toBe('system');
    expect(msg?.content).toContain('Things to remember about the user:');
    expect(msg?.content).toContain('correct them if the user says otherwise');
  });
});
