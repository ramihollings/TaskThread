#!/usr/bin/env node
// Exercise the real Android/RN task's stale-asset cleanup against temporary
// output directories. Never invoke Metro, native compilation or warm outputs.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');

const gradle = process.env.GRADLE_TEST_EXECUTABLE;
if (!gradle)
  throw new Error('Set GRADLE_TEST_EXECUTABLE to an installed Gradle');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-assets-'));
try {
  const inspector = path.join(temporary, 'inspect.gradle');
  const outputDirectory = path.join(temporary, 'app-build');
  fs.writeFileSync(
    inspector,
    `def isolatedBuild = new File(${JSON.stringify(outputDirectory)})
gradle.beforeProject { candidate ->
  if (candidate.path == ':app') {
    candidate.layout.buildDirectory.set(isolatedBuild)
  }
}
gradle.taskGraph.whenReady {
  def app = gradle.rootProject.findProject(':app')
  // Included Gradle plugin builds do not contain this application.
  if (app == null) return
  if (app.layout.buildDirectory.get().asFile.canonicalFile != isolatedBuild.canonicalFile) {
    throw new GradleException('Bundle asset fixture did not isolate app build outputs')
  }
  def variants = ['prodDebug', 'prodRelease', 'sideloadDebug',
                  'sideloadRelease', 'e2eDebug', 'e2eReleaseE2e']
  def expectedInputs = [
    '../../src/assets/images/engines/kitten.png',
    '../../src/assets/onboarding/chip-icons/smart-chat.svg',
    '../../src/assets/fonts/Inter-Regular.ttf',
    '../../src/locales/en.json', '../../metro.config.js', '../../.svgrrc',
  ].collect { app.file(it).canonicalFile }
  variants.each { variant ->
    def name = 'createBundle' + variant.capitalize() + 'JsAndAssets'
    def task = app.tasks.findByName(name)
    if (task == null || !task.class.name.startsWith('com.facebook.react.tasks.BundleHermesCTask')) {
      throw new GradleException('Actual React Native bundle task missing: ' + name)
    }
    // These guards MUST precede action execution: baseline's first action is
    // the expensive @TaskAction, which must never run in this regression.
    if (task.inputs.properties.threadBundleAssetSchemaVersion != 1) {
      throw new GradleException('Bundle asset cleanup schema input missing for ' + variant)
    }
    def first = task.actions.first()
    if (first.displayName != 'Execute clearThreadBundleOutputs') {
      throw new GradleException('Named cleanup must be the first bundle action: ' + variant)
    }
    def inputs = task.inputs.files.files.collect { it.canonicalFile }
    expectedInputs.each { expected ->
      if (!expected.isFile() || !inputs.contains(expected)) {
        throw new GradleException('Bundle asset/config file is not tracked for ' + variant + ': ' + expected)
      }
    }
    def resources = new File(isolatedBuild, 'generated/res/react/' + variant)
    def assets = new File(isolatedBuild, 'generated/assets/react/' + variant)
    if (task.resourcesDir.get().asFile.canonicalFile != resources.canonicalFile ||
        task.jsBundleDir.get().asFile.canonicalFile != assets.canonicalFile) {
      throw new GradleException('Real bundle outputs escaped isolated variant fixture: ' + variant)
    }
    def writeSentinel = { File file ->
      file.parentFile.mkdirs()
      file.text = 'preserve-exactly'
      file
    }
    def stale = [
      writeSentinel(new File(resources, 'drawable-mdpi/retired-card.png')),
      writeSentinel(new File(resources, 'nested/retired-topic.bin')),
      writeSentinel(new File(assets, 'index.android.bundle')),
      writeSentinel(new File(assets, 'nested/retired-logo.png')),
    ]
    def preserved = [
      writeSentinel(new File(isolatedBuild, 'generated/res/react/unselectedSibling/keep.txt')),
      writeSentinel(new File(isolatedBuild, 'generated/assets/react/unselectedSibling/keep.txt')),
      writeSentinel(new File(isolatedBuild, 'intermediates/cxx/keep-native-cache.txt')),
      writeSentinel(new File(isolatedBuild, '.cxx/keep-native-cache.txt')),
      writeSentinel(new File(isolatedBuild, 'generated/source/codegen/keep-shared-codegen.txt')),
    ]
    first.execute(task)
    if (stale.any { it.exists() }) {
      throw new GradleException('Stale bundle output survived cleanup for ' + variant)
    }
    preserved.each { file ->
      if (!file.isFile() || file.text != 'preserve-exactly') {
        throw new GradleException('Cleanup deleted a sibling/native/shared output for ' + variant + ': ' + file)
      }
    }
    // Either malformed target must be rejected BEFORE either valid output
    // or the unexpected directory is deleted.
    ['resourcesDir', 'jsBundleDir'].each { property ->
      def outside = new File(isolatedBuild.parentFile, 'outside-' + variant + '-' + property)
      def outsideSentinel = writeSentinel(new File(outside, 'keep.txt'))
      def resourceSentinel = writeSentinel(new File(resources, 'keep-on-rejection.txt'))
      def assetSentinel = writeSentinel(new File(assets, 'keep-on-rejection.txt'))
      task[property].set(outside)
      def rejected = false
      try {
        first.execute(task)
      } catch (GradleException expected) {
        rejected = true
      } finally {
        task.resourcesDir.set(resources)
        task.jsBundleDir.set(assets)
      }
      if (!rejected) {
        throw new GradleException('Cleanup accepted an unexpected ' + property + ' for ' + variant)
      }
      [outsideSentinel, resourceSentinel, assetSentinel].each { file ->
        if (!file.isFile() || file.text != 'preserve-exactly') {
          throw new GradleException('Cleanup mutated outputs before rejecting ' + property + ' for ' + variant)
        }
      }
    }
    println('TASKTHREAD_BUNDLE_ASSET_OK ' + variant)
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
    (result.stdout.match(/TASKTHREAD_BUNDLE_ASSET_OK /g) || []).length,
    6,
    'Every real React Native bundle variant must pass asset cleanup checks',
  );
  console.log(
    'PASS actual Android plugin asset inputs, stale-output cleanup, sibling/native preservation and invalid-path rejection for all six variants',
  );
} finally {
  fs.rmSync(temporary, {recursive: true, force: true});
}
