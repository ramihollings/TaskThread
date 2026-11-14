#!/usr/bin/env node
// Inspect the real Android/React Native plugin after configuration. Requires
// installed Android tooling and a warm Gradle dependency cache; no APK is built.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');

const gradle = process.env.GRADLE_TEST_EXECUTABLE;
if (!gradle)
  throw new Error('Set GRADLE_TEST_EXECUTABLE to an installed Gradle');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-variants-'));
try {
  const inspector = path.join(temporary, 'inspect.gradle');
  fs.writeFileSync(
    inspector,
    `gradle.taskGraph.whenReady {
      def app = gradle.rootProject.findProject(':app')
      // The init script also runs for Gradle plugin included builds.
      if (app == null) return
      def variants = ['prodDebug', 'prodRelease', 'sideloadDebug',
                      'sideloadRelease', 'e2eDebug', 'e2eReleaseE2e']
      def wrapper = app.file('../../scripts/android-variant-node.js').canonicalFile
      def babel = app.file('../../babel.config.js').canonicalFile
      variants.each { variant ->
        def name = 'createBundle' + variant.capitalize() + 'JsAndAssets'
        def task = app.tasks.findByName(name)
        if (task == null || !task.class.name.startsWith('com.facebook.react.tasks.BundleHermesCTask')) {
          throw new GradleException('Actual React Native bundle task missing: ' + name)
        }
        def expected = ['node', wrapper.absolutePath, variant, 'false']
        def actual = task.nodeExecutableAndArgs.get()
        if (actual != expected) {
          throw new GradleException('Bundle flags were overwritten for ' + variant + ': ' + actual)
        }
        if (task.inputs.properties.nodeExecutableAndArgs != expected) {
          throw new GradleException('Variant node arguments are not tracked as task inputs: ' + variant)
        }
        def inputs = task.inputs.files.files.collect { it.canonicalFile }
        if (!inputs.contains(wrapper) || !inputs.contains(babel)) {
          throw new GradleException('Bundle flag/configuration files are not tracked: ' + variant)
        }
        println('TASKTHREAD_BUNDLE_VARIANT_OK ' + variant)
      }
    }
`,
  );
  const result = spawnSync(
    gradle,
    [
      '--offline',
      '--no-daemon',
      '--max-workers=1',
      '--console=plain',
      '--init-script',
      inspector,
      'help',
    ],
    {
      cwd: path.resolve(__dirname, '../android'),
      encoding: 'utf8',
      timeout: 180000,
      // No release task is selected or executed. Inspect all six variants
      // after the plugin configures them, including release/E2E without keys.
      env: {
        ...process.env,
        PHONE_AGENT_BUILD: '',
        E2E_BUILD: 'true',
        E2E_SKIP_ONBOARDING: 'false',
      },
    },
  );
  if (result.error) throw result.error;
  assert.strictEqual(result.status, 0, result.stdout + result.stderr);
  assert.strictEqual(
    (result.stdout.match(/TASKTHREAD_BUNDLE_VARIANT_OK /g) || []).length,
    6,
    'Every real React Native bundle variant must be inspected',
  );
  console.log(
    'PASS actual Android plugin bundle arguments and tracked flag inputs for all six variants',
  );
} finally {
  fs.rmSync(temporary, {recursive: true, force: true});
}
