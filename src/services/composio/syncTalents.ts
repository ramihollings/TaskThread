import {composioStore} from '../../store/ComposioStore';
import {talentRegistry} from '../talents/TalentRegistry';
import {
  ComposioToolEngine,
  composioEngineNameForSlug,
} from '../talents/ComposioEngines';
import {setComposioCatalogSnapshot} from './catalogSnapshot';
import type {ComposioToolInfo} from './client';
import {runWithConcurrency} from '../../utils/concurrency';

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
let dirty = false;

function isActive(status: string): boolean {
  return status.toUpperCase() === 'ACTIVE';
}

function clearRegisteredEngines(): void {
  for (const name of registeredNames) {
    talentRegistry.unregister(name);
  }
  registeredNames.clear();
}

async function doSync(): Promise<void> {
  if (!composioStore.hasApiKey || !composioStore.chatToolsEnabled) {
    clearRegisteredEngines();
    setComposioCatalogSnapshot({
      hasKey: false,
      connectedToolkits: [],
      tools: [],
    });
    return;
  }
  const client = await composioStore.getClient();
  if (!client) {
    clearRegisteredEngines();
    setComposioCatalogSnapshot({
      hasKey: true,
      connectedToolkits: [],
      tools: [],
    });
    return;
  }

  const connections = composioStore.connections.filter(c => isActive(c.status));
  const settled = await runWithConcurrency(connections, connection =>
    client.listToolsForToolkit(connection.toolkitSlug),
  );

  if (!composioStore.hasApiKey || !composioStore.chatToolsEnabled) {
    clearRegisteredEngines();
    setComposioCatalogSnapshot({
      hasKey: false,
      connectedToolkits: [],
      tools: [],
    });
    return;
  }

  const tools: ComposioToolInfo[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < connections.length; i++) {
    const result = settled[i];
    if (result.status === 'rejected') {
      console.warn(
        `[composio] listing tools for ${connections[i].toolkitSlug} failed:`,
        result.reason,
      );
      continue;
    }
    for (const tool of result.value) {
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
  const nextEngines = tools.map(
    tool =>
      new ComposioToolEngine(tool, {
        execute: async args => {
          const matches = connections.filter(
            c =>
              c.toolkitSlug === tool.toolkitSlug &&
              composioStore.connections.includes(c) &&
              isActive(c.status),
          );
          if (
            !composioStore.chatToolsEnabled ||
            !composioStore.hasApiKey ||
            composioStore.userId !== userId ||
            matches.length !== 1
          ) {
            throw new Error('Chat needs one active account for this app.');
          }
          return client.executeTool(
            tool.slug,
            userId,
            args,
            matches[0].connectedAccountId,
          );
        },
      }),
  );
  const nextNames = new Set(nextEngines.map(e => e.name));

  // Atomically unregister stale Composio engines and register the new set.
  for (const name of registeredNames) {
    if (!nextNames.has(name)) {
      talentRegistry.unregister(name);
    }
  }
  registeredNames.clear();
  for (const engine of nextEngines) {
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
          console.warn('[composio] talent sync failed:', err);
        }
      } while (dirty);
    } finally {
      syncing = null;
      resolveOuter();
    }
  })();
  return syncing;
}

/** Test helper: names of the dynamically registered composio_* engines. */
export function getRegisteredComposioEngineNames(): string[] {
  return [...registeredNames].sort();
}

export {composioEngineNameForSlug};
