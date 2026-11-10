/**
 * Lane A — routines talents: `list_routines` and `run_routine`.
 *
 * Mirrors WebSearchEngine.ts (TalentEngine pattern: name, execute,
 * toToolDefinition, systemPromptFragment).
 *
 * Play-compliance is load-bearing here: the model can only LIST routines the
 * user already defined and RUN one of them by id through the deterministic
 * routineRunner. It cannot create, modify, or synthesize steps — there is no
 * tool for that, and the tool descriptions say so explicitly. If the user
 * asks for a brand-new automation, the model must tell them to create it in
 * the Routines screen.
 *
 * Both tools refuse when the user is not on Task Thread Pro, and `run_routine`
 * additionally refuses when the accessibility service is disabled.
 */
import {
  TalentEngine,
  TalentResult,
  ToolDefinition,
  SystemPromptContext,
} from './types';
import type {RoutineStore} from '../../automation/routineStore';
import type {RoutineRunnerBridge} from '../../automation/routineRunner';
import {runRoutine, RoutineRunError} from '../../automation/routineRunner';

/** Injected dependencies — the coordinator wires the real store/bridge and
 *  `() => patternStore.isPro`. Tests inject fakes. */
export interface RoutinesDeps {
  store: RoutineStore;
  bridge: RoutineRunnerBridge;
  isPro: () => boolean;
}

function proRefusal(tool: string): TalentResult {
  const summary = `${tool}: Task Thread Pro is required to use routines.`;
  return {
    type: 'error',
    summary,
    errorMessage:
      'Routines are a Task Thread Pro feature. Tell the user to subscribe to Task Thread Pro (taskthread_pro_monthly) to create and run routines.',
  };
}

function toolError(tool: string, message: string): TalentResult {
  return {type: 'error', summary: `${tool}: ${message}`, errorMessage: message};
}

abstract class BaseRoutinesEngine implements TalentEngine {
  abstract readonly name: string;

  constructor(protected readonly deps: RoutinesDeps) {}

  abstract execute(args: Record<string, any>): Promise<TalentResult>;
  abstract toToolDefinition(): ToolDefinition;

  protected checkPro(tool: string): TalentResult | null {
    try {
      return this.deps.isPro() ? null : proRefusal(tool);
    } catch {
      // Entitlement check must never crash the tool call.
      return proRefusal(tool);
    }
  }
}

/**
 * `list_routines` talent — lists the user's human-defined routines (id,
 * name, step count) so the model can offer to run one.
 */
export class ListRoutinesEngine extends BaseRoutinesEngine {
  readonly name = 'list_routines';

  async execute(_args: Record<string, any>): Promise<TalentResult> {
    const refused = this.checkPro(this.name);
    if (refused) {
      return refused;
    }
    let routines;
    try {
      routines = await this.deps.store.listRoutines();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return toolError(this.name, `could not load routines: ${msg}`);
    }
    if (routines.length === 0) {
      const summary =
        'list_routines: the user has no routines yet. Suggest creating one in the Routines screen (record a task or build steps manually).';
      return {type: 'text', summary};
    }
    const lines = routines.map(
      r => `- "${r.name}" (id: ${r.id}, ${r.steps.length} step(s))`,
    );
    return {
      type: 'text',
      summary: `list_routines: ${routines.length} routine(s):\n${lines.join('\n')}\nRun one with run_routine using its id.`,
    };
  }

  systemPromptFragment(ctx: SystemPromptContext): string | null {
    if (!ctx.activeTalents.has('run_routine')) {
      return null;
    }
    return (
      'The user may have defined automation routines (deterministic, ' +
      'human-authored step lists). Use list_routines to see them and ' +
      'run_routine to run one by id. You cannot create or edit routines — ' +
      'direct the user to the Routines screen for that.'
    );
  }

  toToolDefinition(): ToolDefinition {
    return {
      type: 'function',
      function: {
        name: 'list_routines',
        description:
          'List the automation routines the user has defined (id, name, step count). Use this to see what can be run. You cannot create or modify routines with tools — only the user can, in the Routines screen.',
        parameters: {
          type: 'object',
          properties: {},
        },
      },
    };
  }
}

/**
 * `run_routine` talent — runs ONE existing human-defined routine by id
 * through the deterministic runner. Refuses when not Pro or when the
 * accessibility service is disabled.
 */
export class RunRoutineEngine extends BaseRoutinesEngine {
  readonly name = 'run_routine';
  readonly recommendedContextTokens = 200;

  async execute(args: Record<string, any>): Promise<TalentResult> {
    const refused = this.checkPro(this.name);
    if (refused) {
      return refused;
    }
    const routineId =
      typeof args.routine_id === 'string' ? args.routine_id.trim() : '';
    if (!routineId) {
      return toolError(
        this.name,
        'missing or empty "routine_id" argument. Use list_routines to find a valid id.',
      );
    }

    let routine;
    try {
      routine = await this.deps.store.getRoutine(routineId);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return toolError(this.name, `could not load routine: ${msg}`);
    }
    if (!routine) {
      return toolError(
        this.name,
        `no routine with id "${routineId}". Use list_routines to find a valid id — never invent one.`,
      );
    }

    let enabled = false;
    try {
      enabled = await this.deps.bridge.isServiceEnabled();
    } catch {
      enabled = false;
    }
    if (!enabled) {
      return toolError(
        this.name,
        'the Task Thread automation accessibility service is disabled. Ask the user to enable it in the Routines screen (they will see a disclosure first).',
      );
    }

    try {
      const result = await runRoutine(routine, this.deps.bridge);
      return {
        type: 'text',
        summary:
          `run_routine: routine "${routine.name}" completed ` +
          `${result.completedSteps}/${result.totalSteps} steps successfully.`,
      };
    } catch (e) {
      if (e instanceof RoutineRunError) {
        const at = e.stepIndex >= 0 ? ` at step ${e.stepIndex + 1}` : '';
        return toolError(
          this.name,
          `routine "${routine.name}" stopped${at}: ${e.message} ` +
            `The routine was NOT replanned or retried — report the failure as-is and suggest the user check or edit the routine.`,
        );
      }
      const msg = e instanceof Error ? e.message : String(e);
      return toolError(this.name, `routine "${routine.name}" failed: ${msg}`);
    }
  }

  systemPromptFragment(_ctx: SystemPromptContext): string | null {
    return null;
  }

  toToolDefinition(): ToolDefinition {
    return {
      type: 'function',
      function: {
        name: 'run_routine',
        description:
          'Run an existing user-defined automation routine by its id (see list_routines). ' +
          'The routine replays exactly the steps the user authored — deterministic, no planning. ' +
          'You cannot create, edit, or extend routines; if the user wants a new or changed automation, ' +
          'tell them to create or edit it in the Routines screen. ' +
          'Fails if the user is not on Task Thread Pro or the automation accessibility service is disabled.',
        parameters: {
          type: 'object',
          properties: {
            routine_id: {
              type: 'string',
              description:
                'The id of a routine from list_routines. Never invent an id.',
            },
          },
          required: ['routine_id'],
        },
      },
    };
  }
}
