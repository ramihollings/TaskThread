# Build Task Thread on your own machine

Source: HEAD `4d64c71` (2026-11-09 — the Task Thread rename build).
App: Task Thread v1.17.3, package `com.taskthread.app` (sideload flavor: `com.taskthread.app.sideload`).

## What you need installed

- **Node.js 22.21.0 or newer** (`.nvmrc` pins 22.21.0; `package.json` engines: `>=22.21.0`)
- **Yarn 1.22.22** (`packageManager` field — `corepack enable`, or install Yarn 1.x)
- **JDK 17**
- **Android SDK** with: platform `android-36`, build-tools, **NDK `27.3.13750724`** (exact version pinned in `android/build.gradle`), platform-tools
- Set `ANDROID_HOME` to your SDK path, and create `android/local.properties` with one line:
  `sdk.dir=/path/to/your/Android/Sdk`
- RAM: 8 GB+ recommended. The heavy part is the llama.rn native (C++) build; on a normal machine default parallelism is fine.

No accounts, keys, or secrets are needed to build. No `.env` file is needed for the Android build.

## Install dependencies

```sh
yarn install
```

## Build the APKs

Prod APK (the Play Store lane — no autonomous phone agent, no plan sign-in):

```sh
cd android && ./gradlew assembleProdRelease
```

Output: `android/app/build/outputs/apk/prod/release/app-prod-release.apk`

Sideload APK (same app + the autonomous phone agent; barred from Google Play, sideload only):

```sh
PHONE_AGENT_BUILD=true ./gradlew assembleSideloadRelease
```

Output: `android/app/build/outputs/apk/sideload/release/app-sideload-release.apk`

For a Play upload bundle instead of an APK: `./gradlew bundleRelease`.

First build takes a while (Metro JS bundle + llama.rn native compile — several minutes).

## Two gotchas

1. **Flipping between prod and sideload:** Gradle does not treat `PHONE_AGENT_BUILD` as a task input. After flipping it, delete `android/app/build/generated/{assets,sourcemaps,res}/react/sideloadRelease` (and `intermediates/assets/sideloadRelease`) or the bundle task stays UP-TO-DATE and silently ships the previous flavor's bundle. When in doubt, `./gradlew clean` first.
2. **Signing:** these builds come out debug-signed, which is fine for installing/sideloading and testing. A Play release still needs a real release keystore — the signing config reads `APP_RELEASE_STORE_PASSWORD` / `APP_RELEASE_KEY_PASSWORD` from the environment, but no keystore is included here.

## What's in the repo

- `BUILD_REPORT.md` — full build history (what's in each build, what was verified).
- `src/` — the React Native app. Key areas: `src/phoneAgent/` (sideload-only agent, gated out of prod), `src/services/browser/` (browser tools), `src/services/sandbox/` (JS sandbox), `src/components/ThreadAvatar/` (the knot avatar), `src/content/knowledgeBase.ts` (in-app help).
- `play-console-prep/` — privacy policy, store listing, launch checklist, demo-video storyboard, 512px store icon.
