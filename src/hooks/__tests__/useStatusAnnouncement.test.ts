import {act, renderHook} from '@testing-library/react-native';
import {AccessibilityInfo, InteractionManager, Platform} from 'react-native';

import {useStatusAnnouncement} from '../useStatusAnnouncement';

describe('useStatusAnnouncement', () => {
  let announceSpy: jest.SpyInstance;
  const originalOS = Platform.OS;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    announceSpy = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(jest.fn());
    (Platform as any).OS = 'ios';
  });

  afterEach(() => {
    (Platform as any).OS = originalOS;
    announceSpy.mockRestore();
    jest.useRealTimers();
  });

  it('announces a non-empty message and ignores empty/whitespace messages', () => {
    const {result} = renderHook(() => useStatusAnnouncement());

    act(() => {
      expect(result.current.announce('   ')).toBe(false);
      expect(result.current.announce('Loading models')).toBe(true);
    });

    expect(announceSpy).toHaveBeenCalledTimes(1);
    expect(announceSpy).toHaveBeenCalledWith('Loading models');
  });

  it('deduplicates identical consecutive polite messages even after cooldown', () => {
    const {result} = renderHook(() =>
      useStatusAnnouncement({cooldownMs: 4000}),
    );

    act(() => {
      result.current.announce('Thinking');
    });
    jest.advanceTimersByTime(10000);
    act(() => {
      expect(result.current.announce('Thinking')).toBe(false);
    });

    expect(announceSpy).toHaveBeenCalledTimes(1);
  });

  it('throttles different polite messages within the cooldown window and allows after cooldown', () => {
    const {result} = renderHook(() =>
      useStatusAnnouncement({cooldownMs: 4000}),
    );

    act(() => {
      expect(result.current.announce('Step 1')).toBe(true);
      jest.advanceTimersByTime(2000);
      expect(result.current.announce('Step 2')).toBe(false);
      jest.advanceTimersByTime(2000);
      expect(result.current.announce('Step 3')).toBe(true);
    });

    expect(announceSpy).toHaveBeenCalledTimes(2);
    expect(announceSpy).toHaveBeenNthCalledWith(1, 'Step 1');
    expect(announceSpy).toHaveBeenNthCalledWith(2, 'Step 3');
  });

  it('bypasses cooldown and deduplication for assertive priority messages', () => {
    const {result} = renderHook(() =>
      useStatusAnnouncement({cooldownMs: 4000}),
    );

    act(() => {
      result.current.announce('Network error', {priority: 'assertive'});
      jest.advanceTimersByTime(100);
      result.current.announce('Network error', {priority: 'assertive'});
    });

    expect(announceSpy).toHaveBeenCalledTimes(2);
  });

  it('respects iosOnly flag to prevent double announcements on Android', () => {
    (Platform as any).OS = 'android';
    const {result} = renderHook(() => useStatusAnnouncement());

    act(() => {
      expect(result.current.announce('Alert', {iosOnly: true})).toBe(false);
    });
    expect(announceSpy).not.toHaveBeenCalled();

    (Platform as any).OS = 'ios';
    act(() => {
      expect(result.current.announce('Alert', {iosOnly: true})).toBe(true);
    });
    expect(announceSpy).toHaveBeenCalledWith('Alert');
  });

  it('allows repeating a message after reset()', () => {
    const {result} = renderHook(() =>
      useStatusAnnouncement({cooldownMs: 4000}),
    );

    act(() => {
      result.current.announce('Saved');
      result.current.reset();
      result.current.announce('Saved');
    });

    expect(announceSpy).toHaveBeenCalledTimes(2);
  });

  it('defers iOS announcements when deferAfterInteractions is enabled and cleans up on unmount', () => {
    const cancelMock = jest.fn();
    let scheduledTask: (() => void) | null = null;
    const interactionSpy = jest
      .spyOn(InteractionManager, 'runAfterInteractions')
      .mockImplementation((task?: any) => {
        scheduledTask = typeof task === 'function' ? task : null;
        return {
          then: jest.fn(),
          done: jest.fn(),
          cancel: cancelMock,
        } as any;
      });

    const {result, unmount} = renderHook(() =>
      useStatusAnnouncement({
        deferAfterInteractions: true,
        deferDelayMs: 150,
      }),
    );

    act(() => {
      result.current.announce('Deferred notice');
    });

    expect(announceSpy).not.toHaveBeenCalled();
    expect(scheduledTask).not.toBeNull();

    // Unmount before interaction completes cancels the pending handle
    unmount();
    expect(cancelMock).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(500);
    expect(announceSpy).not.toHaveBeenCalled();

    // Verify normal delivery when mounted
    const {result: result2} = renderHook(() =>
      useStatusAnnouncement({
        deferAfterInteractions: true,
        deferDelayMs: 150,
      }),
    );
    act(() => {
      result2.current.announce('Delivered notice');
      scheduledTask?.();
      jest.advanceTimersByTime(150);
    });
    expect(announceSpy).toHaveBeenCalledWith('Delivered notice');

    interactionSpy.mockRestore();
  });
});
