import AsyncStorage from '@react-native-async-storage/async-storage';
import {makeAutoObservable, runInAction} from 'mobx';
import 'react-native-get-random-values';
import {v4 as uuidv4} from 'uuid';
import {
  parseSkillMarkdown,
  serializeSkillMarkdown,
} from '../services/skills/skillMarkdown';
import {
  MAX_SKILLS,
  MAX_SKILLS_STORAGE_BYTES,
  utf8Size,
  validateSkillDraft,
  type PersonalSkill,
  type SkillDraft,
  type SkillStorage,
} from '../services/skills/types';

export const SKILLS_STORAGE_KEY = 'taskthread.personal-skills.v1';

export function decode(raw: string | null): PersonalSkill[] {
  if (raw === null) {
    return [];
  }
  if (utf8Size(raw) > MAX_SKILLS_STORAGE_BYTES) {
    throw new Error('The saved skills file exceeds the local storage limit.');
  }
  const parsed: unknown = JSON.parse(raw);
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (parsed as {version?: unknown}).version !== 1 ||
    !Array.isArray((parsed as {skills?: unknown}).skills)
  ) {
    throw new Error(
      'Saved skills could not be read. Your saved data has been preserved.',
    );
  }
  const records = (parsed as {skills: PersonalSkill[]}).skills;
  if (records.length > MAX_SKILLS) {
    throw new Error('Too many saved skills.');
  }
  const ids = new Set<string>();
  const commands = new Set<string>();
  return records.map(record => {
    const draft = validateSkillDraft(record);
    if (
      typeof record.id !== 'string' ||
      !record.id ||
      !Number.isFinite(record.createdAt) ||
      !Number.isFinite(record.updatedAt) ||
      ids.has(record.id) ||
      commands.has(draft.command)
    ) {
      throw new Error(
        'Saved skills contain an invalid or duplicate record. Your saved data has been preserved.',
      );
    }
    ids.add(record.id);
    commands.add(draft.command);
    return {
      ...draft,
      id: record.id,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  });
}

export class SkillStore {
  skills: PersonalSkill[] = [];
  loaded = false;
  error: string | null = null;
  private storage: SkillStorage;
  private loading: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(storage: SkillStorage = AsyncStorage) {
    this.storage = storage;
    makeAutoObservable<this, 'storage' | 'loading' | 'queue'>(
      this,
      {storage: false, loading: false, queue: false},
      {autoBind: true},
    );
  }

  load(): Promise<void> {
    if (this.loaded) {
      return Promise.resolve();
    }
    if (this.loading) {
      return this.loading;
    }
    this.loading = this.storage
      .getItem(SKILLS_STORAGE_KEY)
      .then(raw => {
        const records = decode(raw);
        runInAction(() => {
          this.skills = records;
          this.loaded = true;
          this.error = null;
        });
      })
      .catch(error => {
        runInAction(() => {
          this.error = error instanceof Error ? error.message : String(error);
        });
        throw error;
      })
      .finally(() => {
        this.loading = null;
      });
    return this.loading;
  }

  applySync(expected: string, records: PersonalSkill[], current: () => void) {
    return this.mutate(local => {
      current();
      if (JSON.stringify(local) !== expected) throw Error('Skills changed');
      return {records, result: undefined};
    });
  }
  private mutate<T>(
    operation: (records: PersonalSkill[]) => {
      records: PersonalSkill[];
      result: T;
    },
  ): Promise<T> {
    const next = this.queue.then(async () => {
      await this.load();
      const {records, result} = operation(
        this.skills.map(skill => ({...skill})),
      );
      const raw = JSON.stringify({version: 1, skills: records});
      if (utf8Size(raw) > MAX_SKILLS_STORAGE_BYTES) {
        throw new Error(
          'Your skill library is full. Shorten or remove a skill before adding more.',
        );
      }
      await this.storage.setItem(SKILLS_STORAGE_KEY, raw);
      runInAction(() => {
        this.skills = records;
        this.error = null;
      });
      return result;
    });
    this.queue = next.catch(error => {
      runInAction(() => {
        this.error = error instanceof Error ? error.message : String(error);
      });
    });
    return next;
  }

  save(input: SkillDraft, id?: string): Promise<PersonalSkill> {
    return this.mutate(records => {
      const draft = validateSkillDraft(input);
      if (
        records.some(
          skill => skill.command === draft.command && skill.id !== id,
        )
      ) {
        throw new Error(
          'That command already belongs to another skill. Choose a different command.',
        );
      }
      const existing = id ? records.find(skill => skill.id === id) : undefined;
      if (id && !existing) {
        throw new Error('This skill was removed. Save a new skill instead.');
      }
      if (!existing && records.length >= MAX_SKILLS) {
        throw new Error(`You can save up to ${MAX_SKILLS} personal skills.`);
      }
      const now = Date.now();
      const skill: PersonalSkill = {
        ...draft,
        id: existing?.id || uuidv4(),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      return {
        records: existing
          ? records.map(record => (record.id === id ? skill : record))
          : [skill, ...records],
        result: skill,
      };
    });
  }

  remove(id: string): Promise<void> {
    return this.mutate(records => ({
      records: records.filter(skill => skill.id !== id),
      result: undefined,
    }));
  }
  previewImport(markdown: string): SkillDraft {
    return parseSkillMarkdown(markdown);
  }
  exportMarkdown(id: string): string {
    const skill = this.skills.find(record => record.id === id);
    if (!skill) {
      throw new Error('Skill not found.');
    }
    return serializeSkillMarkdown(skill);
  }
  resolveInvocation(text: string): {
    text: string;
    skillId?: string;
    prompt?: string;
  } {
    const command = /^\/([a-z][a-z0-9-]{0,31})(?:\s|$)/.exec(text);
    if (!command) {
      return {text};
    }
    if (!this.loaded) {
      throw new Error('Your personal skills are still loading.');
    }
    const skill = this.skills.find(record => record.command === command[1]);
    if (!skill) {
      return {text};
    }
    return {
      text: text.slice(command[0].length).trimStart(),
      skillId: skill.id,
      prompt: skill.instructions,
    };
  }
}
export const skillStore = new SkillStore();
