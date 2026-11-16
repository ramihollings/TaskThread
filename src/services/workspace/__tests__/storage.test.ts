import {createWorkspaceFileStorage, type WorkspaceFiles} from '../storage';

function filesHarness() {
  const files = new Map<string, string>();
  let failRename = false;
  let failCleanup = false;
  const fs: WorkspaceFiles = {
    exists: async path => path === '/owned' || files.has(path),
    readdir: async path =>
      [...files.keys()]
        .filter(key => key.startsWith(`${path}/`))
        .map(key => key.slice(path.length + 1)),
    stat: async path => ({size: files.get(path)?.length ?? 0}),
    mkdir: async () => {},
    readFile: async path => {
      if (!files.has(path)) {
        throw new Error('Missing');
      }
      return files.get(path)!;
    },
    writeFile: async (path, value) => {
      files.set(path, value);
    },
    moveFile: async (from, to) => {
      if (failRename) {
        throw new Error('Rename failed');
      }
      if (files.has(to)) {
        throw new Error('Destination exists');
      }
      files.set(to, files.get(from)!);
      files.delete(from);
    },
    unlink: async path => {
      if (failCleanup) {
        throw new Error('Cleanup failed');
      }
      files.delete(path);
    },
  };
  return {
    files,
    fs,
    failRename: (value: boolean) => {
      failRename = value;
    },
    failCleanup: (value: boolean) => {
      failCleanup = value;
    },
  };
}

describe('workspace atomic file storage', () => {
  it('retains the previous published snapshot across process interruption and resumes afterward', async () => {
    const disk = filesHarness();
    const storage = createWorkspaceFileStorage('/owned', disk.fs);
    await storage.write('first');
    disk.failRename(true);
    await expect(storage.write('interrupted')).rejects.toThrow('Rename failed');
    expect(await createWorkspaceFileStorage('/owned', disk.fs).read()).toBe(
      'first',
    );
    disk.failRename(false);
    await storage.write('next');
    expect(await storage.read()).toBe('next');
    expect([...disk.files.keys()].some(path => path.endsWith('.part'))).toBe(
      false,
    );
    expect([...disk.files.values()]).toContain('first');
  });

  it('serializes rapid saves and retains only two committed snapshots', async () => {
    const disk = filesHarness();
    const storage = createWorkspaceFileStorage('/owned', disk.fs);
    await Promise.all([
      storage.write('one'),
      storage.write('two'),
      storage.write('three'),
    ]);
    expect(await storage.read()).toBe('three');
    expect([...disk.files.values()].sort()).toEqual(['three', 'two']);
  });

  it('reports cleanup failures as warnings after a successful save', async () => {
    const disk = filesHarness();
    const storage = createWorkspaceFileStorage('/owned', disk.fs);
    await storage.write('one');
    await storage.write('two');
    disk.failCleanup(true);
    const result = await storage.write('three');
    expect(result?.warning).toMatch(/saved/);
    expect(await storage.read()).toBe('three');
  });

  it('ignores unrelated names and rejects oversized metadata before reading it', async () => {
    const disk = filesHarness();
    disk.files.set('/owned/../../secret', 'secret');
    disk.files.set('/owned/workspace-5.json.part', 'partial');
    const storage = createWorkspaceFileStorage('/owned', disk.fs);
    expect(await storage.read()).toBeNull();
    disk.files.set('/owned/workspace-5.json', 'x'.repeat(4 * 1024 * 1024 + 1));
    await expect(storage.read()).rejects.toThrow(/retained/);
    await expect(storage.write('é'.repeat(3 * 1024 * 1024))).rejects.toThrow(
      /full/,
    );
    expect(disk.files.size).toBe(3);
  });
});
