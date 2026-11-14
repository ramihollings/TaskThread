#!/usr/bin/env node
// Gradle supplies immutable per-task arguments; never mutate the daemon environment.
const {spawnSync} = require('child_process');
const [variant, skipOnboarding, script, ...args] = process.argv.slice(2);
if (
  !/^(prod|sideload|e2e)(Debug|Release|ReleaseE2e)$/.test(variant || '') ||
  !script
) {
  throw new Error('Android bundle requires a concrete variant and script');
}
const phoneAgent = variant.startsWith('sideload');
if (
  process.env.PHONE_AGENT_BUILD &&
  process.env.PHONE_AGENT_BUILD !== String(phoneAgent)
) {
  throw new Error('Android variant conflicts with PHONE_AGENT_BUILD');
}
const result = spawnSync(process.execPath, [script, ...args], {
  stdio: 'inherit',
  env: {
    ...process.env,
    TASKTHREAD_ANDROID_VARIANT: variant,
    PHONE_AGENT_BUILD: String(phoneAgent),
    E2E_BUILD: String(variant.startsWith('e2e')),
    E2E_SKIP_ONBOARDING: skipOnboarding,
  },
});
if (result.error) throw result.error;
process.exit(result.status === null ? 1 : result.status);
