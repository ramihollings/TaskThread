import {TUTORIAL_STEPS, tutorialStepsHaveValidArticles} from '../tutorialSteps';
import {getKnowledgeArticle} from '../../../content/knowledgeBase';
import {l10n} from '../../../locales';

describe('TUTORIAL_STEPS', () => {
  it('covers the six required topics, in order', () => {
    expect(TUTORIAL_STEPS.map(step => step.id)).toEqual([
      'first-message',
      'threads',
      'patterns',
      'indicator',
      'memory',
      'help',
    ]);
  });

  it('every step has title/body copy in the locale', () => {
    const steps = l10n.en.onboarding.tutorial.steps;
    for (const step of TUTORIAL_STEPS) {
      expect(steps[step.id].title).toBeTruthy();
      expect(steps[step.id].body).toBeTruthy();
    }
  });

  it('every step links to a real knowledge-base article', () => {
    expect(tutorialStepsHaveValidArticles()).toBe(true);
    for (const step of TUTORIAL_STEPS) {
      expect(getKnowledgeArticle(step.articleId)).toBeDefined();
    }
  });

  it('the indicator step quotes the real footer labels', () => {
    const body = l10n.en.onboarding.tutorial.steps.indicator.body;
    expect(body).toContain('Answered on-device');
    expect(body).toContain('Answered by cloud');
  });

  it('the patterns step states the real free count', () => {
    const body = l10n.en.onboarding.tutorial.steps.patterns.body;
    expect(body).toContain('15 Patterns are free');
    expect(body).toContain('all 100');
  });
});
