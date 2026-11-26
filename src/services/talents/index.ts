import {RenderHtmlEngine} from './RenderHtmlEngine';
import {CalculateEngine} from './CalculateEngine';
import {DatetimeEngine} from './DatetimeEngine';
import {WebSearchEngine} from './WebSearchEngine';
import {ReadUrlEngine} from './ReadUrlEngine';
import {talentRegistry} from './TalentRegistry';
import type {SearchAccess} from './searchAccess';
import type {ToolDefinition, SystemPromptContext} from './types';
import {searchProviderStore} from '../../store/SearchProviderStore';
import {createSearchProvider, readWithDefaultReader} from '../search';
import {ListRoutinesEngine, RunRoutineEngine} from './RoutinesEngine';
import {ComposioCatalogEngine} from './ComposioEngines';
import {McpCatalogEngine} from './McpEngines';
import {CreateSpaceEngine, PublishSpaceEngine} from './SpacesEngine';
import {
  DeviceDraftCalendarEventEngine,
  DeviceDraftSmsEngine,
  DeviceSetAlarmEngine,
} from './DeviceIntentEngines';
import {CaptureDotEngine, SearchDotsEngine} from './DotsEngines';
import {RunJavascriptEngine} from './RunJavascriptEngine';
import {
  BrowserClickEngine,
  BrowserExtractEngine,
  BrowserNavigateEngine,
  BrowserTypeEngine,
  type BrowserDeps,
} from './BrowserEngines';
import {getDefaultBrowserRunner} from '../browser/WebViewBrowserRunner';

export {TalentRegistry, talentRegistry} from './TalentRegistry';
export {TalentUIRegistry, talentUIRegistry} from './TalentUIRegistry';
export type {TalentUI} from './TalentUIRegistry';
export {RenderHtmlEngine} from './RenderHtmlEngine';
export {CalculateEngine} from './CalculateEngine';
export {DatetimeEngine} from './DatetimeEngine';
export {WebSearchEngine} from './WebSearchEngine';
export {ReadUrlEngine} from './ReadUrlEngine';
export {ListRoutinesEngine, RunRoutineEngine} from './RoutinesEngine';
export {ComposioCatalogEngine, ComposioToolEngine} from './ComposioEngines';
export {McpCatalogEngine, McpToolEngine} from './McpEngines';
export {CreateSpaceEngine, PublishSpaceEngine} from './SpacesEngine';
export type {SpacesDeps, PublishSpaceDeps} from './SpacesEngine';
export {
  DeviceDraftCalendarEventEngine,
  DeviceDraftSmsEngine,
  DeviceSetAlarmEngine,
} from './DeviceIntentEngines';
export {CaptureDotEngine, SearchDotsEngine} from './DotsEngines';
export {RunJavascriptEngine} from './RunJavascriptEngine';
export {
  BrowserClickEngine,
  BrowserExtractEngine,
  BrowserNavigateEngine,
  BrowserTypeEngine,
  browserActionLabel,
} from './BrowserEngines';
export type {BrowserDeps} from './BrowserEngines';
// RunPythonEngine is intentionally NOT registered (no Python runtime is
// bundled — see src/services/sandbox/README.md); exported for tests/future.
export {RunPythonEngine} from './RunPythonEngine';
export type {SearchAccess} from './searchAccess';
// Deliberately narrow: the raw allowlist writers stay module-internal so all
// writes happen inside services/talents (seed at run start, WebSearchEngine
// per search).
export {seedReadUrlAllowlist, isReadUrlAllowed} from './readUrlAllowlist';
export type {
  TalentEngine,
  TalentResult,
  ToolDefinition,
  SystemPromptContext,
} from './types';

/**
 * The single place that imports the store, so the search engines stay
 * store-free and pure.
 */
function createSearchAccess(): SearchAccess {
  return {
    getActiveProvider: () => {
      const id = searchProviderStore.activeProviderId;
      return createSearchProvider(id, () => searchProviderStore.getKey(id));
    },
    canSearch: () => searchProviderStore.canSearch,
    getResultCount: () => searchProviderStore.resultCount,
    readWithDefaultReader,
  };
}

let registered = false;

/**
 * Register built-in talent engines. UI renderers register separately via
 * `registerDefaultTalentUIs` — keeps the talent UI out of this service module's
 * graph so engine-logic consumers don't load the bottom-sheet tree.
 */
export function registerDefaultTalents(): void {
  if (registered) {
    return;
  }
  talentRegistry.register(new RenderHtmlEngine());
  talentRegistry.register(new CalculateEngine());
  talentRegistry.register(new RunJavascriptEngine());
  talentRegistry.register(new DatetimeEngine());
  const searchAccess = createSearchAccess();
  talentRegistry.register(new WebSearchEngine(searchAccess));
  talentRegistry.register(new ReadUrlEngine(searchAccess));
  // Lane A routines: the model may only list/run routines the user defined.
  // Deps are required lazily (not top-level imports) because PatternStore's
  // module graph (patternRunner -> ModelStore -> ServerStore) instantiates
  // at import time and must not be pulled in by every importer of this
  // module. registerDefaultTalents() runs at call time, so this is safe.
  const {routineStore} = require('../../automation/routineStore');
  const {automationBridge} = require('../../automation/AutomationBridge');
  const routinesDeps = {
    store: routineStore,
    bridge: automationBridge,
    // PatternStore is resolved lazily on first tool call: requiring it during
    // registration re-enters the store module graph while PalStore is still
    // initializing (PalStore calls registerDefaultTalents() in its own init),
    // which breaks module-eval order (seen as DeviceInfo mock failures).
    isPro: () =>
      require('../../store/PatternStore').patternStore.isPro as boolean,
  };
  talentRegistry.register(new ListRoutinesEngine(routinesDeps));
  talentRegistry.register(new RunRoutineEngine(routinesDeps));
  // Browser tools (Pro-gated inside the engines; the gate is checkPro in
  // BrowserEngines.ts). isPro resolves PatternStore lazily, like
  // routinesDeps, to avoid pulling its module graph in at import time.
  const browserDeps: BrowserDeps = {
    runner: getDefaultBrowserRunner(),
    isPro: () =>
      require('../../store/PatternStore').patternStore.isPro as boolean,
  };
  talentRegistry.register(new BrowserNavigateEngine(browserDeps));
  talentRegistry.register(new BrowserClickEngine(browserDeps));
  talentRegistry.register(new BrowserTypeEngine(browserDeps));
  talentRegistry.register(new BrowserExtractEngine(browserDeps));
  // Spaces (Pro-gated inside the engine; the gate is checkPro in
  // SpacesEngine.ts). isPro resolves PatternStore lazily, like
  // routinesDeps, to avoid pulling its module graph in at import time.
  const {spaceStore} = require('../spaces/store');
  talentRegistry.register(
    new CreateSpaceEngine({
      store: spaceStore,
      isPro: () =>
        require('../../store/PatternStore').patternStore.isPro as boolean,
      connectedToolkits: () => {
        try {
          const {composioStore} = require('../../store/ComposioStore');
          return (
            composioStore.connections as Array<{toolkitSlug: string}>
          ).map(c => c.toolkitSlug);
        } catch {
          return [];
        }
      },
    }),
  );
  // Composio catalog talent: declaring 'composio' in a Pal also pulls in
  // the dynamic composio_* tool engines (see deriveToolSchemas wildcard).
  // The dynamic engines register from services/composio/syncTalents when
  // the user connects their Composio project.
  talentRegistry.register(new ComposioCatalogEngine());
  // MCP catalog talent: declaring 'mcp' in a Pal also pulls in the
  // dynamic mcp_* tool engines (same wildcard pattern). The dynamic
  // engines register from services/mcp/syncTalents when the user
  // connects an MCP server. The phone agent never reads this registry
  // (fixed action vocabulary), so mcp_* tools stay chat-only.
  talentRegistry.register(new McpCatalogEngine());
  registered = true;
}

/**
 * Derive OpenAI-format tool schemas from registered engines.
 *
 * When `talentNames` is provided, only engines matching those names are
 * included — this ensures a Pal's completionSettings.tools matches its
 * pact.talents (the single source of truth for what the Pal advertises
 * to the model and what the dispatch loop will accept).
 *
 * Calls registerDefaultTalents() internally (idempotent).
 */
export function deriveToolSchemas(talentNames?: string[]): ToolDefinition[] {
  registerDefaultTalents();
  const engines = talentRegistry.getAll();
  if (!talentNames) {
    return engines.map(engine => engine.toToolDefinition());
  }
  const wanted = new Set(talentNames);
  return engines
    .filter(
      engine =>
        wanted.has(engine.name) ||
        // 'composio' is a wildcard talent: it stands for the catalog
        // engine plus every dynamically registered composio_* tool.
        (wanted.has('composio') && engine.name.startsWith('composio_')) ||
        // 'mcp' is the same wildcard for the MCP add-on's mcp_* tools.
        (wanted.has('mcp') && engine.name.startsWith('mcp_')),
    )
    .map(engine => engine.toToolDefinition());
}

/**
 * Expand a Pal's (or pattern's) declared talent names into the full set
 * of tool names the AgentRunner dispatch gate should accept.
 *
 * Why this exists: `deriveToolSchemas` treats the declared name
 * `composio` as a wildcard (catalog engine + every registered
 * `composio_*` tool engine), but AgentRunner rejects any tool call
 * whose function name is not in its `allowedTalentNames` list — and
 * that list is built from the declared names verbatim. Without this
 * expansion the model would be *offered* the composio_* tools yet every
 * call to one would be refused as "not enabled for this Pal". Callers
 * building an allowed-names list must run it through here so the
 * advertised set and the dispatchable set are the same set.
 *
 * Non-composio / non-mcp declarations pass through unchanged (order preserved,
 * no duplicates added).
 */
export function expandTalentNamesForDispatch(declared: string[]): string[] {
  if (!declared.includes('composio') && !declared.includes('mcp')) {
    return [...declared];
  }
  registerDefaultTalents();
  const expanded = [...declared];
  for (const name of talentRegistry.getNames()) {
    if (
      (name.startsWith('composio_') || name.startsWith('mcp_')) &&
      !expanded.includes(name)
    ) {
      expanded.push(name);
    }
  }
  return expanded;
}

/**
 * Fragments are folded into the single leading system message by
 * `assembleMessages`; a talent never emits its own system message.
 */
export function collectSystemPromptFragments(
  talentNames: string[],
  ctx: Omit<SystemPromptContext, 'activeTalents'>,
): string[] {
  registerDefaultTalents();
  const wanted = new Set(talentNames);
  const engineCtx: SystemPromptContext = {...ctx, activeTalents: wanted};
  return talentRegistry
    .getAll()
    .filter(
      engine =>
        wanted.has(engine.name) ||
        (wanted.has('composio') && engine.name.startsWith('composio_')) ||
        (wanted.has('mcp') && engine.name.startsWith('mcp_')),
    )
    .map(engine => engine.systemPromptFragment?.(engineCtx))
    .filter((fragment): fragment is string => !!fragment && !!fragment.trim());
}

/**
 * Test helper: reset the `registered` guard so `registerDefaultTalents()` will
 * re-register engines after a `talentRegistry.reset()` call in test teardown.
 */
export function resetRegisteredFlag(): void {
  registered = false;
}
