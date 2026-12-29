# Build Task Thread for Android

[Install a test APK](README.md#get-task-thread) · [Documentation](docs/README.md) · [Phone checklist](docs/testing-handoff.md) · [Android release validation](docs/android-release-validation.md)

Use a **standalone debug build** to work on the app. It runs against Metro on your computer. A fresh install can save and find knowledge without signing in, downloading a model, connecting Firebase or adding a provider key. Fetching build dependencies requires internet access.

The **standalone test APK** includes its JavaScript and can run without Metro. For a phone test, [build it in a fork](#build-an-apk-in-a-fork) or use the [published download](README.md#get-task-thread).

## Tools

- Git, Bash, Node.js 22.21.0 or later and Yarn Classic 1.22.22. The project pins Node in [`.nvmrc`](.nvmrc) and Yarn in [`package.json`](package.json).
- JDK 17 with `JAVA_HOME` pointing to that installation. Use the included Gradle wrapper.
- Android SDK command-line tools, Android SDK platforms 36 and 35, build tools 36.0.0 and 35.0.0, platform tools, NDKs 27.3.13750724 and 27.0.12077973 for native dependencies, and CMake 3.22.1. Install the components in Android Studio's SDK Manager or use `sdkmanager` below.
- Set `ANDROID_HOME` to your Android SDK directory. Include the SDK's `platform-tools` and `cmdline-tools/latest/bin` in `PATH` to run `adb` and `sdkmanager`. Gradle also accepts `sdk.dir` in an ignored `android/local.properties` file.

```sh
sdkmanager "platform-tools" "platforms;android-36" "platforms;android-35" \
  "build-tools;36.0.0" "build-tools;35.0.0" \
  "ndk;27.3.13750724" "ndk;27.0.12077973" "cmake;3.22.1"
sdkmanager --licenses
```

## Run locally

Start with a fresh checkout. The commands below preserve an existing `.env` file. If you use a fork, substitute its clone URL.

```sh
git clone https://github.com/ramihollings/TaskThread.git
cd TaskThread
yarn install --frozen-lockfile
test -e .env || sed 's/^STANDALONE_APK=.*/STANDALONE_APK=true/' .env.example > .env
```

The install script applies the repository's patches and fetches OpenCL headers. Keep lifecycle scripts enabled. For a standalone build, check that `STANDALONE_APK=true` is present, `FIREBASE_PROJECT_ID` and `FIREBASE_HOSTING_ORIGIN` are empty, and `android/app/google-services.json` is absent. Start in a separate checkout if you already have a Firebase configuration. Keep credentials out of app environment files, JavaScript bundles and Git.

1. Start an ARM64 or x86-64 emulator, or connect a development phone with USB debugging enabled. Confirm it appears as `device` in `adb devices`.
2. In the repository root, run `yarn start`. After changing app environment settings, restart Metro with `yarn start:reset`.
3. In a second terminal, run `yarn android` from the same directory. This runs `prodDebug`. To compile without installing, use `yarn build:android`.
4. [Save a first knot](docs/getting_started.md#save-your-first-knot) with sample text. Reopen it in **Library → Notebook**. Leave Metro connected while testing a debug build.

**Keep existing data safe.** Development and GitHub test builds use `com.taskthread.app`. A local debug build usually has a lower Android version code. If Android reports a downgrade or signing conflict, leave the installed app intact and use another emulator or test phone. Uninstalling can delete local work. The separate E2E harness uses `com.taskthread.app.e2e`.

## Check a change

```sh
yarn typecheck
yarn test --runInBand --coverage=false src/screens/OnboardingScreens/__tests__/intake.test.tsx
yarn test --runInBand --coverage=false src/screens/ThreadHome
```

The first suite exercises capture, confirmation and reading the result from the map. Run `yarn test --coverage=false --maxWorkers=2` for the full JavaScript suite. For native behavior, use the [phone checklist](docs/testing-handoff.md).

## Build an APK in a fork

1. In your GitHub fork, open **Actions → Build Android test APK → Run workflow**. Choose the branch containing your changes. Check your own Actions allowance first.
2. Leave **release_tag** blank for a build artifact only. A nonempty matching tag asks the workflow to create a public prerelease in a public repository.
3. When the job passes, download the artifact and extract the APK and `SHA256SUMS.txt`. Verify the file in that directory with `sha256sum -c SHA256SUMS.txt` on Linux or `shasum -a 256 -c SHA256SUMS.txt` on macOS.

The [workflow](.github/workflows/build-test-apks.yml) creates a single ARM64 APK with the public development key. Install only artifacts from a trusted build and use sample data. The same workflow checks the native payload, version, signature and absence of publisher Firebase configuration. Its [Hexagon setup](.github/actions/setup-hexagon-sdk/action.yml) verifies SDK digests for the native build. A normal debug run uses the library's default prebuilt backend. Accelerated inference depends on the device and model.

## Release engineering

Production builds require a private signing identity and an approved version code. Follow [Android release validation](docs/android-release-validation.md) before running `yarn build:android:release` for an AAB or `yarn build:android:apk` for an APK. Keep `APP_RELEASE_*` in the build process environment only. Leave `PHONE_AGENT_BUILD` unset. See [store submission requirements](docs/play-submission-requirements.md) for outstanding work.

### CocoaPods and Fastlane

These tools are optional for Android development. For iOS tooling on macOS, use Ruby 3.4.x and Git. The lockfile was tested with Ruby 3.4.13 and Bundler 2.6.9. From the repository root run the following commands.

```sh
gem install bundler -v 2.6.9
BUNDLE_FROZEN=true bundle install
bundle exec pod --version
bundle exec fastlane --version
```

Use `bundle exec` so the tools use versions in `Gemfile.lock`. The pinned [CocoaPods Core revision](https://github.com/CocoaPods/Core/commit/b026f6c820bab79a83536907145317fc7e1b473d) allows the patched Active Support 8.0 release. Android is the current test distribution.
