#!/usr/bin/env bash
# Offline after the Android app's Gradle compile. No mailbox or Android device required.
set -euo pipefail
: "${GRADLE_USER_HOME:=$HOME/.gradle}"
cd "$(dirname "$0")/../../../.."
compiler=$(find "$GRADLE_USER_HOME/wrapper/dists" -path '*/lib/kotlin-compiler-embeddable-*.jar' -print -quit)
compiler_lib=${compiler%/*}
cp=$(find "$compiler_lib" -maxdepth 1 -name 'kotlin-stdlib-*.jar' -print -quit)
cache="$GRADLE_USER_HOME/caches/modules-2/files-2.1"
for module in org.eclipse.angus/imap/2.0.5 org.eclipse.angus/angus-core/2.0.5 \
  org.eclipse.angus/angus-activation/2.0.3 jakarta.mail/jakarta.mail-api/2.1.5 \
  jakarta.activation/jakarta.activation-api/2.1.4 org.jsoup/jsoup/1.24.1 \
  com.squareup.okhttp3/okhttp/4.12.0 com.squareup.okio/okio-jvm/3.9.1; do
  name=${module%/*}
  jar=$(find "$cache/$module" -name "${name##*/}-${module##*/}.jar" -print -quit)
  [[ -f "$jar" ]] || { echo "Compile the Android app first to resolve $module." >&2; exit 1; }
  cp="$cp:$jar"
done
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
java -cp "$compiler_lib/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler \
  -no-stdlib -no-reflect -classpath "$cp" -d "$out" \
  app/src/main/java/com/taskthread/app/PublicAddress.kt \
  app/src/main/java/com/taskthread/app/mail/MailReader.kt app/src/test/mail/MailReaderTest.kt
java -cp "$out:$cp" com.taskthread.app.mail.MailReaderTestKt
