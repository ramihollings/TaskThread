#!/usr/bin/env bash
# Uses the Android project's Gradle cache. No credentials or live server needed.
set -euo pipefail
: "${GRADLE_USER_HOME:=$HOME/.gradle}"
compiler=$(find "$GRADLE_USER_HOME/wrapper/dists" -path '*/lib/kotlin-compiler-embeddable-*.jar' -print -quit)
compiler_lib=${compiler%/*}
cache=$GRADLE_USER_HOME/caches/modules-2/files-2.1
stdlib=$(find "$compiler_lib" -maxdepth 1 -name 'kotlin-stdlib-*.jar' -print -quit)
http=$(find "$cache/com.squareup.okhttp3/okhttp" -name 'okhttp-4.12.0.jar' -print -quit)
io=$(find "$cache/com.squareup.okio/okio-jvm" -name 'okio-jvm-*.jar' | sort -V | tail -1)
if [[ -z "$http" || -z "$io" || -z "$stdlib" ]]; then
  echo 'Prepare the Android Gradle dependency cache first.' >&2
  exit 1
fi
cd "$(dirname "$0")/../../../.."
out=app/build/knowledge-cloud-tests
mkdir -p "$out"
cp="$stdlib:$http:$io"
java -cp "$compiler_lib/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect -classpath "$cp" -d "$out" \
  app/src/main/java/com/taskthread/app/{KnowledgeArchive,CloudFile}.kt app/src/test/knowledge/CloudFileTest.kt
java -cp "$out:$cp" com.taskthread.app.CloudFileTestKt
