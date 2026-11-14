# Android release validation

Release validation is manual (`workflow_dispatch`) and produces a prod Google Play AAB, prod APK, and separate sideload APK for review. It does not publish to GitHub Releases or upload to Google Play. Application IDs and native acceleration payload requirements remain unchanged.

Marketing version comes from `package.json`. Supply `APP_RELEASE_VERSION_CODE` as a positive decimal integer no greater than 2100000000; the owner must first check the existing Play version history. Debug and E2E can use development code 1 without release credentials. Production and sideload release tasks fail without complete release credentials and never use the debug key.

Signing inputs belong only in the build process environment:

- `APP_RELEASE_STORE_FILE`: existing owner keystore path (absolute path recommended).
- `APP_RELEASE_STORE_PASSWORD`, `APP_RELEASE_KEY_ALIAS`, `APP_RELEASE_KEY_PASSWORD`.
- `APP_RELEASE_VERSION_CODE`: explicit next Android code.

Never put any `APP_RELEASE_*` input in application `.env` files: Android configuration rejects these keys without displaying their values. Do not generate a replacement upload identity. Do not supply secret values in chat or command arguments.

For local builds, securely provision these environment variables, then run:

```sh
yarn build:android:release    # bundleProdRelease
yarn build:android:apk        # assembleProdRelease
yarn build:android:sideload   # assembleSideloadRelease
```

The bundle task derives JS flags from its concrete variant. Its node invocation contains variant and onboarding inputs tracked by Gradle. A prod task rejects conflicting `PHONE_AGENT_BUILD=true`; a sideload task enables the feature without a shell flag. E2E flags are derived from the E2E variant, so a stale `E2E_BUILD` cannot turn a prod bundle into an E2E bundle. Hermes and Metro child processes receive isolated environments; the Gradle daemon environment is never mutated. Metro's bundle task resets its cache and Babel's cache key includes the derived flags. No manual cache purge between editions is required.

The selected task graph also rejects conflicting `PHONE_AGENT_BUILD` even when a bundle task is cached. Leave that shell variable unset when building multiple editions together. Prod/E2E Java compilation excludes the sideload-only generated Loopback superclass from its own inputs; shared codegen files remain intact for sideload compilation in the same invocation.

A lightweight offline Gradle regression compiles synthetic prod and sideload Java sources through the actual isolation configuration and checks the cached-task conflict gate:

```sh
GRADLE_TEST_EXECUTABLE=/path/to/installed/gradle node scripts/test-android-variant-isolation.js
```

Configure a protected GitHub `android-release` environment with owner-provided secrets `APP_RELEASE_KEYSTORE_BASE64`, `APP_RELEASE_STORE_PASSWORD`, `APP_RELEASE_KEY_ALIAS`, `APP_RELEASE_KEY_PASSWORD`, and `APP_RELEASE_CERTIFICATE_SHA256` (expected signing certificate digest). Configure environment variable `BUNDLETOOL_1_18_2_SHA256` with the independently verified SHA-256 of the official Google bundletool 1.18.2 release. The workflow pins that version, downloads over verified HTTPS, and rejects a missing or mismatched digest. No digest or upload identity is invented here.

The workflow checks both APK native payloads and the AAB payload, then invokes the release artifact verifier on all three outputs before uploading a review artifact. The verifier needs Android SDK inspection tools, Java, and `BUNDLETOOL_JAR` for decoded AAB inspection. An unavailable inspector is a failure. The upload step only runs after successful verification. Signing material is removed even on failure.

Automated JS regressions verify conflicting and stale variant flags. Native build validation remains blocked in this environment by access to `repo.reactnative.dev`; no release artifact or actual signing/Gradle outcome is claimed. Before submission, validate the actual output certificate, package, code/version, flavor isolation, native payloads and 16 KB compatibility, then complete the device/Play internal-track checklist. Hosting, reporting, Play configuration and owner signing inputs remain external prerequisites.
