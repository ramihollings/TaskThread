import {composioStore} from '../../store/ComposioStore';
import {talentRegistry} from '../talents/TalentRegistry';
import {
  ComposioToolEngine,
  composioEngineNameForSlug,
} from '../talents/ComposioEngines';
import {setComposioCatalogSnapshot} from './catalogSnapshot';
import type {ComposioToolInfo} from './client';

/**
 * Keeps the chat agent's talent registry in step with the user's
 * Composio connections:
 *
 * - One `ComposioToolEngine` per remote tool (`composio_<slug>`),
 *   registered for tools of CONNECTED toolkits only.
 * - Capped at MAX_COMPOSIO_TOOLS so a user with many connected apps
 *   can't blow up the model's context window with tool schemas —
 *   connected toolkits in account order win; the `composio` catalog
 *   tool still reports what exists.
 * - Called by ComposioStore after key save/clear and after every
 *   connection refresh (and once at startup for a returning user, via
 *   the store's hydration path).
 */

export const MAX_COMPOSIO_TOOLS = 25;

const registeredNames = new Set<string>();
let syncing: Promise<void> | null = null;

function isActive(status: string): boolean {
  return status.toUpperCase() === 'ACTIVE';
}

async function doSync(): Promise<void> {
  for (const name of registeredNames) {
    talentRegistry.unregister(name);
  }
  registeredNames.clear();

  if (!composioStore.hasApiKey) {
    setComposioCatalogSnapshot({
      hasKey: false,
      connectedToolkits: [],
      tools: [],
    });
    return;
  }
  const client = await composioStore.getClient();
  if (!client) {
    setComposioCatalogSnapshot({
      hasKey: true,
      connectedToolkits: [],
      tools: [],
    });
    return;
  }

  const connections = composioStore.connections.filter(c => isActive(c.status));
  const tools: ComposioToolInfo[] = [];
  const seen = new Set<string>();
  for (const connection of connections) {
    let toolkitTools: ComposioToolInfo[] = [];
    try {
      toolkitTools = await client.listToolsForToolkit(connection.toolkitSlug);
    } catch (err) {
      console.warn(
        `[composio] listing tools for ${connection.toolkitSlug} failed:`,
        err,
      );
      continue;
    }
    for (const tool of toolkitTools) {
      if (seen.has(tool.slug)) {
        continue;
      }
      seen.add(tool.slug);
      tools.push(tool);
      if (tools.length >= MAX_COMPOSIO_TOOLS) {
        break;
      }
    }
    if (tools.length >= MAX_COMPOSIO_TOOLS) {
      break;
    }
  }

  const userId = composioStore.userId;
  for (const tool of tools) {
    const engine = new ComposioToolEngine(tool, {
      execute: args => client.executeTool(tool.slug, userId, args),
    });
    talentRegistry.register(engine);
    registeredNames.add(engine.name);
  }
  setComposioCatalogSnapshot({
    hasKey: true,
    connectedToolkits: connections.map(c => c.toolkitSlug),
    tools,
  });
}

export function syncComposioTalents(): Promise<void> {
  if (!syncing) {
    syncing = doSync()
      .catch(err => {
        console.warn('[composio] talent sync failed:', err);
      })
      .finally(() => {
        syncing = null;
      });
  }
  return syncing;
}

/** Test helper: names of the dynamically registered composio_* engines. */
export function getRegisteredComposioEngineNames(): string[] {
  return [...registeredNames].sort();
}

export {composioEngineNameForSlug};
