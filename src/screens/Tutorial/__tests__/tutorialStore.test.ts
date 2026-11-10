import {tutorialStore} from '../tutorialStore';

describe('tutorialStore', () => {
  beforeEach(() => {
    tutorialStore.resetTutorial();
  });

  it('starts not dismissed', () => {
    expect(tutorialStore.hasDismissedTutorial).toBe(false);
  });

  it('dismissTutorial flips the flag', () => {
    tutorialStore.dismissTutorial();
    expect(tutorialStore.hasDismissedTutorial).toBe(true);
  });

  it('resetTutorial clears the flag again (test/dev only)', () => {
    tutorialStore.dismissTutorial();
    tutorialStore.resetTutorial();
    expect(tutorialStore.hasDismissedTutorial).toBe(false);
  });
});
