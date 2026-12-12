import {waitForVoicePause} from '../voicePause';

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

it('waits for sustained speech and resets the pause after a new word', async () => {
  let level = 0.08;
  const end = waitForVoicePause(new AbortController().signal, () => level);
  jest.advanceTimersByTime(500);
  level = 0.002;
  jest.advanceTimersByTime(1300);
  level = 0.03;
  jest.advanceTimersByTime(200);
  level = 0.001;
  jest.advanceTimersByTime(1400);
  expect(jest.getTimerCount()).toBe(1);
  jest.advanceTimersByTime(100);
  expect(await end).toBe('pause');
  expect(jest.getTimerCount()).toBe(0);
});
it('never submits an isolated click or continuous noise', async () => {
  let level = 0.2;
  const end = waitForVoicePause(new AbortController().signal, () => level);
  jest.advanceTimersByTime(100);
  level = 0;
  jest.advanceTimersByTime(11900);
  expect(await end).toBe('timeout');
  const noisy = waitForVoicePause(new AbortController().signal, () => 0.1);
  jest.advanceTimersByTime(45000);
  expect(await noisy).toBe('timeout');
});
it('stops sampling immediately when interrupted, including a pre-cancelled session', async () => {
  const controller = new AbortController();
  const read = jest.fn(() => 0.01);
  const end = waitForVoicePause(controller.signal, read);
  controller.abort();
  expect(await end).toBe('cancelled');
  expect(await waitForVoicePause(controller.signal, read)).toBe('cancelled');
  expect(jest.getTimerCount()).toBe(0);
  expect(read).not.toHaveBeenCalled();
});
