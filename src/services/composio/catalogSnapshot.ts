import type {ComposioToolInfo} from './client';

/**
 * The last Composio tool catalog syncTalents computed: which toolkits
 * are connected for this install and which of their tools are currently
 * exposed to the chat agent. Kept in its own module so the talent
 * engines (readers) and syncTalents (writer) don't import each other.
 */
export interface ComposioCatalogSnapshot {
  hasKey: boolean;
  connectedToolkits: string[];
  tools: ComposioToolInfo[];
}

let snapshot: ComposioCatalogSnapshot = {
  hasKey: false,
  connectedToolkits: [],
  tools: [],
};

export function getComposioCatalogSnapshot(): ComposioCatalogSnapshot {
  return snapshot;
}

export function setComposioCatalogSnapshot(
  next: ComposioCatalogSnapshot,
): void {
  snapshot = next;
}
