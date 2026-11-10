/**
 * Tests for the Patterns curation script (scripts/curate-patterns/lib.js):
 * filtering logic + output schema validation.
 *
 * Pure-logic tests only — no filesystem access, no network.
 */
const {
  CATEGORIES,
  EXCLUDED,
  FREE_PATTERN_IDS,
  isExcluded,
  humanizeName,
  rebrand,
  deriveDescription,
  categorize,
  suggestTalents,
  buildEntry,
  validateEntry,
} = require('../curate-patterns/lib');

const SAMPLE_SYSTEM_MD = `# IDENTITY and PURPOSE

You are an expert content summarizer. You take content in and output a Markdown formatted summary.

# OUTPUT INSTRUCTIONS

- Only output Markdown.
`;

describe('isExcluded', () => {
  test('excludes dev/ops-oriented patterns by denylist', () => {
    expect(isExcluded('analyze_logs', SAMPLE_SYSTEM_MD)).toBe(true);
    expect(isExcluded('analyze_malware', SAMPLE_SYSTEM_MD)).toBe(true);
    expect(isExcluded('create_git_diff_commit', SAMPLE_SYSTEM_MD)).toBe(true);
    expect(isExcluded('review_code', SAMPLE_SYSTEM_MD)).toBe(true);
    expect(isExcluded('analyze_terraform_plan', SAMPLE_SYSTEM_MD)).toBe(true);
  });

  test('excludes patterns with empty or missing system.md', () => {
    expect(isExcluded('summarize', '')).toBe(true);
    expect(isExcluded('summarize', '   \n  ')).toBe(true);
    expect(isExcluded('summarize', undefined)).toBe(true);
    expect(isExcluded('summarize', null)).toBe(true);
  });

  test('keeps consumer-knowledge patterns with real content', () => {
    expect(isExcluded('summarize', SAMPLE_SYSTEM_MD)).toBe(false);
    expect(isExcluded('extract_wisdom', SAMPLE_SYSTEM_MD)).toBe(false);
    expect(isExcluded('create_flash_cards', SAMPLE_SYSTEM_MD)).toBe(false);
  });

  test('denylist is non-trivial (guards the consumer-knowledge bar)', () => {
    expect(EXCLUDED.size).toBeGreaterThan(100);
  });
});

describe('rebrand', () => {
  test('replaces Fabric mentions with neutral wording', () => {
    expect(rebrand('Use Fabric to run this')).toBe(
      'Use pattern library to run this',
    );
    expect(rebrand('the fabric pattern')).toBe('the pattern library pattern');
    expect(rebrand('no brand here')).toBe('no brand here');
  });
});

describe('humanizeName', () => {
  test('title-cases underscore names', () => {
    expect(humanizeName('extract_wisdom')).toBe('Extract Wisdom');
    expect(humanizeName('create_5_sentence_summary')).toBe(
      'Create 5 Sentence Summary',
    );
    expect(humanizeName('summarize')).toBe('Summarize');
  });
});

describe('deriveDescription', () => {
  test('derives from the IDENTITY section', () => {
    const desc = deriveDescription(SAMPLE_SYSTEM_MD);
    expect(desc).toContain('expert content summarizer');
    expect(desc.length).toBeLessThanOrEqual(201);
  });

  test('handles non-markdown identity headers (e.g. "IDENTITY and GOAL:")', () => {
    const md =
      'IDENTITY and GOAL:\n\nYou are a wise classifier of content.\n\nSTEPS:\n\n1. Label it.';
    expect(deriveDescription(md)).toContain('wise classifier');
  });

  test('falls back to first meaningful line when no identity section', () => {
    const md = '# OUTPUT\n\nDo the thing well.\n';
    expect(deriveDescription(md)).toBe('Do the thing well.');
  });

  test('rebrands fabric mentions in descriptions', () => {
    const md = '# IDENTITY and PURPOSE\n\nYou are a Fabric pattern runner.\n';
    const desc = deriveDescription(md);
    expect(desc).not.toMatch(/fabric/i);
    expect(desc).toContain('pattern library');
  });
});

describe('categorize', () => {
  test('uses the fixed taxonomy', () => {
    for (const category of [
      'summarize',
      'analyze_bill',
      'write_essay',
      'create_flash_cards',
      'analyze_claims',
      'create_logo',
      'translate',
    ]) {
      expect(CATEGORIES).toContain(categorize(category));
    }
  });

  test('assigns expected categories', () => {
    expect(categorize('summarize')).toBe('Summarize');
    expect(categorize('youtube_summary')).toBe('Summarize');
    expect(categorize('analyze_bill')).toBe('Research');
    expect(categorize('write_essay')).toBe('Writing');
    expect(categorize('create_flash_cards')).toBe('Study');
    expect(categorize('extract_wisdom')).toBe('Analysis');
    expect(categorize('create_logo')).toBe('Creativity');
    expect(categorize('translate')).toBe('Productivity');
  });
});

describe('suggestTalents', () => {
  test('suggests web_search for research patterns', () => {
    expect(suggestTalents('analyze_bill', 'about a bill', 'Research')).toEqual([
      'web_search',
    ]);
  });

  test('suggests read_url for URL-analysis patterns', () => {
    const talents = suggestTalents(
      'youtube_summary',
      'Summarize the video at the URL',
      'Summarize',
    );
    expect(talents).toContain('read_url');
  });

  test('returns empty array for plain patterns', () => {
    expect(suggestTalents('summarize', SAMPLE_SYSTEM_MD, 'Summarize')).toEqual(
      [],
    );
  });
});

describe('buildEntry + validateEntry', () => {
  test('builds a schema-valid entry', () => {
    const entry = buildEntry('summarize', SAMPLE_SYSTEM_MD, '');
    expect(validateEntry(entry)).toEqual([]);
    expect(entry.id).toBe('summarize');
    expect(entry.name).toBe('Summarize');
    expect(entry.category).toBe('Summarize');
    expect(entry.systemPrompt).toContain('expert content summarizer');
    expect(entry.userTemplate).toBe('');
    expect(entry.isFree).toBe(true);
  });

  test('marks non-free patterns correctly', () => {
    const entry = buildEntry('extract_wisdom', SAMPLE_SYSTEM_MD, 'INPUT:');
    expect(entry.isFree).toBe(true);
    const pro = buildEntry('analyze_patent', SAMPLE_SYSTEM_MD, '');
    expect(pro.isFree).toBe(false);
  });

  test('free tier is ~15 broadly appealing patterns', () => {
    expect(FREE_PATTERN_IDS.size).toBeGreaterThanOrEqual(14);
    expect(FREE_PATTERN_IDS.size).toBeLessThanOrEqual(16);
    for (const id of [
      'summarize',
      'extract_wisdom',
      'create_flash_cards',
      'create_5_sentence_summary',
    ]) {
      expect(FREE_PATTERN_IDS.has(id)).toBe(true);
    }
  });

  test('validateEntry catches schema violations', () => {
    expect(validateEntry({})).not.toEqual([]);
    expect(
      validateEntry({
        id: 'Bad Id!',
        name: 'x',
        description: 'x',
        category: 'Nope',
        systemPrompt: '  ',
        userTemplate: '',
        suggestedTalents: ['web_search'],
        isFree: false,
      }),
    ).toEqual(
      expect.arrayContaining([
        expect.stringContaining('id'),
        expect.stringContaining('category'),
        expect.stringContaining('systemPrompt'),
      ]),
    );
    expect(
      validateEntry({
        id: 'ok_id',
        name: 'x',
        description: 'x',
        category: 'Summarize',
        systemPrompt: 'prompt',
        userTemplate: '',
        suggestedTalents: 'web_search',
        isFree: false,
      }),
    ).toEqual([expect.stringContaining('suggestedTalents')]);
  });
});
