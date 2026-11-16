import * as RNFS from '@dr.pogodin/react-native-fs';
import {Buffer} from 'buffer';
import {WORKSPACE_LIMITS} from './types';

export interface WorkspaceStorage {
  read(): Promise<string | null>;
  write(value: string): Promise<void | {warning?: string}>;
}

export interface WorkspaceFiles {
  exists(path: string): Promise<boolean>;
  readdir(path: string): Promise<string[]>;
  stat(path: string): Promise<{size: number}>;
  mkdir(
    path: string,
    options?: {NSURLIsExcludedFromBackupKey?: boolean},
  ): Promise<unknown>;
  readFile(path: string, encoding: 'utf8'): Promise<string>;
  writeFile(path: string, value: string, encoding: 'utf8'): Promise<unknown>;
  moveFile(from: string, to: string): Promise<unknown>;
  unlink(path: string): Promise<unknown>;
}

/** An interrupted write can only leave a .part file, never a partial published index. */
export function createWorkspaceFileStorage(
  root = `${RNFS.DocumentDirectoryPath}/workspace`,
  fs: WorkspaceFiles = RNFS,
): WorkspaceStorage {
  let revision = 0;
  let queue: Promise<unknown> = Promise.resolve();
  const names = async () => {
    if (!(await fs.exists(root))) {
      return [];
    }
    return (await fs.readdir(root))
      .filter(name => /^workspace-[0-9]{1,16}\.json$/.test(name))
      .sort((a, b) => Number(b.slice(10, -5)) - Number(a.slice(10, -5)));
  };
  return {
    async read() {
      await queue;
      const files = await names();
      if (!files.length) {
        return null;
      }
      const path = `${root}/${files[0]}`;
      const {size} = await fs.stat(path);
      if (
        !Number.isFinite(size) ||
        size <= 0 ||
        size > WORKSPACE_LIMITS.maxBytes
      ) {
        throw new Error(
          'Saved projects metadata is invalid or too large. Your files have been retained.',
        );
      }
      return fs.readFile(path, 'utf8');
    },
    write(value) {
      const result = queue.then(async () => {
        if (Buffer.byteLength(value, 'utf8') > WORKSPACE_LIMITS.maxBytes) {
          throw new Error(
            'Projects storage is full. Remove finished tasks or unused links before saving more.',
          );
        }
        await fs.mkdir(root, {NSURLIsExcludedFromBackupKey: true});
        const previous = await names();
        revision = Math.max(
          Date.now(),
          revision + 1,
          Number(previous[0]?.slice(10, -5) ?? 0) + 1,
        );
        if (!Number.isSafeInteger(revision)) {
          throw new Error(
            'Projects storage version is invalid. Your files have been retained.',
          );
        }
        const path = `${root}/workspace-${revision}.json`;
        await fs.writeFile(`${path}.part`, value, 'utf8');
        await fs.moveFile(`${path}.part`, path);
        // Keep the immediately previous committed snapshot for recovery.
        // Cleanup is best effort after publication; it cannot roll back a save.
        let warning: string | undefined;
        const obsolete = previous.slice(1);
        try {
          const parts = (await fs.readdir(root)).filter(name =>
            /^workspace-[0-9]{1,16}\.json\.part$/.test(name),
          );
          obsolete.push(...parts);
        } catch {
          warning =
            'Projects saved, but older metadata could not be cleaned up.';
        }
        for (const name of obsolete) {
          try {
            await fs.unlink(`${root}/${name}`);
          } catch {
            warning =
              'Projects saved, but older metadata could not be cleaned up.';
          }
        }
        return {warning};
      });
      queue = result.catch(() => {});
      return result;
    },
  };
}
