/**
 * `create_space` talent — describe a tracker, planner, or board in chat
 * and the agent generates it as a pinned Space.
 *
 * Pro-gated in ONE place: `checkPro` below (same single-gate pattern as
 * BrowserEngines / RoutinesEngine — to make Spaces free, delete that call
 * or flip the `isPro` dep wired in `registerDefaultTalents`).
 *
 * The engine does NOT generate HTML and does NOT call Composio itself:
 * it classifies the description (kind / title / source app), creates the
 * Space in the store (pinned by default), and the Spaces screen renders it
 * from the sandboxed generator (render.ts) and refreshes it from the
 * existing Composio tools. Arguments the model passes win over the
 * classifier defaults.
 */
import {
  TalentEngine,
  TalentResult,
  ToolDefinition,
  SystemPromptContext,
} from './types';
import type {SpaceStore} from '../spaces/store';
import type {SpaceKind} from '../spaces/types';
import {isSpaceKind, normalizeRefreshMinutes, refreshLabel} from '../spaces/types';
import {classifySpaceDescription, sourceFor} from '../spaces/classify';

/** Injected dependencies — `registerDefaultTalents` wires the real store
 *  and `() => patternStore.isPro`. Tests inject fakes. */
export interface SpacesDeps {
  store: SpaceStore;
  isPro: () => boolean;
  /** Which Composio toolkits are connected right now. */
  connectedToolkits?: () => string[];
}

function defaultDeps(): SpacesDeps {
  return {
    // Resolved lazily for the same module-graph reason as routinesDeps
    // in index.ts.
    store: require('../spaces/store').spaceStore as SpaceStore,
    isPro: () =>
      require('../../store/PatternStore').patternStore.isPro as boolean,
    connectedToolkits: () => {
      try {
        const {composioStore} = require('../../store/ComposioStore');
        return (composioStore.connections as Array<{toolkitSlug: string}>).map(
          c => c.toolkitSlug,
        );
      } catch {
        return [];
      }
    },
  };
}

function proRefusal(tool: string): TalentResult {
  const summary = `${tool}: Task Thread Pro is required to use Spaces.`;
  return {
    type: 'error',
    summary,
    errorMessage:
      'Spaces are a Task Thread Pro feature. Tell the user to subscribe to Task Thread Pro (taskthread_pro_monthly) to create and pin Spaces.',
  };
}

function toolError(tool: string, message: string): TalentResult {
  return {type: 'error', summary: `${tool}: ${message}`, errorMessage: message};
}

export class CreateSpaceEngine implements TalentEngine {
  readonly name = 'create_space';

  constructor(private readonly deps: SpacesDeps = defaultDeps()) {}

  /** THE Pro gate for Spaces (see file header). */
  private checkPro(): TalentResult | null {
    try {
      return this.deps.isPro() ? null : proRefusal(this.name);
    } catch {
      return proRefusal(this.name);
    }
  }

  async execute(args: Record<string, any>): Promise<TalentResult> {
    const refused = this.checkPro();
    if (refused) {
      return refused;
    }
    const description =
      typeof args.description === 'string' ? args.description.trim() : '';
    if (!description) {
      return toolError(
        this.name,
        'missing or empty "description" argument. Describe the tracker, planner, or board to create, e.g. "track my workouts".',
      );
    }
    const classified = classifySpaceDescription(description);
    const kind: SpaceKind =
      typeof args.kind === 'string' && isSpaceKind(args.kind)
        ? args.kind
        : classified.kind;
    const name =
      typeof args.name === 'string' && args.name.trim()
        ? args.name.trim().slice(0, 48)
        : classified.title;
    const refreshMinutes = normalizeRefreshMinutes(
      typeof args.refresh_minutes === 'number'
        ? args.refresh_minutes
        : classified.refreshMinutes,
    );
    const connected = (this.deps.connectedToolkits ?? (() => []))();
    const source = sourceFor(
      {...classified, kind},
      connected,
    );
    // An explicit source app from the model wins over the classifier.
    if (
      typeof args.source_app === 'string' &&
      args.source_app.trim()
    ) {
      const slug = args.source_app.trim().toLowerCase();
      const label =
        slug === 'googlecalendar'
          ? 'Google Calendar'
          : slug.charAt(0).toUpperCase() + slug.slice(1);
      source.toolkitSlug = slug;
      source.label = label;
      source.connected = connected.includes(slug);
      source.enrichmentNote = source.connected
        ? `Refreshes from ${label}.`
        : `Connect ${label} in Settings → Connect apps to refresh this Space automatically. Until then it uses what you add on this device.`;
    }

    let space;
    try {
      space = await this.deps.store.create({
        name,
        kind,
        description,
        source,
        refreshMinutes,
        pinned: true,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return toolError(this.name, `could not save the Space: ${msg}`);
    }

    const lines = [
      `Created your ${kind} “${space.name}” and pinned it to Spaces.`,
      source.connected
        ? `It refreshes from ${source.label} (${refreshLabel(refreshMinutes).toLowerCase()}) while the app is open.`
        : `${source.label} is not connected, so it starts empty — ${source.enrichmentNote}`,
      'Open Spaces from the menu to see it, rename it, change how often it refreshes, or delete it.',
    ];
    return {type: 'text', summary: lines.join('\n')};
  }

  systemPromptFragment(ctx: SystemPromptContext): string | null {
    if (!ctx.activeTalents.has('create_space')) {
      return null;
    }
    return (
      'When the user describes a tracker, planner, or board they want to keep ' +
      '(for example "track my workouts" or "plan next week\'s meals"), call ' +
      'create_space with their description — it creates a pinned Space they ' +
      'can open from the menu. Spaces are a Task Thread Pro feature. A Space ' +
      'refreshes from a connected app (Gmail, Google Calendar, GitHub, Slack, ' +
      'Notion via Composio) only while the app is open, never in the background.'
    );
  }

  toToolDefinition(): ToolDefinition {
    return {
      type: 'function',
      function: {
        name: 'create_space',
        description:
          'Create a pinned Space (a tracker, planner, or board screen) from the user\'s description, e.g. "track my workouts", "plan next week\'s meals", "a board for the house move". The Space appears in the Spaces menu and refreshes from a connected app while the app is open.',
        parameters: {
          type: 'object',
          properties: {
            description: {
              type: 'string',
              description:
                'The user\'s own words describing the tracker, planner, or board to create.',
            },
            name: {
              type: 'string',
              description: 'Optional short title for the Space.',
            },
            kind: {
              type: 'string',
              enum: ['tracker', 'planner', 'board'],
              description:
                'Optional kind override; otherwise inferred from the description.',
            },
            refresh_minutes: {
              type: 'number',
              description:
                'Optional refresh cadence in minutes (0 = manual only; 15, 30, 60, 180, 360, or 1440).',
            },
            source_app: {
              type: 'string',
              description:
                'Optional Composio app slug to refresh from (gmail, googlecalendar, github, slack, notion).',
            },
          },
          required: ['description'],
        },
      },
    };
  }
}

export interface PublishSpaceDeps {
  store: SpaceStore;
  isPro: () => boolean;
  publish: (
    space: import('../spaces/types').Space,
    visibility: 'unlisted' | 'collaborative',
  ) => Promise<{url: string; visibility: string}>;
}

function defaultPublishDeps(): PublishSpaceDeps {
  return {
    store: require('../spaces/store').spaceStore as SpaceStore,
    isPro: () =>
      require('../../store/PatternStore').patternStore.isPro as boolean,
    publish: (space, visibility) =>
      (
        require('../../store/ThreadHubStore')
          .threadHubStore as import('../../store/ThreadHubStore').ThreadHubStore
      ).publishSpace(space, visibility),
  };
}

export class PublishSpaceEngine implements TalentEngine {
  readonly name = 'publish_space';

  constructor(private readonly deps: PublishSpaceDeps = defaultPublishDeps()) {}

  private checkPro(): TalentResult | null {
    try {
      return this.deps.isPro() ? null : proRefusal(this.name);
    } catch {
      return proRefusal(this.name);
    }
  }

  async execute(args: Record<string, any>): Promise<TalentResult> {
    const refused = this.checkPro();
    if (refused) {
      return refused;
    }
    const query =
      typeof args.space_name_or_id === 'string'
        ? args.space_name_or_id.trim()
        : '';
    const visibility: 'unlisted' | 'collaborative' =
      args.visibility === 'collaborative' ? 'collaborative' : 'unlisted';

    await this.deps.store.load();
    const spaces = this.deps.store.spaces;
    if (spaces.length === 0) {
      return toolError(
        this.name,
        'no Spaces exist yet. Call create_space first before publishing.',
      );
    }

    const target = query
      ? spaces.find(
          s =>
            s.id === query ||
            s.name.toLowerCase() === query.toLowerCase() ||
            s.name.toLowerCase().includes(query.toLowerCase()),
        )
      : spaces[0];

    if (!target) {
      return toolError(
        this.name,
        `no Space matching "${query}" was found.`,
      );
    }

    try {
      const published = await this.deps.publish(target, visibility);
      return {
        type: 'text',
        summary: `Published “${target.name}” to Firebase Hosting (${published.visibility} mode): ${published.url}`,
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return toolError(this.name, `could not publish Space: ${msg}`);
    }
  }

  systemPromptFragment(ctx: SystemPromptContext): string | null {
    if (!ctx.activeTalents.has('publish_space')) {
      return null;
    }
    return (
      'When the user asks to publish, share, or make a Space collaborative on the web, ' +
      'call publish_space with the Space name and visibility ("unlisted" or "collaborative") ' +
      'to generate a live Firebase Hosting URL.'
    );
  }

  toToolDefinition(): ToolDefinition {
    return {
      type: 'function',
      function: {
        name: 'publish_space',
        description:
          'Publish an existing Space to Firebase Hosting as a live web link or real-time collaborative board.',
        parameters: {
          type: 'object',
          properties: {
            space_name_or_id: {
              type: 'string',
              description:
                'The name or ID of the Space to publish. If omitted, publishes the most recently updated Space.',
            },
            visibility: {
              type: 'string',
              enum: ['unlisted', 'collaborative'],
              description:
                '"unlisted" for a read-only live web feed, or "collaborative" for a multiplayer board.',
            },
          },
          required: [],
        },
      },
    };
  }
}

