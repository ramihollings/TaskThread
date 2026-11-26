/**
 * `capture_dot` & `search_dots` Talents (Muse / Dots / Tag Agent Competitor)
 *
 * Lets any Thread capture quick `#tagged` thoughts, `@mentions`, and commitments
 * onto the user's spatial Canvas & connected Dot graph, or query connected Dots
 * by `#tag`, `@mention`, or topic.
 */

import type {
  SystemPromptContext,
  TalentEngine,
  TalentResult,
  ToolDefinition,
} from './types';
import type {ThoughtDot} from '../firebase/mcpDlcAndDots';

export interface DotsTalentDeps {
  captureDot: (text: string) => Promise<ThoughtDot>;
  searchDots: (queryOrTag: string) => Promise<ThoughtDot[]>;
}

function defaultDotsDeps(): DotsTalentDeps {
  return {
    captureDot: async (text: string) => {
      const {threadHubStore} = require('../../store/ThreadHubStore');
      return threadHubStore.captureThoughtDot(text);
    },
    searchDots: async (queryOrTag: string) => {
      const {threadHubStore} = require('../../store/ThreadHubStore');
      await threadHubStore.load();
      return threadHubStore.searchThoughtDots(queryOrTag);
    },
  };
}

export class CaptureDotEngine implements TalentEngine {
  readonly name = 'capture_dot';

  constructor(private readonly deps: DotsTalentDeps = defaultDotsDeps()) {}

  async execute(args: Record<string, any>): Promise<TalentResult> {
    const text = typeof args.text === 'string' ? args.text.trim() : '';
    if (!text) {
      return {
        type: 'error',
        summary: 'capture_dot: missing or empty "text" argument.',
        errorMessage: 'Provide the thought, note, or #tagged commitment to save.',
      };
    }

    const dot = await this.deps.captureDot(text);
    const tagsLabel = dot.tags.map(t => `#${t}`).join(' ');
    const linksNote =
      dot.linkedDotIds.length > 0
        ? ` Auto-connected to ${dot.linkedDotIds.length} related ${dot.linkedDotIds.length === 1 ? 'Dot' : 'Dots'} on your “${dot.canvasPosition.cluster}” canvas.`
        : ` Placed in your “${dot.canvasPosition.cluster}” canvas cluster.`;

    return {
      type: 'text',
      summary: `Captured ${dot.intent} Dot (${tagsLabel}).${linksNote}`,
    };
  }

  systemPromptFragment(ctx: SystemPromptContext): string | null {
    if (!ctx.activeTalents.has(this.name)) {
      return null;
    }
    return (
      'Use capture_dot when the user drops a quick thought, #tag note, @person commitment, ' +
      'or brainstorm card they want auto-tagged and connected on their spatial Canvas.'
    );
  }

  toToolDefinition(): ToolDefinition {
    return {
      type: 'function',
      function: {
        name: this.name,
        description:
          'Save a thought, #tagged note, or @person commitment as a connected Dot on the user’s spatial Canvas.',
        parameters: {
          type: 'object',
          properties: {
            text: {
              type: 'string',
              description:
                'The note or thought to capture (may include #tags and @mentions).',
            },
          },
          required: ['text'],
        },
      },
    };
  }
}

export class SearchDotsEngine implements TalentEngine {
  readonly name = 'search_dots';

  constructor(private readonly deps: DotsTalentDeps = defaultDotsDeps()) {}

  async execute(args: Record<string, any>): Promise<TalentResult> {
    const query = typeof args.query === 'string' ? args.query.trim() : '';
    const matches = await this.deps.searchDots(query);
    if (matches.length === 0) {
      return {
        type: 'text',
        summary: query
          ? `No connected Dots matched “${query}”.`
          : 'No Dots captured yet.',
      };
    }
    const formatted = matches
      .slice(0, 10)
      .map(
        d =>
          `• [${d.intent}] ${d.text} (${d.tags.map(t => `#${t}`).join(' ')}, ${d.linkedDotIds.length} links)`,
      )
      .join('\n');
    return {
      type: 'text',
      summary: `Found ${matches.length} connected ${matches.length === 1 ? 'Dot' : 'Dots'}:\n${formatted}`,
    };
  }

  systemPromptFragment(ctx: SystemPromptContext): string | null {
    if (!ctx.activeTalents.has(this.name)) {
      return null;
    }
    return 'Use search_dots to look up the user’s #tagged thoughts, @mentions, and connected Canvas Dots.';
  }

  toToolDefinition(): ToolDefinition {
    return {
      type: 'function',
      function: {
        name: this.name,
        description:
          'Search the user’s connected Dots and spatial Canvas cards by #tag, @mention, or keyword.',
        parameters: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description:
                'Optional #tag, @mention, or keyword filter (leave empty for recent Dots).',
            },
          },
          required: [],
        },
      },
    };
  }
}
