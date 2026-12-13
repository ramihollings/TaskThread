import {observable, runInAction} from 'mobx';

type Cue = 'IDLE' | 'STANDBY' | 'SUCCESS' | 'ERROR' | 'FOCUS';

// One inactivity deadline for the whole app. Never retain a message, audio
// sample, task name or account id just to drive the avatar.
export function createAvatarPresence() {
  const cue = observable.box<Cue>('IDLE');
  let active = false;
  let opened = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function show(next: Cue) {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    runInAction(() => cue.set(next));
    if (!active || next === 'STANDBY') return;
    timer = setTimeout(
      () => show(next === 'IDLE' ? 'STANDBY' : 'IDLE'),
      next === 'IDLE' ? 45000 : next === 'ERROR' ? 2400 : 1350,
    );
  }
  return {
    get state() {
      return cue.get();
    },
    foreground(value: boolean) {
      active = value;
      show(active ? (opened ? 'FOCUS' : 'IDLE') : 'STANDBY');
      if (active) opened = false;
    },
    openedAlert() {
      if (active) show('FOCUS');
      else opened = true;
    },
    touch() {
      if (active && (cue.get() === 'IDLE' || cue.get() === 'STANDBY'))
        show('IDLE');
    },
    signal(value: 'SUCCESS' | 'ERROR' | 'FOCUS') {
      if (active) show(value);
    },
  };
}

export const avatarPresence = createAvatarPresence();
