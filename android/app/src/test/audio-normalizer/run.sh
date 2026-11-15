#!/usr/bin/env bash
set -euo pipefail
: "${GRADLE_USER_HOME:=$HOME/.gradle}"
compiler=$(find "$GRADLE_USER_HOME/wrapper/dists" -path '*/lib/kotlin-compiler-embeddable-*.jar' -print -quit)
if [ -z "$compiler" ]; then
  echo 'Prepare the pinned Gradle distribution, then set GRADLE_USER_HOME to its cache.' >&2
  exit 1
fi
compiler_lib=${compiler%/*}
stdlib=$(find "$compiler_lib" -maxdepth 1 -name 'kotlin-stdlib-*.jar' -print -quit)
cd "$(dirname "$0")/../../../.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
java -cp "$compiler_lib/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect -classpath "$stdlib" -d "$out" app/src/main/java/com/taskthread/app/audio/StreamingPcm.kt app/src/test/audio-normalizer/StreamingPcmTest.kt
java -cp "$out:$stdlib" com.taskthread.app.audio.StreamingPcmTestKt
