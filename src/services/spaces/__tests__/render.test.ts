import {
  SPACE_CSP,
  buildSpaceHtml,
  escapeHtml,
  extractRowsFromComposioData,
} from '../render';
import type {Space} from '../types';

const baseSpace = (overrides: Partial<Space> = {}): Space => ({
  id: 'space-1',
  name: 'Workout Tracker',
  kind: 'tracker',
  description: 'track my workouts',
  source: {
    toolkitSlug: 'gmail',
    label: 'Gmail',
    connected: false,
    enrichmentNote: 'Connect Gmail in Settings.',
  },
  refreshMinutes: 60,
  pinned: true,
  createdAt: 1000,
  updatedAt: 1000,
  lastRefreshedAt: null,
  lastRefreshNote: null,
  data: [{title: 'Morning run', detail: '5 km', status: 'Done'}],
  ...overrides,
});

describe('SPACE_CSP (sandbox envelope)', () => {
  it("denies every resource by default and allows only inline styles", () => {
    expect(SPACE_CSP).toContain("default-src 'none'");
    expect(SPACE_CSP).toContain("style-src 'unsafe-inline'");
    expect(SPACE_CSP).toContain("base-uri 'none'");
    expect(SPACE_CSP).toContain("form-action 'none'");
  });

  it('is present as a meta tag in generated HTML', () => {
    expect(buildSpaceHtml(baseSpace())).toContain(
      `<meta http-equiv="Content-Security-Policy" content="${SPACE_CSP}" />`,
    );
  });
});

describe('buildSpaceHtml', () => {
  it('contains no script tag, no fetch, and no external URL', () => {
    const html = buildSpaceHtml(baseSpace());
    expect(html.toLowerCase()).not.toContain('<script');
    expect(html).not.toContain('fetch(');
    expect(html).not.toContain('XMLHttpRequest');
    expect(html).not.toContain('postMessage');
    expect(html).not.toContain('http://');
    expect(html).not.toContain('https://');
  });

  it('uses the obsidian / champagne palette, not a new look', () => {
    const html = buildSpaceHtml(baseSpace());
    expect(html).toContain('#0A0C10');
    expect(html).toContain('#0F1218');
    expect(html).toContain('#FFE5B4');
  });

  it('renders rows and the refresh cadence', () => {
    const html = buildSpaceHtml(baseSpace());
    expect(html).toContain('Morning run');
    expect(html).toContain('5 km');
    expect(html).toContain('Every hour');
  });

  it('escapes untrusted connected-app data so markup cannot break out', () => {
    const hostile: Space = baseSpace({
      data: [
        {
          title: '</script><img src=x onerror=alert(1)>',
          detail: '<a href="https://evil.example">click</a>',
          status: '<b>oops</b>',
        },
      ],
    });
    const html = buildSpaceHtml(hostile);
    expect(html).not.toContain('</script><img');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<a href=');
    expect(html).toContain('&lt;/script&gt;');
    expect(html).toContain('&lt;img');
    expect(escapeHtml('<a>&"\'')).toBe('&lt;a&gt;&amp;&quot;&#39;');
  });

  it('says plainly which connection would enrich an unconnected Space', () => {
    const html = buildSpaceHtml(baseSpace({data: []}));
    expect(html).toContain('Connect Gmail');
    expect(html).toContain('Nothing here yet');
  });
});

describe('extractRowsFromComposioData', () => {
  it('reads arrays, {items}, {data}, and single objects', () => {
    expect(
      extractRowsFromComposioData([{subject: 'Receipt', snippet: '$12'}]),
    ).toEqual([{title: 'Receipt', detail: '$12', status: undefined}]);
    expect(
      extractRowsFromComposioData({items: [{title: 'Standup'}]}),
    ).toEqual([{title: 'Standup', detail: undefined, status: undefined}]);
    expect(extractRowsFromComposioData({data: [{name: 'Issue #1'}]})).toEqual([
      {title: 'Issue #1', detail: undefined, status: undefined},
    ]);
    expect(extractRowsFromComposioData({summary: 'Team offsite'})).toEqual([
      {title: 'Team offsite', detail: undefined, status: undefined},
    ]);
  });

  it('caps rows and skips items without a title', () => {
    const rows = extractRowsFromComposioData(
      Array.from({length: 60}, (_, i) => ({title: `Item ${i}`})),
      5,
    );
    expect(rows).toHaveLength(5);
    expect(extractRowsFromComposioData([{nope: 1}, {title: 'ok'}])).toEqual([
      {title: 'ok', detail: undefined, status: undefined},
    ]);
    expect(extractRowsFromComposioData(null)).toEqual([]);
  });
});
