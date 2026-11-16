import {SpaceStore, inMemorySpaceStorage} from '../store';
import {buildSpaceExport} from '../export';
const input = {
  name: 'Plan',
  kind: 'board' as const,
  description: 'Local plan',
  source: {
    toolkitSlug: 'local',
    label: 'On device',
    connected: false,
    enrichmentNote: '',
  },
  data: [{title: 'Original'}],
};

describe('Space revisions', () => {
  it('versions meaningful content, restores an earlier copy, and survives reload', async () => {
    const storage = inMemorySpaceStorage();
    const store = new SpaceStore(storage);
    await store.load();
    const space = await store.create(input);
    const original = store.getRevisions(space.id)[0];
    await store.applyRefresh(space.id, input.data, 'No changes', 1000);
    await store.setPinned(space.id, false);
    expect(store.getRevisions(space.id)).toHaveLength(1);
    await store.addRow(space.id, {title: 'New work'});
    expect(store.getRevisions(space.id)).toHaveLength(2);
    await store.restoreRevision(space.id, original.id);
    expect(store.getById(space.id)?.data).toEqual(input.data);
    expect(store.getById(space.id)?.pinned).toBe(false);
    expect(store.getRevisions(space.id)).toHaveLength(3);
    const reloaded = new SpaceStore(storage);
    await reloaded.load();
    expect(reloaded.getRevisions(space.id)).toHaveLength(3);
  });
  it('keeps concurrent row edits and prior state on failed saves', async () => {
    const storage = inMemorySpaceStorage();
    const store = new SpaceStore(storage);
    await store.load();
    const space = await store.create(input);
    await Promise.all([
      store.addRow(space.id, {title: 'A'}),
      store.addRow(space.id, {title: 'B'}),
    ]);
    expect(store.getById(space.id)?.data).toHaveLength(3);
    storage.setItem = async () => {
      throw new Error('Disk full');
    };
    await expect(store.rename(space.id, 'Lost')).rejects.toThrow('Disk full');
    expect(store.getById(space.id)?.name).toBe('Plan');
  });
  it('bounds history and escapes exported HTML without a script or remote dependency', async () => {
    const store = new SpaceStore(inMemorySpaceStorage());
    await store.load();
    const space = await store.create({
      ...input,
      name: '<script>bad()</script>',
    });
    for (let index = 0; index < 30; index++) {
      await store.addRow(space.id, {title: String(index)});
    }
    expect(store.getRevisions(space.id).length).toBeLessThanOrEqual(10);
    const html = buildSpaceExport(store.getById(space.id)!, 'html');
    expect(html.mimeType).toBe('text/html');
    expect(html.content).toContain('&lt;script&gt;');
    expect(html.content).not.toContain('<script>');
    expect(html.content).toContain("default-src 'none'");
    expect(buildSpaceExport(space, 'text').content).toContain('Original');
  });
});

it('does not overwrite corrupt history or unreadable rows after a failed load', async () => {
  const storage = inMemorySpaceStorage();
  const store = new SpaceStore(storage);
  await store.load();
  const space = await store.create(input);
  const bad = [{...space, data: [null]}];
  storage.map.set('taskthread.spaces.v1', JSON.stringify(bad));
  await store.load();
  await expect(store.rename(space.id, 'Overwrite')).rejects.toThrow();
  expect(storage.map.get('taskthread.spaces.v1')).toBe(JSON.stringify(bad));
  expect(store.getById(space.id)?.name).toBe('Plan');
});
