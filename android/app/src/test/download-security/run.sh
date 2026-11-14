#!/usr/bin/env bash
set -euo pipefail
# Uses the same Java/SDK/Gradle installation as the native build, on CI or locally.
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$HOME/.gradle}"
export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
: "${ANDROID_HOME:?Set ANDROID_HOME to an Android SDK with platform 36}"
cd "$(dirname "$0")/../../../.."
compiler_lib=$(find "$GRADLE_USER_HOME/wrapper/dists" -path '*/lib/kotlin-compiler-embeddable-*.jar' -print -quit)
if [ -z "$compiler_lib" ]; then
  echo 'Run ./android/gradlew --version from the repository first to prepare the pinned Gradle compiler.' >&2
  exit 1
fi
compiler_lib=${compiler_lib%/*}
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
java -cp "$compiler_lib/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect -classpath "$compiler_lib/kotlin-stdlib-2.2.0.jar:$ANDROID_HOME/platforms/android-36/android.jar" -d "$out" app/src/main/java/com/taskthread/app/download/DownloadAttemptTracker.kt app/src/main/java/com/taskthread/app/download/DownloadCredentialCipher.kt app/src/main/java/com/taskthread/app/download/DownloadCredentials.kt app/src/main/java/com/taskthread/app/download/DownloadEntity.kt app/src/test/download-security/AndroidBase64.kt app/src/test/download-security/RoomAnnotations.kt app/src/test/download-security/DownloadAttemptTrackerTest.kt app/src/test/download-security/CredentialProtectionTest.kt
java -cp "$out:$compiler_lib/kotlin-stdlib-2.2.0.jar" com.taskthread.app.download.CredentialProtectionTestKt
