# Build Task Thread on your machine

Android uses one distribution package, `com.taskthread.app`. The E2E test harness has an isolated package for automation.

## Tools

- Node.js >=22.21.0 and Yarn 1.22.22.
- JDK 17.
- Android SDK platforms 36 and 35; build-tools 36.0.0 and 35.0.0; platform-tools; NDKs 27.3.13750724 and 27.0.12077973 (speech dependency); CMake 3.22.1.
- Set `ANDROID_HOME` to the SDK, or use an ignored `android/local.properties` with its `sdk.dir`. Follow the repository's native payload/Hexagon requirements for release builds.

Install dependencies without changing the lockfile:

```sh
yarn install --frozen-lockfile
```

## CocoaPods and Fastlane

Use Ruby 3.4.x and Git for the iOS and release tools. The lockfile was tested with Ruby 3.4.13 and Bundler 2.6.9. From the repository root, run the following commands.

```sh
gem install bundler -v 2.6.9
BUNDLE_FROZEN=true bundle install
bundle exec pod --version
bundle exec fastlane --version
```

Use `bundle exec` when running these tools so they use the versions in `Gemfile.lock`. The pinned [CocoaPods Core revision](https://github.com/CocoaPods/Core/commit/b026f6c820bab79a83536907145317fc7e1b473d) allows the patched Active Support 8.0 release.

## Development

No production signing credentials are needed for debug development. Start Metro, then use a connected Android device/emulator:

```sh
yarn start
# In another terminal:
yarn android
```

Use Metro with development builds. For a standalone test install use [Build Android test APK](https://github.com/ramihollings/TaskThread/actions/workflows/build-test-apks.yml) with a blank release tag. See the [testing guide](docs/testing-handoff.md).

## Production builds

Release tasks deliberately fail without complete build-only signing inputs and an explicit next Android version code. They never fall back to the public development key. Do not put `APP_RELEASE_*` variables in app `.env`, paste secrets into commands/chat, or replace an existing upload key blindly.

Follow [Android release validation](docs/android-release-validation.md) for secure input names, the manual workflow, bundletool verification and artifact inspection. After securely provisioning those inputs:

```sh
yarn build:android:release   # Google Play AAB: bundleProdRelease
yarn build:android:apk       # Standard APK: assembleProdRelease
```

Outputs are under `android/app/build/outputs/bundle/prodRelease/` and `android/app/build/outputs/apk/prod/release/`. Leave `PHONE_AGENT_BUILD` unset. Check the payload and release signatures before distribution.

Metro keeps compression and dead-code elimination but disables Terser's costly identifier-renaming pass. Hermes still compiles release bytecode. The first release graph can take time; use modest parallelism on smaller machines.

## Current handoff

`docs/testing-handoff.md` records automated evidence, manual checks and outstanding network/signing/legal/report-receiver prerequisites. `docs/legal/` contains drafts for the future mr.technology policy page. `BUILD_REPORT.md` is historical build information, not certification of this change. No website publication, store upload or production rollout is implied by a successful local build.
