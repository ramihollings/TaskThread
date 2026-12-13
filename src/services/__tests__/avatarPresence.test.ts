import {createAvatarPresence} from '../avatarPresence';

describe('shared avatar cues', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('resets the sleep timer on input, sleeps once and wakes on touch', () => {
    const presence = createAvatarPresence();
    presence.foreground(true);
    jest.advanceTimersByTime(40000);
    presence.touch();
    jest.advanceTimersByTime(40000);
    expect(presence.state).toBe('IDLE');
    jest.advanceTimersByTime(5000);
    expect(presence.state).toBe('STANDBY');
    expect(jest.getTimerCount()).toBe(0);
    presence.touch();
    expect(presence.state).toBe('IDLE');
  });

  it('replaces a flourish with an error and cancels all timers on background', () => {
    const presence = createAvatarPresence();
    presence.foreground(true);
    presence.signal('SUCCESS');
    expect(presence.state).toBe('SUCCESS');
    presence.signal('ERROR');
    presence.touch();
    jest.advanceTimersByTime(1500);
    expect(presence.state).toBe('ERROR');
    jest.advanceTimersByTime(900);
    expect(presence.state).toBe('IDLE');
    presence.foreground(false);
    presence.signal('SUCCESS');
    expect(presence.state).toBe('STANDBY');
    expect(jest.getTimerCount()).toBe(0);
  });

  it('plays a queued alert once on foreground', () => {
    const presence = createAvatarPresence();
    presence.openedAlert();
    expect(jest.getTimerCount()).toBe(0);
    presence.foreground(true);
    expect(presence.state).toBe('FOCUS');
    jest.advanceTimersByTime(1350);
    expect(presence.state).toBe('IDLE');
    presence.foreground(false);
    presence.foreground(true);
    expect(presence.state).toBe('IDLE');
  });
});
