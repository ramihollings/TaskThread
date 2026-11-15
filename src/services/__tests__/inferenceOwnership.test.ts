import {
  InferenceOwnership,
  MODEL_TASK_BUSY_MESSAGE,
} from '../inferenceOwnership';

it('reserves preparation before busy flags are set and rejects a second owner', () => {
  const ownership = new InferenceOwnership();
  const lease = ownership.acquire('chat', () => false);
  expect(ownership.currentOwner).toBe('chat');
  expect(() => ownership.acquire('meeting-summary', () => false)).toThrow(
    MODEL_TASK_BUSY_MESSAGE,
  );
  lease.release();
  expect(ownership.currentOwner).toBeNull();
});

it('rejects legacy generation and consolidation without creating a lease', () => {
  const ownership = new InferenceOwnership();
  expect(() => ownership.acquire('pattern', () => true)).toThrow(
    MODEL_TASK_BUSY_MESSAGE,
  );
  expect(ownership.currentOwner).toBeNull();
});

it('never runs stale cleanup after a newer task has acquired ownership', () => {
  const ownership = new InferenceOwnership();
  const old = ownership.acquire('meeting-summary', () => false);
  old.release();
  const current = ownership.acquire('chat', () => false);
  const staleCleanup = jest.fn();
  old.release(staleCleanup);
  expect(staleCleanup).not.toHaveBeenCalled();
  expect(ownership.currentOwner).toBe('chat');
  current.release();
});

it('releases ownership even if cleanup throws, without repeating old cleanup', () => {
  const ownership = new InferenceOwnership();
  const lease = ownership.acquire('pattern', () => false);
  const cleanup = jest.fn(() => {
    throw new Error('cleanup failed');
  });
  expect(() => lease.release(cleanup)).toThrow('cleanup failed');
  expect(ownership.currentOwner).toBeNull();
  lease.release(cleanup);
  expect(cleanup).toHaveBeenCalledTimes(1);
});
