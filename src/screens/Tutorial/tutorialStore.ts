import {makeAutoObservable, runInAction} from 'mobx';
import {makePersistable} from 'mobx-persist-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * First-run tutorial dismissal, persisted. The tutorial shows once —
 * on the first launch after onboarding completes — and never re-appears
 * once dismissed (Skip, Done, or opening help from the last step all
 * dismiss). Kept in its own store (not UIStore) so the tutorial owns
 * its own flag and no other worker's store file is touched.
 */
class TutorialStore {
  /** True once the user has dismissed the tutorial by any path. */
  hasDismissedTutorial: boolean = false;

  constructor() {
    makeAutoObservable(this);
    makePersistable(this, {
      name: 'TutorialStore',
      properties: ['hasDismissedTutorial'],
      storage: AsyncStorage,
    });
  }

  dismissTutorial() {
    runInAction(() => {
      this.hasDismissedTutorial = true;
    });
  }

  /** Test / dev only — re-show the tutorial on next launch. */
  resetTutorial() {
    runInAction(() => {
      this.hasDismissedTutorial = false;
    });
  }
}

export const tutorialStore = new TutorialStore();
