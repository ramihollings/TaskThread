import type {McpToolInfo} from './types';

/**
 * The last MCP tool catalog syncMcpTalents computed: which servers are
 * connected for this install and which of their tools are currently
 * exposed to the chat agent. Kept in its own module so the talent
 * engines (readers) and syncMcpTalents (writer) don't import each other
 * — same shape as services/composio/catalogSnapshot.ts.
 */
export interface McpCatalogSnapshot {
  /** True when the user owns the MCP add-on. */
  hasAddon: boolean;
  connectedServers: string[];
  tools: McpToolInfo[];
}

let snapshot: McpCatalogSnapshot = {
  hasAddon: false,
  connectedServers: [],
  tools: [],
};

export function getMcpCatalogSnapshot(): McpCatalogSnapshot {
  return snapshot;
}

export function setMcpCatalogSnapshot(next: McpCatalogSnapshot): void {
  snapshot = next;
}
