const babelConfig = require('../../babel.config');

function config(env) {
  const previous = {...process.env};
  Object.assign(process.env, env);
  try {
    return babelConfig({cache: {using: fn => fn()}});
  } finally {
    process.env = previous;
  }
}

test('prod rejects a conflicting phone agent shell flag', () => {
  expect(() =>
    config({
      TASKTHREAD_ANDROID_VARIANT: 'prodRelease',
      PHONE_AGENT_BUILD: 'true',
    }),
  ).toThrow(/conflict/i);
});

test('switching variants in the same process derives fresh flags and rejects retired sideload flavor', () => {
  const flags = variant =>
    config({
      BABEL_ENV: 'production',
      TASKTHREAD_ANDROID_VARIANT: variant,
      PHONE_AGENT_BUILD: '',
      E2E_BUILD: 'true',
    }).plugins.find(p => Array.isArray(p) && p[0] === 'transform-define')[1];
  expect(() => flags('sideloadRelease')).toThrow(
    /Unknown Android bundle variant/,
  );
  expect(flags('prodRelease').__PHONE_AGENT__).toBe(false);
  expect(flags('prodRelease').__E2E__).toBe(false);
  expect(flags('e2eReleaseE2e').__E2E__).toBe(true);
});

const {spawnSync} = require('child_process');
const path = require('path');
const wrapper = path.resolve(__dirname, '../android-variant-node.js');
const runVariant = (variant, extra = {}) =>
  spawnSync(
    process.execPath,
    [
      wrapper,
      variant,
      'false',
      '-e',
      'console.log(JSON.stringify([process.env.TASKTHREAD_ANDROID_VARIANT, process.env.PHONE_AGENT_BUILD, process.env.E2E_BUILD, process.env.E2E_SKIP_ONBOARDING]))',
    ],
    {encoding: 'utf8', env: {...process.env, PHONE_AGENT_BUILD: '', ...extra}},
  );

test('bundle process receives fresh isolated flags when switching variants', () => {
  expect(runVariant('sideloadRelease').status).not.toBe(0);
  expect(
    JSON.parse(runVariant('prodRelease', {E2E_BUILD: 'true'}).stdout),
  ).toEqual(['prodRelease', 'false', 'false', 'false']);
  expect(JSON.parse(runVariant('e2eReleaseE2e').stdout)).toEqual([
    'e2eReleaseE2e',
    'false',
    'true',
    'false',
  ]);
});

test('bundle process refuses conflicting prod environment before running CLI', () => {
  const result = runVariant('prodRelease', {PHONE_AGENT_BUILD: 'true'});
  expect(result.status).not.toBe(0);
  expect(result.stdout).toBe('');
  expect(result.stderr).toMatch(/conflicts/);
});
