import {
  BrowserClickEngine,
  BrowserDeps,
  BrowserExtractEngine,
  BrowserNavigateEngine,
  BrowserTypeEngine,
  browserActionLabel,
} from '../BrowserEngines';
import {
  deriveToolSchemas,
  registerDefaultTalents,
  resetRegisteredFlag,
  talentRegistry,
} from '../index';
import {allowReadUrls, resetReadUrlAllowlist} from '../readUrlAllowlist';
import type {BrowserRunResult, BrowserRunner} from '../../browser/types';

const okPage: BrowserRunResult = {
  ok: true,
  page: {
    url: 'https://example.com/',
    title: 'Example',
    text: 'hello page',
    truncated: false,
  },
};

type FakeRunner = BrowserRunner & {
  navigate: jest.Mock;
  click: jest.Mock;
  type: jest.Mock;
  extract: jest.Mock;
};

const fakeRunner = (
  impl: Partial<
    Record<'navigate' | 'click' | 'type' | 'extract', BrowserRunResult>
  > = {},
): FakeRunner => ({
  navigate: jest.fn(async () => impl.navigate ?? okPage),
  click: jest.fn(
    async () => impl.click ?? {...okPage, elementLabel: 'Sign in'},
  ),
  type: jest.fn(async () => impl.type ?? {...okPage, elementLabel: 'Search'}),
  extract: jest.fn(async () => impl.extract ?? okPage),
  getCurrentUrl: () => 'https://example.com/',
});

const deps = (runner: BrowserRunner, pro = true): BrowserDeps => ({
  runner,
  isPro: () => pro,
});

const engines = (d: BrowserDeps) => [
  new BrowserNavigateEngine(d),
  new BrowserClickEngine(d),
  new BrowserTypeEngine(d),
  new BrowserExtractEngine(d),
];

const call = (engine: {execute: (a: Record<string, any>) => Promise<any>}) =>
  engine.execute({url: 'https://example.com', target: 'Search', text: 'hi'});

beforeEach(() => {
  resetReadUrlAllowlist();
});

describe('Pro gating (all four tools)', () => {
  it('refuses every browser tool when the user is not Pro', async () => {
    const runner = fakeRunner();
    for (const engine of engines(deps(runner, false))) {
      const result = await call(engine);
      expect(result.type).toBe('error');
      expect(result.summary).toContain('Task Thread Pro is required');
      if (result.type === 'error') {
        expect(result.errorMessage).toContain('Task Thread Pro feature');
      }
    }
    expect(runner.navigate).not.toHaveBeenCalled();
    expect(runner.click).not.toHaveBeenCalled();
    expect(runner.type).not.toHaveBeenCalled();
    expect(runner.extract).not.toHaveBeenCalled();
  });

  it('refuses (never crashes) when the entitlement check throws', async () => {
    const runner = fakeRunner();
    const engine = new BrowserNavigateEngine({
      runner,
      isPro: () => {
        throw new Error('store not ready');
      },
    });
    const result = await engine.execute({url: 'https://example.com'});
    expect(result.type).toBe('error');
    expect(runner.navigate).not.toHaveBeenCalled();
  });
});

describe('BrowserNavigateEngine', () => {
  it('exposes name "browser_navigate"', () => {
    expect(new BrowserNavigateEngine(deps(fakeRunner())).name).toBe(
      'browser_navigate',
    );
  });

  it('rejects missing, non-http(s), and credentialed URLs', async () => {
    const runner = fakeRunner();
    const engine = new BrowserNavigateEngine(deps(runner));
    for (const args of [
      {},
      {url: '   '},
      {url: 'ftp://example.com/file'},
      // eslint-disable-next-line no-script-url -- This malicious fixture must be rejected before the browser runner is called.
      {url: 'javascript:alert(1)'},
      {url: 'https://user:pass@example.com/'},
      {url: 'not a url'},
    ]) {
      const result = await engine.execute(args);
      expect(result.type).toBe('error');
    }
    expect(runner.navigate).not.toHaveBeenCalled();
  });

  it('rejects URLs that are not from search results or the user', async () => {
    const runner = fakeRunner();
    const engine = new BrowserNavigateEngine(deps(runner));
    const result = await engine.execute({url: 'https://evil.example/phish'});
    expect(result.type).toBe('error');
    expect(result.summary).toContain('not from a web_search result');
    expect(runner.navigate).not.toHaveBeenCalled();
  });

  it('opens an allowed URL and returns the wrapped page text', async () => {
    allowReadUrls(['https://example.com']);
    const runner = fakeRunner();
    const engine = new BrowserNavigateEngine(deps(runner));
    const result = await engine.execute({url: 'https://example.com'});
    expect(runner.navigate).toHaveBeenCalledWith('https://example.com/');
    expect(result.type).toBe('text');
    expect(result.summary).toContain('Open https://example.com/');
    expect(result.summary).toContain('Example');
    expect(result.summary).toContain('hello page');
    expect(result.summary).toContain('UNTRUSTED WEB CONTENT');
  });

  it('strips a smuggled fragment before navigating', async () => {
    allowReadUrls(['https://example.com/page']);
    const runner = fakeRunner();
    const engine = new BrowserNavigateEngine(deps(runner));
    await engine.execute({url: 'https://example.com/page#secret-data'});
    expect(runner.navigate).toHaveBeenCalledWith('https://example.com/page');
  });

  it('maps a runner failure to an error result', async () => {
    allowReadUrls(['https://example.com']);
    const runner = fakeRunner({
      navigate: {ok: false, error: 'could not load: timeout'},
    });
    const engine = new BrowserNavigateEngine(deps(runner));
    const result = await engine.execute({url: 'https://example.com'});
    expect(result.type).toBe('error');
    if (result.type === 'error') {
      expect(result.errorMessage).toContain('timeout');
    }
  });
});

describe('BrowserClickEngine', () => {
  it('clicks and leads with the plain-language label', async () => {
    const runner = fakeRunner();
    const engine = new BrowserClickEngine(deps(runner));
    const result = await engine.execute({target: 'Sign in'});
    expect(runner.click).toHaveBeenCalledWith('Sign in');
    expect(result.type).toBe('text');
    expect(result.summary.startsWith('Click "Sign in"')).toBe(true);
    expect(result.summary).toContain('hello page');
  });

  it('rejects a missing target and maps runner errors', async () => {
    const runner = fakeRunner({
      click: {ok: false, error: 'no element matches target "Nope"'},
    });
    const engine = new BrowserClickEngine(deps(runner));
    expect((await engine.execute({})).type).toBe('error');
    expect((await engine.execute({target: '  '})).type).toBe('error');
    const result = await engine.execute({target: 'Nope'});
    expect(result.type).toBe('error');
    if (result.type === 'error') {
      expect(result.errorMessage).toContain('no element matches');
    }
  });
});

describe('BrowserTypeEngine', () => {
  it('types and reports what was typed into a normal field', async () => {
    const runner = fakeRunner();
    const engine = new BrowserTypeEngine(deps(runner));
    const result = await engine.execute({
      target: 'Search',
      text: 'hotels in Lisbon',
    });
    expect(runner.type).toHaveBeenCalledWith('Search', 'hotels in Lisbon');
    expect(result.type).toBe('text');
    expect(result.summary).toContain('Type "hotels in Lisbon" into "Search"');
  });

  it('never echoes text typed into a password field', async () => {
    const runner = fakeRunner({
      type: {...okPage, elementLabel: 'Password', passwordField: true},
    });
    const engine = new BrowserTypeEngine(deps(runner));
    const result = await engine.execute({
      target: 'Password',
      text: 'hunter2-secret',
    });
    expect(result.type).toBe('text');
    expect(result.summary).not.toContain('hunter2-secret');
    expect(result.summary).toContain('password field');
  });

  it('rejects missing target or text', async () => {
    const runner = fakeRunner();
    const engine = new BrowserTypeEngine(deps(runner));
    expect((await engine.execute({text: 'x'})).type).toBe('error');
    expect((await engine.execute({target: 'Search'})).type).toBe('error');
    expect((await engine.execute({target: 'Search', text: ''})).type).toBe(
      'error',
    );
    expect(runner.type).not.toHaveBeenCalled();
  });
});

describe('BrowserExtractEngine', () => {
  it('extracts the whole page or one selector', async () => {
    const runner = fakeRunner();
    const engine = new BrowserExtractEngine(deps(runner));
    const whole = await engine.execute({});
    expect(runner.extract).toHaveBeenCalledWith(undefined);
    expect(whole.type).toBe('text');
    expect(whole.summary).toContain('hello page');

    const part = await engine.execute({selector: 'main article'});
    expect(runner.extract).toHaveBeenCalledWith('main article');
    expect(part.summary).toContain('Read the content matching "main article"');
  });
});

describe('tool definitions (QikBot schemas, verbatim descriptions)', () => {
  it('browser_navigate', () => {
    const def = new BrowserNavigateEngine(
      deps(fakeRunner()),
    ).toToolDefinition();
    expect(def.function.name).toBe('browser_navigate');
    expect(def.function.description).toBe(
      'Navigates the on-device Chromium browser to a specified website URL and parses title and page content.',
    );
    expect(def.function.parameters.required).toEqual(['url']);
    expect(def.function.parameters.properties.url.type).toBe('string');
  });

  it('browser_click', () => {
    const def = new BrowserClickEngine(deps(fakeRunner())).toToolDefinition();
    expect(def.function.name).toBe('browser_click');
    expect(def.function.description).toBe(
      'Clicks an interactive element, button, or link on the active Chromium browser page.',
    );
    expect(def.function.parameters.required).toEqual(['target']);
  });

  it('browser_type', () => {
    const def = new BrowserTypeEngine(deps(fakeRunner())).toToolDefinition();
    expect(def.function.name).toBe('browser_type');
    expect(def.function.description).toBe(
      'Types text into a search bar, input field, or form on the active Chromium browser page.',
    );
    expect(def.function.parameters.required).toEqual(['target', 'text']);
  });

  it('browser_extract', () => {
    const def = new BrowserExtractEngine(deps(fakeRunner())).toToolDefinition();
    expect(def.function.name).toBe('browser_extract');
    expect(def.function.description).toBe(
      'Extracts textual content or structured data from the active Chromium browser page.',
    );
    expect(def.function.parameters.properties.selector.type).toBe('string');
    expect(def.function.parameters.required ?? []).toEqual([]);
  });
});

describe('browserActionLabel', () => {
  it('produces plain-language labels', () => {
    expect(browserActionLabel('navigate', {url: 'https://a.b'})).toBe(
      'Open https://a.b',
    );
    expect(browserActionLabel('click', {elementLabel: 'Sign in'})).toBe(
      'Click "Sign in"',
    );
    expect(browserActionLabel('click', {target: '#btn'})).toBe('Click "#btn"');
    expect(
      browserActionLabel('type', {elementLabel: 'Search', text: 'lisbon'}),
    ).toBe('Type "lisbon" into "Search"');
    expect(browserActionLabel('extract', {})).toBe('Read the page content');
  });

  it('hides password text', () => {
    const label = browserActionLabel('type', {
      elementLabel: 'Password',
      text: 'hunter2',
      passwordField: true,
    });
    expect(label).not.toContain('hunter2');
    expect(label).toContain('password field');
  });
});

describe('system prompt fragment (confirmation contract)', () => {
  const ctx = (talents: string[]) => ({
    now: new Date(),
    maxToolTurns: 8,
    activeTalents: new Set(talents),
  });

  it('requires plain-language confirmation before click/type', () => {
    const engine = new BrowserNavigateEngine(deps(fakeRunner()));
    const fragment = engine.systemPromptFragment(
      ctx(['browser_navigate', 'browser_click', 'browser_type']),
    );
    expect(fragment).toContain('CONFIRM FIRST');
    expect(fragment).toContain('browser_click');
    expect(fragment).toContain('browser_type');
  });

  it('omits the confirmation rule when click/type are inactive', () => {
    const engine = new BrowserNavigateEngine(deps(fakeRunner()));
    const fragment = engine.systemPromptFragment(ctx(['browser_navigate']));
    expect(fragment).toContain('browser_navigate');
    expect(fragment).not.toContain('CONFIRM FIRST');
    expect(fragment).not.toContain('browser_click');
  });

  it('is null when browser_navigate itself is inactive', () => {
    const engine = new BrowserNavigateEngine(deps(fakeRunner()));
    expect(engine.systemPromptFragment(ctx(['calculate']))).toBeNull();
  });
});

describe('registration', () => {
  beforeEach(() => {
    talentRegistry.reset();
    resetRegisteredFlag();
  });

  it('registerDefaultTalents registers all four browser tools', () => {
    registerDefaultTalents();
    for (const name of [
      'browser_navigate',
      'browser_click',
      'browser_type',
      'browser_extract',
    ]) {
      expect(talentRegistry.has(name)).toBe(true);
    }
    const schemas = deriveToolSchemas([
      'browser_navigate',
      'browser_click',
      'browser_type',
      'browser_extract',
    ]).map(s => s.function.name);
    expect(schemas.sort()).toEqual([
      'browser_click',
      'browser_extract',
      'browser_navigate',
      'browser_type',
    ]);
  });
});
