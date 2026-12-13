import * as RNFS from '@dr.pogodin/react-native-fs';
import {Buffer} from 'buffer';
import {validateReview, EMPTY_REVIEW, type MeetingReview} from './review';

export const MAX_SAVED_MEETINGS = 100;
export const MAX_TRANSCRIPT_CHARS = 500_000;
export const MEETINGS_STORAGE_KEY = 'taskthread.meetings.v1';

export interface MeetingRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  durationMs: number;
  directory: string;
  audioPaths: string[];
  originalPath?: string;
  transcriptPath?: string;
  summaryPath?: string;
  reviewPath?: string;
}

export type PortableMeeting = Pick<
  MeetingRecord,
  'id' | 'title' | 'createdAt' | 'updatedAt' | 'durationMs'
> & {transcript: string; summary: string; review: MeetingReview | null};
export function parseMeetings(raw: string): PortableMeeting[] {
  const meetings: PortableMeeting[] = JSON.parse(raw);
  if (
    !Array.isArray(meetings) ||
    meetings.length > MAX_SAVED_MEETINGS ||
    new Set(meetings.map(m => m.id)).size !== meetings.length
  )
    throw Error('Invalid meetings');
  for (const m of meetings) {
    if (
      typeof m.id !== 'string' ||
      !/^[a-z0-9-]{1,120}$/.test(m.id) ||
      typeof m.title !== 'string' ||
      m.title.length > 160 ||
      ![m.durationMs, m.createdAt, m.updatedAt].every(
        n => Number.isFinite(n) && n >= 0,
      ) ||
      ![m.transcript, m.summary].every(
        t => typeof t === 'string' && t.length <= MAX_TRANSCRIPT_CHARS,
      )
    )
      throw Error('Invalid meeting');
    if (m.review !== null) m.review = validateReview(m.review, m.durationMs);
  }
  return meetings;
}
export interface MeetingFiles {
  readdir?(path: string): Promise<string[]>;
  stat?(path: string): Promise<{size: number}>;
  read?(
    path: string,
    length: number,
    position: number,
    encoding: 'base64',
  ): Promise<string>;
  mkdir(
    path: string,
    options?: {NSURLIsExcludedFromBackupKey?: boolean},
  ): Promise<unknown>;
  writeFile(path: string, text: string, encoding: 'utf8'): Promise<unknown>;
  readFile(path: string, encoding: 'utf8'): Promise<string>;
  unlink(path: string): Promise<unknown>;
  exists(path: string): Promise<boolean>;
}

export interface MeetingRepositoryDeps {
  fs: MeetingFiles;
  storage: {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<unknown>;
  };
  root: string;
}

export interface MeetingIndexFiles extends MeetingFiles {
  readdir(path: string): Promise<string[]>;
  moveFile(from: string, to: string): Promise<unknown>;
}

/** Versioned rename publishes the index without overwriting an existing file. */
export function createMeetingFileIndexStorage(
  root: string,
  fs: MeetingIndexFiles = RNFS,
): MeetingRepositoryDeps['storage'] {
  let version = 0;
  const names = async () => {
    if (!(await fs.exists(root))) {
      return [] as string[];
    }
    return (await fs.readdir(root))
      .filter(name => /^index-\d+\.json$/.test(name))
      .sort((a, b) => Number(b.slice(6, -5)) - Number(a.slice(6, -5)));
  };
  return {
    async getItem() {
      const indexes = await names();
      if (!indexes.length) {
        return null;
      }
      version = Number(indexes[0].slice(6, -5));
      return fs.readFile(`${root}/${indexes[0]}`, 'utf8');
    },
    async setItem(_key, value) {
      await fs.mkdir(root, {NSURLIsExcludedFromBackupKey: true});
      const previous = await names();
      version = Math.max(
        Date.now(),
        version + 1,
        ...previous.map(name => Number(name.slice(6, -5)) + 1),
      );
      const path = `${root}/index-${version}.json`;
      await fs.writeFile(`${path}.part`, value, 'utf8');
      await fs.moveFile(`${path}.part`, path);
      let warning: string | undefined;
      for (const name of previous) {
        try {
          await fs.unlink(`${root}/${name}`);
        } catch {
          warning =
            'Capture saved, but older metadata could not be cleaned up. Free device storage and try saving again.';
        }
      }
      return {warning};
    },
  };
}

/** Audio and text live in app-owned files; only bounded metadata enters storage. */
export class MeetingRepository {
  lastWarning: string | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private serial = 0;
  private readonly deps: MeetingRepositoryDeps;

  constructor(deps?: MeetingRepositoryDeps) {
    const root = `${RNFS.DocumentDirectoryPath}/meetings`;
    this.deps = deps ?? {
      fs: RNFS,
      storage: createMeetingFileIndexStorage(root),
      root,
    };
  }

  private exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation);
    this.queue = result.catch(() => {});
    return result;
  }

  private async readIndex(): Promise<MeetingRecord[]> {
    const raw = await this.deps.storage.getItem(MEETINGS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length > MAX_SAVED_MEETINGS) {
      throw new Error(
        'Saved captures index is invalid. Your files have been retained.',
      );
    }
    for (const item of parsed) {
      if (
        !item ||
        typeof item.id !== 'string' ||
        !/^[a-z0-9-]+$/.test(item.id) ||
        item.directory !== `${this.deps.root}/${item.id}` ||
        typeof item.title !== 'string' ||
        !Array.isArray(item.audioPaths) ||
        item.audioPaths.length > 21 ||
        !Number.isFinite(item.durationMs)
      ) {
        throw new Error(
          'Saved captures index is invalid. Your files have been retained.',
        );
      }
      for (const path of [
        ...item.audioPaths,
        item.originalPath,
        item.transcriptPath,
        item.summaryPath,
        item.reviewPath,
      ].filter(Boolean)) {
        this.assertOwned(item, path);
      }
    }
    return parsed as MeetingRecord[];
  }

  private assertOwned(record: MeetingRecord, path: string): void {
    if (
      typeof path !== 'string' ||
      !path.startsWith(`${record.directory}/`) ||
      path.endsWith('/') ||
      path.includes('\\') ||
      path.includes('\0') ||
      /%(?:2e|2f|5c|00)/i.test(path) ||
      path.split('/').some(component => component === '.' || component === '..')
    ) {
      throw new Error('Capture files must stay inside their owned directory.');
    }
  }

  private async writeIndex(items: MeetingRecord[]): Promise<void> {
    const result = await this.deps.storage.setItem(
      MEETINGS_STORAGE_KEY,
      JSON.stringify(items),
    );
    this.lastWarning =
      result && typeof result === 'object' && 'warning' in result
        ? String(result.warning ?? '') || null
        : null;
  }

  async list(): Promise<MeetingRecord[]> {
    await this.queue;
    return this.readIndex();
  }

  /** Discover only finalized bounded WAVs after an interrupted app process. */
  recoverRecordings(): Promise<number> {
    return this.exclusive(async () => {
      const {fs} = this.deps;
      if (!fs.readdir || !fs.stat || !fs.read) {
        return 0;
      }
      const items = await this.readIndex();
      let recovered = 0;
      for (const item of items) {
        if (
          item.audioPaths.length ||
          item.originalPath ||
          !(await fs.exists(item.directory))
        ) {
          continue;
        }
        let durationMs = 0;
        const paths: string[] = [];
        const names = (await fs.readdir(item.directory))
          .filter(name => /^recording-\d{3}\.wav$/.test(name))
          .sort()
          .slice(0, 20);
        for (const name of names) {
          const path = `${item.directory}/${name}`;
          const {size} = await fs.stat(path);
          if (size < 46 || size > 5_760_044) {
            continue;
          }
          const header = Buffer.from(
            await fs.read(path, 44, 0, 'base64'),
            'base64',
          );
          if (
            header.length !== 44 ||
            header.toString('ascii', 0, 4) !== 'RIFF' ||
            header.toString('ascii', 8, 12) !== 'WAVE' ||
            header.readUInt16LE(20) !== 1 ||
            header.readUInt16LE(22) !== 1 ||
            header.readUInt32LE(24) !== 16000 ||
            header.readUInt16LE(34) !== 16 ||
            header.toString('ascii', 36, 40) !== 'data'
          ) {
            continue;
          }
          const bytes = header.readUInt32LE(40);
          if (!bytes || bytes % 2 || bytes + 44 !== size) {
            continue;
          }
          paths.push(path);
          durationMs += bytes / 32;
        }
        if (paths.length) {
          item.audioPaths = paths;
          item.durationMs = durationMs;
          recovered += paths.length;
        }
      }
      if (recovered) {
        await this.writeIndex(items);
      }
      return recovered;
    });
  }

  create(title: string): Promise<MeetingRecord> {
    return this.exclusive(async () => {
      const items = await this.readIndex();
      if (items.length >= MAX_SAVED_MEETINGS) {
        throw new Error(
          'Capture history is full. Delete an older capture before creating another.',
        );
      }
      const now = Date.now();
      const id = `${now.toString(36)}-${(++this.serial).toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
      const item: MeetingRecord = {
        id,
        title: title.trim().slice(0, 160) || 'Untitled meeting',
        directory: `${this.deps.root}/${id}`,
        createdAt: now,
        updatedAt: now,
        durationMs: 0,
        audioPaths: [],
      };
      await this.deps.fs.mkdir(item.directory, {
        NSURLIsExcludedFromBackupKey: true,
      });
      await this.writeIndex([item, ...items]);
      return item;
    });
  }

  private update(
    id: string,
    edit: (item: MeetingRecord) => Promise<MeetingRecord>,
    afterPublish?: (
      previous: MeetingRecord,
      updated: MeetingRecord,
    ) => Promise<void>,
  ): Promise<MeetingRecord> {
    return this.exclusive(async () => {
      const items = await this.readIndex();
      const current = items.find(item => item.id === id);
      if (!current) {
        throw new Error('This capture could not be found.');
      }
      const updated = await edit({
        ...current,
        audioPaths: [...current.audioPaths],
      });
      updated.updatedAt = Date.now();
      await this.writeIndex(
        items.map(item => (item.id === id ? updated : item)),
      );
      if (afterPublish) {
        try {
          await afterPublish(current, updated);
        } catch {
          this.lastWarning =
            'Text saved, but its previous file could not be removed. Delete this capture to remove all retained versions.';
        }
      }
      return updated;
    });
  }

  setAudio(
    id: string,
    paths: string[],
    durationMs: number,
    originalPath?: string,
  ): Promise<MeetingRecord> {
    return this.update(id, async item => {
      if (paths.length > 21 || durationMs < 0 || durationMs > 3_600_000) {
        throw new Error('Capture exceeds the 60-minute limit.');
      }
      for (const path of [...paths, ...(originalPath ? [originalPath] : [])]) {
        this.assertOwned(item, path);
      }
      return {
        ...item,
        audioPaths: paths,
        durationMs,
        ...(originalPath ? {originalPath} : {}),
      };
    });
  }

  private saveText(
    id: string,
    text: string,
    field: 'transcriptPath' | 'summaryPath',
    review?: MeetingReview,
  ): Promise<MeetingRecord> {
    if (text.length > MAX_TRANSCRIPT_CHARS) {
      return Promise.reject(
        new Error('This text exceeds the saved capture limit.'),
      );
    }
    return this.update(
      id,
      async item => {
        // A fresh filename makes publishing the index the commit point. A failed
        // storage write never destroys the previous saved text.
        const path = `${item.directory}/${field}-${Date.now()}-${++this.serial}.txt`;
        await this.deps.fs.writeFile(path, text, 'utf8');
        let reviewPath =
          field === 'transcriptPath' ? undefined : item.reviewPath;
        if (field === 'transcriptPath' && review) {
          const checked = validateReview(
            review ?? EMPTY_REVIEW,
            item.durationMs,
          );
          reviewPath = `${item.directory}/review-${Date.now()}-${++this.serial}.json`;
          await this.deps.fs.writeFile(
            reviewPath,
            JSON.stringify(checked),
            'utf8',
          );
        }
        return {
          ...item,
          [field]: path,
          ...(field === 'transcriptPath'
            ? {summaryPath: undefined, reviewPath}
            : {}),
        };
      },
      async previous => {
        const oldPath = previous[field];
        if (oldPath) {
          await this.deps.fs.unlink(oldPath);
        }
        if (field === 'transcriptPath' && previous.reviewPath) {
          await this.deps.fs.unlink(previous.reviewPath);
        }
        if (field === 'transcriptPath' && previous.summaryPath) {
          await this.deps.fs.unlink(previous.summaryPath);
        }
      },
    );
  }

  saveTranscript(
    id: string,
    text: string,
    review?: MeetingReview,
  ): Promise<MeetingRecord> {
    return this.saveText(id, text, 'transcriptPath', review);
  }

  saveSummary(id: string, text: string): Promise<MeetingRecord> {
    return this.saveText(id, text, 'summaryPath');
  }

  private async readText(
    id: string,
    field: 'transcriptPath' | 'summaryPath',
  ): Promise<string> {
    const item = (await this.list()).find(record => record.id === id);
    if (!item) {
      throw new Error('This capture could not be found.');
    }
    const path = item[field];
    return path ? this.deps.fs.readFile(path, 'utf8') : '';
  }

  readTranscript(id: string): Promise<string> {
    return this.readText(id, 'transcriptPath');
  }

  readSummary(id: string): Promise<string> {
    return this.readText(id, 'summaryPath');
  }

  async readReview(id: string): Promise<MeetingReview> {
    const item = (await this.list()).find(record => record.id === id);
    if (!item) {
      throw new Error('This capture could not be found.');
    }
    if (!item.reviewPath) {
      return {...EMPTY_REVIEW, segments: [], bookmarks: []};
    }
    const raw = await this.deps.fs.readFile(item.reviewPath, 'utf8');
    if (raw.length > 2000000) {
      throw new Error('Saved transcript timing is too large.');
    }
    return validateReview(JSON.parse(raw), item.durationMs);
  }

  private async portableIndex() {
    const rows: PortableMeeting[] = [];
    const read = (path?: string) =>
      path ? this.deps.fs.readFile(path, 'utf8') : '';
    for (const item of await this.readIndex()) {
      if (!item.transcriptPath) continue;
      const {id, title, createdAt, updatedAt, durationMs} = item;
      rows.push({
        id,
        title,
        createdAt,
        updatedAt,
        durationMs,
        transcript: await read(item.transcriptPath),
        summary: await read(item.summaryPath),
        review: item.reviewPath
          ? validateReview(JSON.parse(await read(item.reviewPath)), durationMs)
          : null,
      });
    }
    return rows;
  }
  syncSnapshot() {
    return this.exclusive(() => this.portableIndex());
  }
  applySync(expected: string, next: PortableMeeting[], current: () => void) {
    return this.exclusive(async () => {
      const local = await this.portableIndex();
      if (JSON.stringify(local) !== expected) throw Error('Capture changed');
      const items = await this.readIndex();
      const keep = items.filter(item => !item.transcriptPath);
      const obsolete: string[] = [];
      for (const m of next) {
        const old = items.find(item => item.id === m.id);
        if (old && !old.transcriptPath) throw Error('Capture is local');
        if (
          old &&
          JSON.stringify(local.find(item => item.id === m.id)) ===
            JSON.stringify(m)
        ) {
          keep.push(old);
          continue;
        }
        const directory = this.deps.root + '/' + m.id;
        current();
        await this.deps.fs.mkdir(directory, {
          NSURLIsExcludedFromBackupKey: true,
        });
        const write = async (value: string) => {
          const path =
            directory + '/synced-' + Date.now() + '-' + ++this.serial + '.txt';
          await this.deps.fs.writeFile(path, value, 'utf8');
          return path;
        };
        keep.push({
          id: m.id,
          title: m.title,
          createdAt: m.createdAt,
          updatedAt: m.updatedAt,
          durationMs: m.durationMs,
          directory,
          audioPaths: old?.audioPaths ?? [],
          originalPath: old?.originalPath,
          transcriptPath: await write(m.transcript),
          summaryPath: m.summary ? await write(m.summary) : undefined,
          reviewPath: m.review
            ? await write(JSON.stringify(m.review))
            : undefined,
        });
      }
      for (const item of items) {
        if (!item.transcriptPath || keep.includes(item)) continue;
        for (const path of [
          item.transcriptPath,
          item.summaryPath,
          item.reviewPath,
        ])
          if (path) obsolete.push(path);
        if (
          !keep.some(k => k.id === item.id) &&
          (item.originalPath || item.audioPaths.length)
        ) {
          keep.push({
            ...item,
            transcriptPath: undefined,
            summaryPath: undefined,
            reviewPath: undefined,
          });
        }
      }
      if (keep.length > MAX_SAVED_MEETINGS) throw Error('Capture is full');
      current();
      await this.writeIndex(keep.sort((a, b) => b.updatedAt - a.updatedAt));
      for (const path of obsolete)
        await this.deps.fs.unlink(path).catch(() => {
          this.lastWarning = 'Older text could not be removed.';
        });
    });
  }

  remove(id: string): Promise<void> {
    return this.exclusive(async () => {
      const items = await this.readIndex();
      const item = items.find(record => record.id === id);
      if (!item) {
        return;
      }
      // Keep metadata if deleting the owned files fails, so the action is retryable.
      if (await this.deps.fs.exists(item.directory)) {
        await this.deps.fs.unlink(item.directory);
      }
      await this.writeIndex(items.filter(record => record.id !== id));
    });
  }
}

export const meetingRepository = new MeetingRepository();
