/**
 * Regression test for the ThreadAvatar worklet crash (diagnosis rank 1).
 *
 * The frame callback integrates motion and animated path props advance
 * dash flow. Both helpers must carry a 'worklet' directive so the production
 * Babel transform (the Metro/release transform, envName: production)
 * marks them with `__workletHash`. In the earlier renderer, helpers had
 * no hash: the worklets plugin passed them into the worklet `__closure`
 * as plain functions, and react-native-worklets replaced such calls with
 * a stub throwing "[Worklets] Tried to synchronously call a non-worklet
 * function on the UI thread" on first Chat mount.
 *
 * This test runs the repo's own Babel config over the real source file
 * and asserts the hash is present for every helper — the same check the
 * diagnosis used, as a Jest test so it cannot regress silently. The
 * Jest Reanimated mock swallows `useAnimatedProps`, so unit tests of the
 * helpers' return values (threadKnot.test.ts) could never catch this.
 */
import {transformFileSync} from '@babel/core';
import path from 'path';

const REPO_ROOT = path.resolve(__dirname, '../../../..');
const THREAD_KNOT = path.join(
  REPO_ROOT,
  'src/components/ThreadAvatar/threadKnot.ts',
);

/** Every function a worklet calls, directly or transitively. */
const WORKLET_FUNCTIONS = [
  'getPatternDashOffset',
  'getTextureDashOffset',
  'advanceThreadMotion',
  'advanceThreadSoul',
];

describe('threadKnot worklet marking', () => {
  it('can normalize device tilt on the UI thread', () => {
    const result = transformFileSync(
      path.resolve(__dirname, '../FiberMotion.tsx'),
      {
        envName: 'production',
        configFile: path.join(REPO_ROOT, 'babel.config.js'),
      },
    );
    expect(result?.code).toContain('normalizedAxis.__workletHash');
  });
  it('marks every helper a worklet calls with __workletHash in the production transform', () => {
    const result = transformFileSync(THREAD_KNOT, {
      envName: 'production',
      configFile: path.join(REPO_ROOT, 'babel.config.js'),
    });
    const code = result?.code ?? '';
    expect(code.length).toBeGreaterThan(0);
    for (const name of WORKLET_FUNCTIONS) {
      expect(code).toContain(`${name}.__workletHash`);
    }
  });
});
