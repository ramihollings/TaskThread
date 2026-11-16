import {talentRegistry} from '../../talents/TalentRegistry';
import {ComposioToolEngine} from '../../talents/ComposioEngines';
import {
  composioEngineNameForToolkit,
  createComposioSpaceFetcher,
} from '../composioRefresh';
import type {Space} from '../types';

const space = (overrides: Partial<Space> = {}): Space => ({
  id: 'space-1',
  name: 'Meal Planner',
  kind: 'planner',
  description: "plan next week's meals",
  source: {
    toolkitSlug: 'googlecalendar',
    label: 'Google Calendar',
    connected: true,
    enrichmentNote: 'Refreshes from Google Calendar.',
  },
  refreshMinutes: 30,
  pinned: true,
  createdAt: 0,
  updatedAt: 0,
  lastRefreshedAt: null,
  lastRefreshNote: null,
  data: [],
  ...overrides,
});

const registerFakeEngine = (slug: string, data: unknown) => {
  const engine = new ComposioToolEngine(
    {
      slug,
      name: 'List events',
      description: 'List calendar events',
      toolkitSlug: 'googlecalendar',
      parameters: {type: 'object', properties: {}},
    },
    {
      execute: async () => ({successful: true, data}),
    },
  );
  talentRegistry.register(engine);
  return engine;
};

describe('composioEngineNameForToolkit', () => {
  it('prefers a list-style tool for the toolkit', () => {
    expect(
      composioEngineNameForToolkit('googlecalendar', [
        'composio_googlecalendar_create_event',
        'composio_googlecalendar_list_events',
      ]),
    ).toBe('composio_googlecalendar_list_events');
    expect(
      composioEngineNameForToolkit('gmail', ['composio_slack_post_message']),
    ).toBeNull();
  });
});

describe('createComposioSpaceFetcher (mocked Composio tools)', () => {
  beforeEach(() => {
    talentRegistry.reset();
  });

  it('refreshes a calendar-backed planner from the registered composio tool', async () => {
    registerFakeEngine('GOOGLECALENDAR_LIST_EVENTS', {
      items: [
        {summary: 'Dentist', start: 'Tue 9am'},
        {summary: 'Team lunch', start: 'Wed 12pm'},
      ],
    });
    const fetcher = createComposioSpaceFetcher(() => ['googlecalendar']);
    const result = await fetcher(space());
    // The engine summary wraps data as "Name (toolkit) result:\n<JSON>" —
    // the fetcher must unwrap that, not return zero rows.
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0].title).toBe('Dentist');
    expect(result.note).toMatch(/Refreshed from Google Calendar: 2 item/);
  });

  it('refreshes a Gmail-backed tracker from Gmail tools', async () => {
    const engine = new ComposioToolEngine(
      {
        slug: 'GMAIL_FETCH_EMAILS',
        name: 'Fetch emails',
        description: 'Fetch emails',
        toolkitSlug: 'gmail',
        parameters: {type: 'object', properties: {}},
      },
      {
        execute: async () => ({
          successful: true,
          data: [{subject: 'Receipt: $12', snippet: 'Coffee'}],
        }),
      },
    );
    talentRegistry.register(engine);
    const fetcher = createComposioSpaceFetcher(() => ['gmail']);
    const result = await fetcher(
      space({
        kind: 'tracker',
        source: {
          toolkitSlug: 'gmail',
          label: 'Gmail',
          connected: true,
          enrichmentNote: 'Refreshes from Gmail.',
        },
      }),
    );
    expect(result.rows).toEqual([
      {title: 'Receipt: $12', detail: 'Coffee', status: undefined},
    ]);
  });

  it('says plainly when the app is not connected — the Space still works', async () => {
    const fetcher = createComposioSpaceFetcher(() => []);
    const result = await fetcher(space());
    expect(result.rows).toEqual([]);
    expect(result.note).toMatch(/Google Calendar is not connected/);
  });

  it('says plainly when no tool is registered for a connected app', async () => {
    const fetcher = createComposioSpaceFetcher(() => ['googlecalendar']);
    const result = await fetcher(space());
    expect(result.rows).toEqual([]);
    expect(result.note).toMatch(/No Google Calendar tool is available/);
  });

  it('turns a tool error into a plain note, not a throw', async () => {
    const engine = new ComposioToolEngine(
      {
        slug: 'GOOGLECALENDAR_LIST_EVENTS',
        name: 'List events',
        description: 'List events',
        toolkitSlug: 'googlecalendar',
        parameters: {type: 'object', properties: {}},
      },
      {
        execute: async () => ({
          successful: false,
          data: null,
          error: 'auth expired',
        }),
      },
    );
    talentRegistry.register(engine);
    const fetcher = createComposioSpaceFetcher(() => ['googlecalendar']);
    const result = await fetcher(space());
    expect(result.rows).toEqual([]);
    expect(result.note).toMatch(/Refresh from Google Calendar failed/);
  });
});

describe('safe automatic Space refresh selection', () => {
  it('never falls back to a mutating or ambiguous tool', () => {
    expect(
      composioEngineNameForToolkit('gmail', ['composio_gmail_send_email']),
    ).toBeNull();
    expect(
      composioEngineNameForToolkit('gmail', [
        'composio_gmail_get_and_delete_email',
      ]),
    ).toBeNull();
    expect(
      composioEngineNameForToolkit('gmail', [
        'composio_gmail_delete_recent_email',
      ]),
    ).toBeNull();
  });
  it('marks disconnected and failed refreshes as preserving saved content', async () => {
    talentRegistry.reset();
    const fetcher = createComposioSpaceFetcher(() => []);
    expect(await fetcher(space({data: [{title: 'Keep me'}]}))).toEqual(
      expect.objectContaining({preserveData: true}),
    );
  });
});
