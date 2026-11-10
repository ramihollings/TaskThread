import {
  KNOWLEDGE_BASE_ARTICLES,
  getKnowledgeArticle,
  searchKnowledgeBase,
} from '../knowledgeBase';

const REQUIRED_IDS = [
  'getting-started',
  'threads',
  'models',
  'privacy',
  'pro',
  'routines',
  'spaces',
  'mcp',
  'troubleshooting',
];

describe('knowledgeBase content', () => {
  it('covers all nine required articles with unique ids', () => {
    const ids = KNOWLEDGE_BASE_ARTICLES.map(a => a.id);
    expect(ids).toEqual(expect.arrayContaining(REQUIRED_IDS));
    expect(new Set(ids).size).toBe(ids.length);
    for (const article of KNOWLEDGE_BASE_ARTICLES) {
      expect(article.title.trim().length).toBeGreaterThan(0);
      expect(article.category.trim().length).toBeGreaterThan(0);
      expect(article.body.trim().length).toBeGreaterThan(100);
    }
  });

  // Old name assembled dynamically so a repo-wide rename sweep cannot
  // rewrite this assertion into a tautology (it did once: /BotMind/
  // became /Task Thread/ in this file during the rename build).
  it('uses the new name Task Thread, never the old name', () => {
    const oldName = 'Bot' + 'Mind';
    const text = KNOWLEDGE_BASE_ARTICLES.map(
      a => `${a.title}\n${a.body}`,
    ).join('\n');
    expect(text).toMatch(/Task Thread/);
    expect(text).not.toMatch(new RegExp(oldName));
  });

  it('does not state Pro prices as final', () => {
    const text = KNOWLEDGE_BASE_ARTICLES.map(
      a => `${a.title}\n${a.body}`,
    ).join('\n');
    expect(text).not.toMatch(/\$9\.99\/mo/);
    expect(text).not.toMatch(/\$79\.99\/yr/);
    expect(text).toMatch(/pricing in the app/);
  });

  it('search returns everything for an empty query', () => {
    expect(searchKnowledgeBase('')).toHaveLength(
      KNOWLEDGE_BASE_ARTICLES.length,
    );
    expect(searchKnowledgeBase('   ')).toHaveLength(
      KNOWLEDGE_BASE_ARTICLES.length,
    );
  });

  it('search filters titles and body text, case-insensitively', () => {
    const byTitle = searchKnowledgeBase('routines');
    expect(byTitle.map(a => a.id)).toContain('routines');
    const byBody = searchKnowledgeBase('HTTPS');
    expect(byBody.map(a => a.id)).toContain('mcp');
    expect(byBody.map(a => a.id)).toContain('privacy');
    const multiWord = searchKnowledgeBase('startup diagnostic');
    expect(multiWord.map(a => a.id)).toEqual(['troubleshooting']);
    expect(searchKnowledgeBase('zzzzqqq')).toHaveLength(0);
  });

  it('getKnowledgeArticle resolves ids for tutorial deep links', () => {
    expect(getKnowledgeArticle('threads')?.title).toMatch(/Threads/);
    expect(getKnowledgeArticle('no-such-article')).toBeUndefined();
  });
});
