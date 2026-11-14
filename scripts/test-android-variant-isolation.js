#!/usr/bin/env node
// Lightweight offline Gradle regression: exercises actual source filters/task graph.
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');
const assert = require('assert');
const gradle = process.env.GRADLE_TEST_EXECUTABLE;
if (!gradle)
  throw new Error('Set GRADLE_TEST_EXECUTABLE to an installed Gradle');
const project = fs.mkdtempSync(path.join(os.tmpdir(), 'variant-isolation-'));
try {
  const source = fs.readFileSync(
    path.join(__dirname, '../android/app/build.gradle'),
    'utf8',
  );
  const isolation = source
    .split('// SIWC loopback cleanup')[1]
    .split('// Release validation belongs')[0];
  const shared =
    'generated/source/codegen/java/com/taskthread/app/specs/NativeLoopbackSpec.java';
  fs.mkdirSync(path.join(project, 'build', path.dirname(shared)), {
    recursive: true,
  });
  fs.writeFileSync(
    path.join(project, 'build', shared),
    'package com.taskthread.app.specs; public abstract class NativeLoopbackSpec {}',
  );
  fs.mkdirSync(path.join(project, 'sideload'), {recursive: true});
  fs.writeFileSync(
    path.join(project, 'sideload/Loopback.java'),
    'public class Loopback extends com.taskthread.app.specs.NativeLoopbackSpec {}',
  );
  fs.mkdirSync(path.join(project, 'prod'), {recursive: true});
  fs.writeFileSync(
    path.join(project, 'prod/Main.java'),
    'public class Main {}',
  );
  fs.writeFileSync(
    path.join(project, 'settings.gradle'),
    "rootProject.name = 'variant-regression'\n",
  );
  fs.writeFileSync(
    path.join(project, 'build.gradle'),
    `plugins { id 'java' }\n// SIWC loopback cleanup${isolation}\n
    tasks.register('compileProdReleaseJavaWithJavac', JavaCompile) {
      source fileTree('build/generated/source/codegen/java'), fileTree('prod')
      classpath = files()
      destinationDirectory = layout.buildDirectory.dir('prod-classes')
    }
    tasks.register('compileSideloadReleaseJavaWithJavac', JavaCompile) {
      dependsOn 'compileProdReleaseJavaWithJavac'
      source fileTree('build/generated/source/codegen/java'), fileTree('sideload')
      classpath = files()
      destinationDirectory = layout.buildDirectory.dir('sideload-classes')
    }
  `,
  );
  const run = env =>
    spawnSync(
      gradle,
      [
        '--offline',
        '--no-daemon',
        '--max-workers=1',
        '--console=plain',
        'compileSideloadReleaseJavaWithJavac',
      ],
      {
        cwd: project,
        encoding: 'utf8',
        env: {...process.env, PHONE_AGENT_BUILD: '', ...env},
      },
    );
  let result = run({});
  assert.strictEqual(result.status, 0, result.stdout + result.stderr);
  assert(
    fs.existsSync(path.join(project, 'build', shared)),
    'Shared generated source was removed',
  );
  assert(
    !fs.existsSync(
      path.join(
        project,
        'build/prod-classes/com/taskthread/app/specs/NativeLoopbackSpec.class',
      ),
    ),
    'Prod compiled sideload-only spec',
  );
  assert(
    fs.existsSync(path.join(project, 'build/sideload-classes/Loopback.class')),
    'Sideload did not compile',
  );
  result = run({PHONE_AGENT_BUILD: 'true'});
  assert.notStrictEqual(
    result.status,
    0,
    'Cached prod tasks allowed conflicting shell flag',
  );
  assert.match(
    result.stdout + result.stderr,
    /conflicts with PHONE_AGENT_BUILD/,
  );
  console.log(
    'PASS offline Gradle variant source isolation and cached-task conflict gate',
  );
} finally {
  fs.rmSync(project, {recursive: true, force: true});
}
