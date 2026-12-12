import {isAllocationFailure, planModelLoad} from '../runtimeProfile';

const settings = {
  n_threads: 8,
  n_ctx: 8192,
  n_batch: 512,
  n_ubatch: 256,
  use_mlock: true,
};
it('preserves manual limits and context on battery saver', () => {
  const plan = planModelLoad(settings, 'saver', {});
  expect(plan.settings).toMatchObject({
    n_threads: 2,
    n_ctx: 8192,
    n_batch: 128,
    n_ubatch: 64,
  });
  expect(settings.n_threads).toBe(8);
  expect(
    planModelLoad({...settings, n_threads: 1, n_batch: 32}, 'saver', {})
      .settings,
  ).toMatchObject({n_threads: 1, n_batch: 32, n_ubatch: 32});
});
it('leaves a healthy device alone and distinguishes charging from a low battery', () => {
  expect(planModelLoad(settings, 'balanced', {}).settings).toBe(settings);
  expect(
    planModelLoad(settings, 'balanced', {
      batteryLevel: 0.12,
      batteryState: 'charging',
    }).reason,
  ).toBe('');
  expect(
    planModelLoad(settings, 'balanced', {
      batteryLevel: 0.12,
      batteryState: 'unplugged',
    }).reason,
  ).toBe('Low battery');
  expect(planModelLoad(settings, 'maximum', {lowPowerMode: true}).reason).toBe(
    '',
  );
});
it('respects heat, free memory and recovery limits even at maximum', () => {
  expect(
    planModelLoad(settings, 'maximum', {hot: true}).settings.n_threads,
  ).toBe(2);
  for (const signals of [{recovering: true}, {availableBytes: 1e9}]) {
    expect(planModelLoad(settings, 'maximum', signals).settings).toMatchObject({
      n_ctx: 2048,
      n_batch: 64,
      n_ubatch: 64,
      use_mlock: false,
    });
  }
});
it('does not retry corrupt or missing models as allocation errors', () => {
  expect(isAllocationFailure(new Error('failed to allocate buffer'))).toBe(
    true,
  );
  expect(isAllocationFailure(new Error('bad file header'))).toBe(false);
  expect(isAllocationFailure(new Error('model path missing'))).toBe(false);
});
