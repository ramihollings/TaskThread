#!/usr/bin/env bash
# Uses the Android project's Gradle cache. No credentials or live server needed.
# Add --worker to exercise the actual Worker with local Miniflare and OpenSSL.
set -euo pipefail
if [[ $# -gt 1 || ( $# -eq 1 && "$1" != "--worker" ) ]]; then
  echo "Usage: $0 [--worker]" >&2
  exit 1
fi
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
test_dir=app/src/test/knowledge
tests=("$test_dir/CloudFileTest.kt")
if [[ ${1:-} == --worker ]]; then
  tests+=("$test_dir/CloudWorkerTest.kt")
fi
cp="$stdlib:$http:$io"
java -cp "$compiler_lib/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect -classpath "$cp" -d "$out" \
  app/src/main/java/com/taskthread/app/{KnowledgeArchive,CloudFile}.kt "${tests[@]}"
java -cp "$out:$cp" com.taskthread.app.CloudFileTestKt
if [[ ${1:-} == --worker ]]; then
  NODE_PATH="$PWD/../tools/thread-sync/node_modules${NODE_PATH:+:$NODE_PATH}" \
    node "$test_dir/cloud-worker.cjs" "$out:$cp"
fi
