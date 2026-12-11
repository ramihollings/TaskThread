import {mcpStore} from '../../store/McpStore';
import {talentRegistry} from '../talents/TalentRegistry';
import {McpToolEngine, mcpEngineNameForTool} from '../talents/McpEngines';
import {setMcpCatalogSnapshot} from './catalogSnapshot';
import type {McpToolInfo} from './types';

/**
 * Keeps the chat agent's talent registry in step with the user's MCP
 * servers — mirrors services/composio/syncTalents.ts:
 *
 * - One `McpToolEngine` per remote tool (`mcp_<server>_<tool>`),
 *   registered for CONNECTED servers only (a server the user added
 *   but never tapped Connect on contributes nothing).
 * - Capped at MAX_MCP_TOOLS — its OWN cap of 25, separate from
 *   Composio's MAX_COMPOSIO_TOOLS (also 25; deliberately not raised).
 *   Tool schemas eat context; servers in connection order win.
 * - Gated on the add-on purchase: without it, no engines register
 *   and the snapshot reports `hasAddon: false`.
 * - Called by McpStore after connect/disconnect/remove and once at
 *   startup for a returning user (via the store's hydration path).
 */

export const MAX_MCP_TOOLS = 25;

const registeredNames = new Set<string>();
let syncing: Promise<void> | null = null;
let dirty = false;

async function doSync(): Promise<void> {
  for (const name of registeredNames) {
    talentRegistry.unregister(name);
  }
  registeredNames.clear();

  const hasAddon = mcpStore.hasMcpAddon;
  const connectedServers = hasAddon
    ? mcpStore.servers.filter(s => s.connected && s.status === 'ready')
    : [];
  const tools: McpToolInfo[] = [];
  if (hasAddon) {
    const seen = new Set<string>();
    for (const server of connectedServers) {
      for (const tool of mcpStore.tools.filter(t => t.serverId === server.id)) {
        const key = `${tool.serverId}:${tool.name}`;
        if (seen.has(key)) {
          continue;
        }
        seen.add(key);
        tools.push(tool);
        if (tools.length >= MAX_MCP_TOOLS) {
          break;
        }
      }
      if (tools.length >= MAX_MCP_TOOLS) {
        break;
      }
    }
  }

  for (const tool of tools) {
    const engine = new McpToolEngine(tool, {
      callTool: (toolName, args) =>
        mcpStore.callTool(tool.serverId, toolName, args),
    });
    talentRegistry.register(engine);
    registeredNames.add(engine.name);
  }
  setMcpCatalogSnapshot({
    hasAddon,
    connectedServers: connectedServers.map(s => s.name),
    tools,
  });
}

export function syncMcpTalents(): Promise<void> {
  if (syncing) {
    dirty = true;
    return syncing;
  }
  let resolveOuter!: () => void;
  syncing = new Promise<void>(resolve => {
    resolveOuter = resolve;
  });
  (async () => {
    try {
      do {
        dirty = false;
        try {
          await doSync();
        } catch (err) {
          console.warn('[mcp] talent sync failed:', err);
        }
      } while (dirty);
    } finally {
      syncing = null;
      resolveOuter();
    }
  })();
  return syncing;
}

/** Test helper: names of the dynamically registered mcp_* engines. */
export function getRegisteredMcpEngineNames(): string[] {
  return [...registeredNames].sort();
}

export {mcpEngineNameForTool};
