import {
  expandTalentNamesForDispatch,
  registerDefaultTalents,
  resetRegisteredFlag,
} from '../index';
import {talentRegistry} from '../TalentRegistry';
import {ComposioToolEngine} from '../ComposioEngines';

/**
 * The dispatch gate (AgentRunner) accepts a tool call only when its
 * function name is in the run's allowedTalentNames. These tests pin
 * the expansion that keeps the advertised composio_* tool schemas and
 * the dispatchable set identical for a Pal declaring just `composio`.
 */
describe('expandTalentNamesForDispatch', () => {
  const fakeTool = {
    slug: 'GMAIL_SEND_EMAIL',
    name: 'Send email',
    description: 'Send an email',
    toolkitSlug: 'gmail',
    parameters: {type: 'object', properties: {}},
  };

  beforeEach(() => {
    talentRegistry.reset();
    resetRegisteredFlag();
    registerDefaultTalents();
    talentRegistry.register(
      new ComposioToolEngine(fakeTool, {
        execute: async () => ({successful: true, data: {}}),
      }),
    );
  });

  afterEach(() => {
    talentRegistry.reset();
    resetRegisteredFlag();
  });

  it('passes non-composio declarations through unchanged', () => {
    expect(expandTalentNamesForDispatch(['calculate', 'web_search'])).toEqual([
      'calculate',
      'web_search',
    ]);
    expect(expandTalentNamesForDispatch([])).toEqual([]);
  });

  it('expands a composio declaration to the registered composio_* tools', () => {
    const expanded = expandTalentNamesForDispatch(['calculate', 'composio']);
    expect(expanded).toContain('composio');
    expect(expanded).toContain('composio_gmail_send_email');
    expect(expanded).toContain('calculate');
    // Order of the declared names is preserved, expansion appended.
    expect(expanded.indexOf('calculate')).toBe(0);
    expect(expanded.indexOf('composio')).toBe(1);
  });

  it('adds no duplicates and no composio_* names when none are registered', () => {
    talentRegistry.unregister('composio_gmail_send_email');
    expect(expandTalentNamesForDispatch(['composio'])).toEqual(['composio']);
  });

  it('every expanded composio_* name resolves in the registry (dispatchable)', () => {
    const expanded = expandTalentNamesForDispatch(['composio']);
    for (const name of expanded.filter(n => n.startsWith('composio_'))) {
      expect(talentRegistry.get(name)).toBeDefined();
    }
  });
});
