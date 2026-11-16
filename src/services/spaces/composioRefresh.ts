/**
 * Refresh a Space's data from its connected app, through the EXISTING
 * Composio chat tools — no new provider integration.
 *
 * How it works: the Composio sync (services/composio/syncTalents) registers
 * one `composio_<tool_slug>` talent engine per tool of each CONNECTED
 * toolkit. This fetcher finds the first registered engine for the Space's
 * toolkit whose slug reads like a list/fetch/get tool, executes it with no
 * arguments, and normalises the result into Space rows via
 * `extractRowsFromComposioData` (render.ts). The tool's own result is
 * untrusted remote data; rows are escaped at render time.
 *
 * When the toolkit is not connected (or no list-style tool is registered),
 * the fetcher returns a preserve-data result with a plain note —
 * the Space keeps working on on-device/manual data.
 */
import {talentRegistry} from '../talents/TalentRegistry';
import {unwrapUntrusted} from '../talents/untrustedContent';
import {extractRowsFromComposioData} from './render';
import type {Space, SpaceDataRow} from './types';

export interface SpaceFetchResult {
  rows: SpaceDataRow[];
  /** Skipped or failed reads never replace saved/manual rows. */
  preserveData?: boolean;
  /** Plain-language note for the Space (shown under the rendered page). */
  note: string;
}

export type SpaceFetcher = (space: Space) => Promise<SpaceFetchResult>;

const LIST_LIKE = /^(list|fetch|get|search|find|read)_/i;
const MUTATING_WORD =
  /(?:^|_)(create|delete|remove|update|send|post|archive|add|set|insert|patch|write|mark|trash|move|execute|run)(?:_|$)/i;

/** Pick the best registered composio_* engine for a toolkit, if any. */
export function composioEngineNameForToolkit(
  toolkitSlug: string,
  registeredNames: string[],
): string | null {
  const prefix = `composio_${toolkitSlug.toLowerCase()}_`;
  const candidates = registeredNames.filter(n => n.startsWith(prefix));
  if (candidates.length === 0) {
    return null;
  }
  return (
    candidates.find(name => {
      const operation = name.slice(prefix.length);
      return LIST_LIKE.test(operation) && !MUTATING_WORD.test(operation);
    }) ?? null
  );
}

export function createComposioSpaceFetcher(
  getConnectedToolkits: () => string[] = () => {
    try {
      // Lazy require: ComposioStore's module graph must not load at
      // import time (same deferred-require pattern as the talents module).
      const {composioStore} = require('../../store/ComposioStore');
      return (composioStore.connections as Array<{toolkitSlug: string}>).map(
        c => c.toolkitSlug,
      );
    } catch {
      return [];
    }
  },
): SpaceFetcher {
  return async (space: Space): Promise<SpaceFetchResult> => {
    const connected = getConnectedToolkits().includes(space.source.toolkitSlug);
    if (!connected) {
      return {
        rows: [],
        preserveData: true,
        note: `${space.source.label} is not connected, so this Space was not refreshed from an app. ${space.source.enrichmentNote}`,
      };
    }
    const engineName = composioEngineNameForToolkit(
      space.source.toolkitSlug,
      talentRegistry.getNames(),
    );
    if (!engineName) {
      return {
        rows: [],
        preserveData: true,
        note: `No ${space.source.label} tool is available right now, so this Space was not refreshed. Try reconnecting ${space.source.label} in Settings.`,
      };
    }
    const engine = talentRegistry.get(engineName);
    if (!engine) {
      return {
        rows: [],
        preserveData: true,
        note: `No ${space.source.label} tool is available right now.`,
      };
    }
    try {
      const result = await engine.execute({});
      if (result.type === 'error') {
        return {
          rows: [],
          preserveData: true,
          note: `Refresh from ${space.source.label} failed: ${result.errorMessage}`,
        };
      }
      // Composio tool engines return their data as text in `summary`
      // (`"<Tool> (<toolkit>) result:\n<JSON>"`), wrapped as untrusted
      // content for the chat path. Strip that envelope here — the rows are
      // escaped again at render time, so the machine parse sees raw data.
      // If it is not JSON, treat the text as rows.
      const payload = unwrapUntrusted(
        result.type === 'text' ? result.summary : '',
      );
      let parsed: unknown = payload;
      const jsonStart = Math.min(
        ...['{', '['].map(ch => {
          const i = payload.indexOf(ch);
          return i === -1 ? Infinity : i;
        }),
      );
      const candidate =
        Number.isFinite(jsonStart) && jsonStart > 0
          ? payload.slice(jsonStart)
          : payload;
      try {
        parsed = JSON.parse(candidate);
      } catch {
        parsed = payload;
      }
      const rows = extractRowsFromComposioData(parsed);
      return {
        rows,
        note:
          rows.length > 0
            ? `Refreshed from ${space.source.label}: ${rows.length} item(s).`
            : `Refreshed from ${space.source.label}, but it returned nothing new.`,
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return {
        rows: [],
        preserveData: true,
        note: `Refresh from ${space.source.label} failed: ${msg}`,
      };
    }
  };
}
