# Build Task Thread on your machine

Use the current `package.json` marketing version. Android application IDs remain `com.taskthread.app` (prod) and `com.taskthread.app.sideload` (sideload). Keep the existing checkout; cloud tasks are already isolated.

## Tools

- Node.js >=22.21.0 and Yarn 1.22.22.
- JDK 17.
- Android SDK platforms 36 and 35; build-tools 36.0.0 and 35.0.0; platform-tools; NDKs 27.3.13750724 and 27.0.12077973 (speech dependency); CMake 3.22.1.
- Set `ANDROID_HOME` to the SDK, or use an ignored `android/local.properties` with its `sdk.dir`. Follow the repository's native payload/Hexagon requirements for release builds.

Install dependencies without changing the lockfile:

```sh
yarn install --frozen-lockfile
```

## Development

No production signing credentials are needed for debug development. Start Metro, then use a connected Android device/emulator:

```sh
yarn start
# In another terminal:
yarn android
```

A debug APK uses Metro and is not a Google Play release. See `docs/testing-handoff.md` for the owner's hands-on checklist and the limits of the automated checks.

## Production and sideload builds

Release tasks deliberately fail without complete build-only signing inputs and an explicit next Android version code. They never fall back to the public development key. Do not put `APP_RELEASE_*` variables in app `.env`, paste secrets into commands/chat, or replace an existing upload key blindly.

Follow [Android release validation](docs/android-release-validation.md) for secure input names, the manual workflow, bundletool verification and artifact inspection. After securely provisioning those inputs:

```sh
yarn build:android:release   # Google Play AAB: bundleProdRelease
yarn build:android:apk       # Standard APK: assembleProdRelease
yarn build:android:sideload  # Separate sideload APK: assembleSideloadRelease
```

Outputs are under `android/app/build/outputs/bundle/prodRelease/` and `android/app/build/outputs/apk/{prod,sideload}/release/`. Bundle flags derive from each variant and are tracked; leave `PHONE_AGENT_BUILD` unset for combined builds. No manual cross-flavor cache purge is required. Both payload and release-artifact verification must pass before treating outputs as release candidates.

Metro keeps compression and dead-code elimination but disables Terser's costly identifier-renaming pass. Hermes still compiles release bytecode. The first release graph can take time; use modest parallelism on smaller machines.

## Current handoff

`docs/testing-handoff.md` records automated evidence, manual checks and outstanding network/signing/legal/report-receiver prerequisites. `docs/legal/` contains drafts for the future mr.technology policy page. `BUILD_REPORT.md` is historical build information, not certification of this change. No website publication, store upload or production rollout is implied by a successful local build.
