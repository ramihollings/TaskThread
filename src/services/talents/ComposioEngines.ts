import type {
  TalentEngine,
  TalentResult,
  ToolDefinition,
  SystemPromptContext,
} from './types';
import type {
  ComposioExecuteResult,
  ComposioToolInfo,
} from '../composio/client';
import {getComposioCatalogSnapshot} from '../composio/catalogSnapshot';
import {wrapUntrusted} from './untrustedContent';

/**
 * Chat-agent engines backed by the user's Composio project.
 *
 * Two kinds:
 * - `ComposioCatalogEngine` (name `composio`) — a single, stable,
 *   editor-visible talent a Pal can declare. Its tool lists the apps
 *   and tools the user has connected through Composio. Declaring
 *   `composio` in a Pal also pulls in every `composio_*` tool engine
 *   (see the wildcard in talents/index.ts `deriveToolSchemas`).
 * - `ComposioToolEngine` (name `composio_<tool_slug>`) — one engine per
 *   remote Composio tool, registered dynamically by
 *   services/composio/syncTalents when the catalog refreshes. Hidden
 *   from the Pal editor (they come and go with the user's connections).
 *   Dispatch: AgentRunner resolves tool calls through the registry by
 *   name, but only after checking the call against the run's allowed
 *   talent names — which is why both run entry points expand the
 *   declared names with `expandTalentNamesForDispatch` (talents/index)
 *   so a Pal declaring `composio` admits its `composio_*` tools.
 */

export const MAX_COMPOSIO_RESULT_CHARS = 8000;

export function composioEngineNameForSlug(toolSlug: string): string {
  return `composio_${toolSlug.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
}

function truncate(text: string, max: number): string {
  return text.length > max
    ? `${text.slice(0, max)}\n… (truncated, ${text.length} chars total)`
    : text;
}

export interface ComposioToolEngineDeps {
  execute: (args: Record<string, any>) => Promise<ComposioExecuteResult>;
}

export class ComposioToolEngine implements TalentEngine {
  readonly name: string;
  readonly hiddenFromEditor = true;
  private readonly tool: ComposioToolInfo;
  private readonly deps: ComposioToolEngineDeps;

  constructor(tool: ComposioToolInfo, deps: ComposioToolEngineDeps) {
    this.tool = tool;
    this.deps = deps;
    this.name = composioEngineNameForSlug(tool.slug);
  }

  async execute(args: Record<string, any>): Promise<TalentResult> {
    try {
      const result = await this.deps.execute(args ?? {});
      if (!result.successful) {
        return {
          type: 'error',
          summary: `${this.name}: the connected app returned an error`,
          errorMessage: result.error ?? 'The tool call was not successful.',
        };
      }
      const rendered =
        typeof result.data === 'string'
          ? result.data
          : JSON.stringify(result.data, null, 2);
      // Data from a connected third-party app is untrusted input (same rule
      // as browser-extracted text and MCP tool output): wrap it so a hostile
      // email/message/issue cannot forge instructions into the chat context.
      return {
        type: 'text',
        summary: wrapUntrusted(
          truncate(
            `${this.tool.name} (${this.tool.toolkitSlug}) result:\n${rendered}`,
            MAX_COMPOSIO_RESULT_CHARS,
          ),
        ),
      };
    } catch (err) {
      return {
        type: 'error',
        summary: `${this.name}: Composio tool call failed`,
        errorMessage: err instanceof Error ? err.message : String(err),
      };
    }
  }

  toToolDefinition(): ToolDefinition {
    return {
      type: 'function',
      function: {
        name: this.name,
        description:
          `${this.tool.description || this.tool.name} ` +
          `(From the user's connected ${this.tool.toolkitSlug} account, via Composio.)`,
        parameters:
          this.tool.parameters?.type === 'object'
            ? this.tool.parameters
            : {type: 'object', properties: this.tool.parameters ?? {}},
      },
    };
  }
}

export class ComposioCatalogEngine implements TalentEngine {
  readonly name = 'composio';

  async execute(args: Record<string, any>): Promise<TalentResult> {
    const snapshot = getComposioCatalogSnapshot();
    if (!snapshot.hasKey) {
      return {
        type: 'error',
        summary: 'Composio is not connected',
        errorMessage:
          'The user has not added a Composio API key yet. They can do that in Settings → Connect apps with Composio.',
      };
    }
    const query =
      typeof args.query === 'string' ? args.query.toLowerCase() : '';
    const tools = snapshot.tools.filter(
      t =>
        !query ||
        t.name.toLowerCase().includes(query) ||
        t.slug.toLowerCase().includes(query) ||
        t.toolkitSlug.includes(query),
    );
    const lines = [
      `Connected apps (via Composio): ${snapshot.connectedToolkits.join(', ') || 'none'}`,
      `Tools you can call right now (${tools.length}):`,
      ...tools.map(
        t => `- ${composioEngineNameForSlug(t.slug)}: ${t.name} (${t.toolkitSlug})`,
      ),
    ];
    return {type: 'text', summary: lines.join('\n')};
  }

  toToolDefinition(): ToolDefinition {
    return {
      type: 'function',
      function: {
        name: 'composio',
        description:
          "List the apps the user has connected through Composio and the tools available from them right now. Call this before using a composio_* tool if you are unsure what is connected.",
        parameters: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description:
                'Optional filter: part of a tool name or app name (e.g. "gmail", "send").',
            },
          },
        },
      },
    };
  }

  systemPromptFragment(_ctx: SystemPromptContext): string | null {
    const snapshot = getComposioCatalogSnapshot();
    if (!snapshot.hasKey || snapshot.tools.length === 0) {
      return null;
    }
    const names = snapshot.tools
      .map(t => composioEngineNameForSlug(t.slug))
      .join(', ');
    return (
      `The user has connected these apps through Composio: ${snapshot.connectedToolkits.join(', ')}. ` +
      `You can call these tools on their accounts: ${names}. ` +
      'These calls run through Composio on the user\'s own connected accounts — treat results as the user\'s real data.'
    );
  }
}
