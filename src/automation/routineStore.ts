/**
 * Lane A — RoutineStore: CRUD for human-defined routines.
 *
 * Persistence follows the repo's existing database pattern: routines live in
 * the `global_settings` key-value table (same approach as
 * ChatSessionRepository's global completion settings), so no schema change
 * or migration is needed. All routines are stored as one JSON array under a
 * versioned key; the disclosure-acceptance flag lives under its own key.
 */
import {Q} from '@nozbe/watermelondb';
import {v4 as uuidv4} from 'uuid';

import {database} from '../database';
import {
  Routine,
  RoutineStep,
  validateRoutine,
  validateRoutineStep,
} from './types';

const ROUTINES_KEY = 'taskthread.routines.v1';
const DISCLOSURE_KEY = 'taskthread.automation.disclosureAccepted.v1';

function toRoutine(raw: unknown): Routine | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const r = raw as Record<string, unknown>;
  const routine: Routine = {
    id: typeof r.id === 'string' ? r.id : '',
    name: typeof r.name === 'string' ? r.name : '',
    steps: Array.isArray(r.steps) ? (r.steps as RoutineStep[]) : [],
    createdAt: typeof r.createdAt === 'number' ? r.createdAt : 0,
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : 0,
  };
  return validateRoutine(routine) === null ? routine : null;
}

async function readSetting(key: string): Promise<string | null> {
  const records = (await database.collections
    .get('global_settings')
    .query(Q.where('key', key))
    .fetch()) as unknown as Array<{key: string; value: string}>;
  const match = records.find(r => r.key === key);
  return match ? match.value : null;
}

async function writeSetting(key: string, value: string): Promise<void> {
  await database.write(async () => {
    const records = (await database.collections
      .get('global_settings')
      .query(Q.where('key', key))
      .fetch()) as unknown as Array<{
      key: string;
      value: string;
      update: (mutator: (record: any) => void) => Promise<void>;
    }>;
    const existing = records.find(r => r.key === key);
    if (existing) {
      await existing.update((record: any) => {
        record.value = value;
      });
    } else {
      await database.collections
        .get('global_settings')
        .create((record: any) => {
          record.key = key;
          record.value = value;
        });
    }
  });
}

async function readAllRoutines(): Promise<Routine[]> {
  const raw = await readSetting(ROUTINES_KEY);
  if (!raw) {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Corrupt payload — treat as empty rather than crashing; the next
    // write will replace it.
    return [];
  }
  if (!Array.isArray(parsed)) {
    return [];
  }
  const routines = parsed
    .map(toRoutine)
    .filter((r): r is Routine => r !== null);
  routines.sort((a, b) => b.updatedAt - a.updatedAt);
  return routines;
}

async function writeAllRoutines(routines: Routine[]): Promise<void> {
  await writeSetting(ROUTINES_KEY, JSON.stringify(routines));
}

export interface SaveRoutineInput {
  /** Omitted for create; required for update. */
  id?: string;
  name: string;
  steps: RoutineStep[];
}

export class RoutineStore {
  /** All routines, most recently updated first. */
  async listRoutines(): Promise<Routine[]> {
    return readAllRoutines();
  }

  async getRoutine(id: string): Promise<Routine | null> {
    const routines = await readAllRoutines();
    return routines.find(r => r.id === id) ?? null;
  }

  /**
   * Creates (no id) or updates (with id) a routine. Validates name and every
   * step structurally; throws on invalid input. Returns the stored routine.
   */
  async saveRoutine(input: SaveRoutineInput): Promise<Routine> {
    const name = input.name.trim();
    if (!name) {
      throw new Error('Routine name must not be empty.');
    }
    for (let i = 0; i < input.steps.length; i++) {
      const err = validateRoutineStep(input.steps[i]);
      if (err) {
        throw new Error(`Step ${i + 1} is invalid: ${err}`);
      }
    }
    const now = Date.now();
    const routines = await readAllRoutines();
    // updatedAt drives "most recently updated first" ordering; Date.now()
    // only has ms resolution, so force strict monotonicity — otherwise two
    // writes in the same millisecond tie and a later update would not sort
    // first.
    const maxTs = routines.reduce(
      (m, r) => Math.max(m, r.updatedAt, r.createdAt),
      0,
    );
    const stamp = Math.max(now, maxTs + 1);
    let routine: Routine;
    if (input.id) {
      const index = routines.findIndex(r => r.id === input.id);
      if (index === -1) {
        throw new Error(`Routine not found: ${input.id}`);
      }
      routine = {
        ...routines[index],
        name,
        steps: input.steps,
        updatedAt: stamp,
      };
      routines[index] = routine;
    } else {
      routine = {
        id: uuidv4(),
        name,
        steps: input.steps,
        createdAt: stamp,
        updatedAt: stamp,
      };
      routines.push(routine);
    }
    const err = validateRoutine(routine);
    if (err) {
      throw new Error(`Routine is invalid: ${err}`);
    }
    await writeAllRoutines(routines);
    return routine;
  }

  /** Removes a routine; no-op when the id does not exist. */
  async deleteRoutine(id: string): Promise<void> {
    const routines = await readAllRoutines();
    const remaining = routines.filter(r => r.id !== id);
    if (remaining.length !== routines.length) {
      await writeAllRoutines(remaining);
    }
  }

  /** Whether the user has seen and accepted the automation disclosure. */
  async isDisclosureAccepted(): Promise<boolean> {
    return (await readSetting(DISCLOSURE_KEY)) === 'true';
  }

  async setDisclosureAccepted(accepted: boolean): Promise<void> {
    await writeSetting(DISCLOSURE_KEY, accepted ? 'true' : 'false');
  }
}

/** Shared singleton for UI code; tests construct their own. */
export const routineStore = new RoutineStore();
