# Android release validation

Manual release validation builds a Google Play AAB and one Android APK for review. This workflow does not publish to GitHub Releases or Google Play. The separate [test workflow](../.github/workflows/build-test-apks.yml) builds one test-signed APK.

Marketing version comes from `package.json`. Supply `APP_RELEASE_VERSION_CODE` as a positive decimal integer no greater than 2100000000; the owner must first check the existing Play version history. Debug and E2E can use development code 1 without release credentials. Release tasks require explicit signing inputs. The test workflow deliberately supplies the public development key. Use a private owner-controlled key for production.

Signing inputs belong only in the build process environment:

- `APP_RELEASE_STORE_FILE`: existing owner keystore path (absolute path recommended).
- `APP_RELEASE_STORE_PASSWORD`, `APP_RELEASE_KEY_ALIAS`, `APP_RELEASE_KEY_PASSWORD`.
- `APP_RELEASE_VERSION_CODE`: explicit next Android code.

Never put any `APP_RELEASE_*` input in application `.env` files: Android configuration rejects these keys without displaying their values. Do not generate a replacement upload identity. Do not supply secret values in chat or command arguments.

For local builds, securely provision these environment variables, then run:

```sh
yarn build:android:release    # bundleProdRelease
yarn build:android:apk        # assembleProdRelease
```

Gradle derives JavaScript flags from the selected variant. Leave `PHONE_AGENT_BUILD` unset. E2E flags apply only to the test harness. A production bundle must exclude autonomous phone control.

The task graph checks for conflicting flags even on cache hits. Production and E2E Java compilation exclude the generated Loopback superclass.

The per-variant Node arguments are configured after React Native finishes registering its bundle tasks, then finalized before Gradle snapshots inputs. An earlier `configureEach` assignment was overwritten by the plugin's later defaults; a successful native compile alone did not reveal that both APKs contained the prod bundle. The regression below inspects the real plugin's effective arguments and tracked inputs for all four variants, including release/E2E without executing their build actions or requiring signing keys. Warm Gradle's dependency cache with `help` first; the assertion itself runs offline:

```sh
./android/gradlew -p android help --no-daemon
GRADLE_TEST_EXECUTABLE="$PWD/android/gradlew" node scripts/test-android-bundle-variants.js
GRADLE_TEST_EXECUTABLE="$PWD/android/gradlew" node scripts/test-android-bundle-assets.js
```

The bundle also tracks static artwork, fonts, JSON content and Metro/SVG configuration. When a variant's bundle runs, its own generated resources and bundle directory are cleared before Metro copies the current assets. This prevents removed artwork from surviving an incremental build. Canonical-path guards protect unrelated outputs, sibling variants and native caches. Up-to-date bundles retain their outputs. The asset regression checks this behavior against all four real plugin tasks in an isolated temporary build directory.

This offline regression uses synthetic Java sources to verify variant isolation and the cached-task conflict gate.

```sh
GRADLE_TEST_EXECUTABLE=/path/to/installed/gradle node scripts/test-android-variant-isolation.js
```

Configure a protected GitHub `android-release` environment with owner-provided secrets `APP_RELEASE_KEYSTORE_BASE64`, `APP_RELEASE_STORE_PASSWORD`, `APP_RELEASE_KEY_ALIAS`, `APP_RELEASE_KEY_PASSWORD`, and `APP_RELEASE_CERTIFICATE_SHA256` (expected signing certificate digest). Configure environment variable `BUNDLETOOL_1_18_2_SHA256` with the independently verified SHA-256 of the official Google bundletool 1.18.2 release. The workflow pins that version, downloads over verified HTTPS, and rejects a missing or mismatched digest. No digest or upload identity is invented here.

The workflow checks the APK native payload and the AAB payload, then invokes the release artifact verifier on both outputs before uploading a review artifact. The verifier needs Android SDK inspection tools, Java, and `BUNDLETOOL_JAR` for decoded AAB inspection. An unavailable inspector is a failure. The upload step only runs after successful verification. Signing material is removed even on failure.

Use [the testing guide](testing-handoff.md) for the current device checklist. Store submissions require the owner’s signing key and Play version history.

The payload manifest's exact defined Hexagon exports follow the pinned llama.rn 0.13.0-rc.9 ABI: `ggml_backend_hexagon_reg` and `ggml_backend_is_hexagon`. Its earlier `lm_` names were stale; both shipped prebuilt and source-built libraries define the current names. Checks still reject undefined imports, legacy-only exports, missing DSP assets and malformed files.

The ELF checker also validates GNU_RELRO: its rounded 16 KB protection range must not cover writable LOAD bytes before its start or after its end, including bytes in a separate LOAD segment. A bounded exception permits actual AndroidX trailing mapped-page padding anchored at a nonempty LOAD start, without swallowing other writable data. ELF32/64 and both byte orders have regression coverage. Hermes bytecode is explicitly decoded with `-b`, including `.bundle` filenames; APK debug checks recognize actual SDK 36 namespaced/typed output and badging. These checks supplement LOAD/ZIP alignment and do not replace a 16 KB runtime test. Current policy requirements and unresolved AI-reporting/safeguard work are recorded in `docs/play-submission-requirements.md`.
