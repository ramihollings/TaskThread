import {classifySpaceDescription, sourceFor, titleFromDescription} from '../classify';

describe('classifySpaceDescription', () => {
  it('classifies "track my workouts" as a tracker', () => {
    const c = classifySpaceDescription('track my workouts');
    expect(c.kind).toBe('tracker');
    expect(c.title).toMatch(/workout/i);
  });

  it('classifies "plan next week\'s meals" as a calendar-backed planner', () => {
    const c = classifySpaceDescription("plan next week's meals");
    expect(c.kind).toBe('planner');
    expect(c.toolkitSlug).toBe('googlecalendar');
    expect(c.refreshMinutes).toBe(30);
  });

  it('classifies "a board for the house move" as a board', () => {
    const c = classifySpaceDescription('a board for the house move');
    expect(c.kind).toBe('board');
  });

  it('classifies a GitHub board from repo language', () => {
    const c = classifySpaceDescription('a board for my repo issues');
    expect(c.kind).toBe('board');
    expect(c.toolkitSlug).toBe('github');
  });

  it('classifies an email tracker from Gmail language', () => {
    const c = classifySpaceDescription('track my email receipts');
    expect(c.kind).toBe('tracker');
    expect(c.toolkitSlug).toBe('gmail');
  });

  it('defaults to a tracker with a usable title for vague input', () => {
    const c = classifySpaceDescription('my stuff');
    expect(c.kind).toBe('tracker');
    expect(c.title).toBeTruthy();
  });

  it('titleFromDescription strips the leading verb', () => {
    expect(titleFromDescription('please create a workout tracker')).toMatch(
      /workout/i,
    );
    expect(titleFromDescription('')).toBe('My Space');
  });
});

describe('sourceFor', () => {
  it('marks a connected app as connected', () => {
    const c = classifySpaceDescription("plan next week's meals");
    const source = sourceFor(c, ['googlecalendar']);
    expect(source.connected).toBe(true);
    expect(source.enrichmentNote).toMatch(/Refreshes from Google Calendar/);
  });

  it('says plainly which connection would enrich an unconnected Space', () => {
    const c = classifySpaceDescription("plan next week's meals");
    const source = sourceFor(c, []);
    expect(source.connected).toBe(false);
    expect(source.enrichmentNote).toMatch(/Connect Google Calendar/);
  });
});
