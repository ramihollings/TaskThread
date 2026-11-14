<div align="center">

<img src="src/assets/taskthread-logo.png" alt="Task Thread champagne filament knot" width="128" />

# Task Thread

### A pocket AI that turns words into finished work.

Local models, optional cloud connections, voice, memory and tools in a React Native mobile workspace.

[![Android test builds](https://img.shields.io/badge/Android-Test%20APKs-FFE5B4?style=for-the-badge&logo=android&logoColor=0A0C10)](https://github.com/ramihollings/TaskThread/releases/tag/v1.17.3-test.20261114)
[![React Native](https://img.shields.io/badge/React%20Native-0.82.1-8A94A6?style=for-the-badge&logo=react&logoColor=0A0C10)](https://reactnative.dev)
[![License: MIT](https://img.shields.io/badge/License-MIT-F4F4F6?style=for-the-badge)](LICENSE)

**Android testing prerelease · Google Play preparation in progress**

</div>

## Download Android test builds

The current [testing prerelease](https://github.com/ramihollings/TaskThread/releases/tag/v1.17.3-test.20261114) contains version **1.17.3 / Android code 1**:

| Edition          | Download                                                                                                                                                                             | Application ID                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| Play edition     | [TaskThread-1.17.3-play-debug.apk](https://github.com/ramihollings/TaskThread/blob/v1.17.3-test.20261114/test-builds/v1.17.3-test.20261114/TaskThread-1.17.3-play-debug.apk)         | `com.taskthread.app`          |
| Sideload edition | [TaskThread-1.17.3-sideload-debug.apk](https://github.com/ramihollings/TaskThread/blob/v1.17.3-test.20261114/test-builds/v1.17.3-test.20261114/TaskThread-1.17.3-sideload-debug.apk) | `com.taskthread.app.sideload` |

Open an APK link and choose **Download raw file**. The full binaries are stored with Git LFS. Sign into GitHub with access to this repository if needed. [SHA-256 checksums](https://github.com/ramihollings/TaskThread/blob/v1.17.3-test.20261114/test-builds/v1.17.3-test.20261114/SHA256SUMS.txt) are available beside the APKs; both files were downloaded back from GitHub and verified against the tested builds.

These are **debug-signed test builds** for Android **7+ / API 24**, with **arm64-v8a** and **x86_64** support. Android may refuse installation over an existing differently signed or newer build. Preserve valuable app data and use a spare test device or emulator. Keep Metro stopped when testing the packaged bundles.

Start with the [hands-on testing checklist](docs/testing-handoff.md). Signed production releases, device acceptance and Google Play approval remain unfinished.

## What Task Thread does

- **Local and cloud AI.** Download compatible GGUF models for local inference through `llama.rn`, or connect cloud providers and OpenAI-compatible servers. Auto routing can choose between configured local and remote models.
- **A workspace around your conversations.** Organize chats with personas, Spaces and persistent memories; work with supported images and documents; create user-authored Routines.
- **Connected tools.** Use MCP servers, Composio integrations, web search, page extraction, browser tools and an isolated JavaScript sandbox from the agent workflow. Availability depends on configuration, permissions and edition.
- **Voice.** Use local Whisper transcription or explicitly choose cloud transcription. Downloaded neural TTS engines provide local speech output; system voices depend on the installed speech engine.
- **Native acceleration.** CPU inference and optional GPU/Hexagon backends support compatible devices and models. Actual acceleration depends on hardware, model support and the libraries packaged in the build.
- **The Thread avatar.** A customizable procedural knot follows listening, thinking and speaking states, with a shared visual style across light and dark themes.

### Android editions

The two editions use separate application IDs and can coexist. Distribution boundaries are implemented in the compiled JavaScript and native code; they do not establish store-policy approval.

| Capability                                         | Play edition                      | Sideload edition                  |
| -------------------------------------------------- | --------------------------------- | --------------------------------- |
| Local models, cloud connections and Auto routing   | Included                          | Included                          |
| Voice, memories, personas and Spaces               | Included                          | Included                          |
| Browser, JavaScript sandbox and Composio tools     | Included                          | Included                          |
| User-authored Accessibility Routines               | Included; system consent required | Included; system consent required |
| MCP client                                         | Play Billing add-on               | Unlocked by the sideload edition  |
| Autonomous Phone Agent and OSS loopback connection | Excluded                          | Included                          |

The Phone Agent includes package blocks, password-field checks and model-requested approval/choice cards. These controls do not guarantee that every sensitive or irreversible action receives an approval prompt. See [Phone Agent implementation](src/phoneAgent/) and the [release requirements](docs/play-submission-requirements.md).

## The Thread: avatar and visual identity

The interface carries the **Luminous Obsidian** aesthetic through its navigation, composer, menus, sheets and response surfaces: charcoal/obsidian backgrounds, champagne accents and warm neutral light surfaces. Error and status colors remain distinct.

<div align="center">
  <img src="assets/brand/versions/thread-filament-v1/thread-icon-master.png" alt="Thread filament v1 champagne knot icon on obsidian" width="440" />
  <p><sub>Current Thread icon artwork, version <code>thread-filament-v1</code>. The animated in-app avatar is rendered separately with SVG.</sub></p>
</div>

The implemented [`ThreadAvatar`](src/components/ThreadAvatar/) renders a procedural torus knot with SVG and Reanimated. It animates with app states and a speaking pulse, respects reduced motion, and pauses when backgrounded, unfocused or explicitly paused. Device frame rate has not been measured.

Tap or long-press the avatar in the chat header or empty state to open the customization sheet. It provides a live preview, saved settings and reset controls.

| Control   | Options                              |
| --------- | ------------------------------------ |
| Density   | 4–24 strands; default 12             |
| Pattern   | Solid, Dashed, Data Stream, Braided  |
| Dimension | Glowing Fibers, Origami Ribbon       |
| Motion    | 0–1; default 0.12                    |
| Geometry  | 3:5 Signature, 2:3 Trefoil, 4:7 Star |

The filament-knot branding is packaged for Android launcher/adaptive/themed icons, the Play icon and shared in-app artwork. Native iOS source artwork also uses the Thread identity, with platform validation still pending. [Versioned artwork and packaging instructions](assets/brand/README.md) document the current masters and how to update or restore a version.

This pass refreshes the shared theme, chat surfaces, menus, sheets and avatar controls while preserving the app's existing navigation and feature workflows. [Earlier screenshots and the visual reference](doc/screenshots/README.md) are archived separately; updated device captures are pending hands-on testing.

## Privacy and data handling

Local inference can run offline after the required models are downloaded. Cloud providers, Auto routing, connected tools, browsing, downloads and some system speech engines can involve network services. Review the selected route and enabled integrations.

- Saved-memory context in ordinary cloud chat and cloud memory consolidation have **separate, default-off permissions**.
- Cloud transcription requires a disclosed provider/server choice for each recording. A failed local setup does not authorize cloud audio upload.
- Credentials use OS credential storage in the supported integrations. Authenticated Android download tokens are encrypted with a Keystore key before persistence; legacy plaintext tokens require reauthorization. Download databases and sidecars are excluded from backup.
- Android backups remain enabled for other eligible app data. Deleting a chat and deleting its saved memories are separate actions.
- Reports require an accepted HTTPS receipt before showing success. The receiving service is not configured yet, so reporting is a remaining launch requirement.

The [privacy-policy draft](docs/legal/privacy-policy.md) and [standalone HTML](docs/legal/privacy-policy.html) describe the current behavior and owner publication decisions. The public privacy/terms URLs are not configured. Intended publisher: **Mr.Technology** at [mr.technology](https://mr.technology), with **[editor@mr.technology](mailto:editor@mr.technology)** for support and privacy requests.

## Build from source

Current development source is on [`codex/taskthread-play-prep`](https://github.com/ramihollings/TaskThread/tree/codex/taskthread-play-prep). APKs and their handoff archive are kept separately on [`codex/taskthread-test-apks`](https://github.com/ramihollings/TaskThread/tree/codex/taskthread-test-apks).

### Prerequisites

- Node.js **22.21.0+** (`.nvmrc`), Yarn **1.22.22**, and **JDK 17**.
- Android SDK platforms **36 and 35**, build-tools **36.0.0 and 35.0.0**, and platform-tools.
- NDKs **27.3.13750724** and **27.0.12077973** (speech dependency), plus CMake **3.22.1**.
- An Android device/emulator for runtime testing. The current Android builds target API 36 and require API 24 or later.

Set `ANDROID_HOME` to your SDK, or configure `sdk.dir` in an ignored `android/local.properties`. For Hexagon-enabled source builds, follow the repository's [pinned SDK provisioning action](.github/actions/setup-hexagon-sdk/action.yml). A missing SDK can omit the backend while compilation still succeeds; validate the actual native payload.

### Install and run

```sh
git clone --single-branch --branch codex/taskthread-play-prep https://github.com/ramihollings/TaskThread.git
cd TaskThread
if [ ! -f .env ]; then
  cp .env.example .env
fi
yarn install --frozen-lockfile
```

Start Metro in one terminal, then launch the standard debug edition in another:

```sh
yarn start
```

```sh
yarn android
```

To build both debug APKs with the default phone/emulator architectures:

```sh
cd android
./gradlew assembleProdDebug assembleSideloadDebug --no-daemon --max-workers=2
```

Keep `PHONE_AGENT_BUILD` unset for combined Gradle builds; each concrete variant supplies its own bundle flags. Live sideload development through Metro requires `PHONE_AGENT_BUILD=true` in that Metro process and a restart when changing editions. The first native source build can take substantial time.

The repository also contains [iOS source](ios/). Building it requires macOS/Xcode and separate signing and device validation; no iOS release is distributed here.

### Release artifacts

Provision the existing signing identity, expected certificate and explicit next Play version code through secure build settings. Never put `APP_RELEASE_*` inputs in application `.env`, paste signing passwords into chat, or replace an existing upload key blindly.

From the repository root, after provisioning the required native SDK and secure inputs:

```sh
yarn build:android:release   # Google Play AAB: bundleProdRelease
yarn build:android:apk       # Play edition APK: assembleProdRelease
yarn build:android:sideload  # Sideload APK: assembleSideloadRelease
```

Outputs are under `android/app/build/outputs/bundle/prodRelease/` and `android/app/build/outputs/apk/{prod,sideload}/release/`. Release tasks reject missing signing/version inputs and have no debug-signing fallback.

The [manual release workflow](.github/workflows/build-apks.yml) validates the prod AAB/APK and sideload APK before offering artifacts for review. It does not upload to Google Play automatically. Follow [Android release validation](docs/android-release-validation.md) for inputs, bundletool verification, edition checks and native requirements, or [Build on your machine](BUILD_ON_YOUR_MACHINE.md) for the shorter build guide.

### Quality checks

```sh
yarn typecheck
yarn eslint --rule 'prettier/prettier: off' .
yarn l10n:validate
yarn verify:fonts
yarn test --no-coverage --maxWorkers=2
```

The [testing handoff](docs/testing-handoff.md) records the verified app tests, real-plugin variant regression, native checks and exact published APK hashes. Both published test APKs passed binary/payload/edition/signature checks; their debuggable configuration correctly fails the production release validator. Device behavior and 16 KB runtime compatibility still require testing.

## Google Play readiness

Production submission remains in preparation. Outstanding work includes:

- Implementing and validating [AI-content safeguards](docs/ai-safety-release-gap.md) across the supported routes.
- Hosting reviewed legal pages and configuring a live [in-app report receiver](docs/legal/reporting-receiver.md).
- Completing production signing, version history, Play products, disclosures and Console declarations.
- Device testing for upgrades, billing, permissions, Accessibility, native inference, voice, visuals and 16 KB pages.
- Reviewing dependency security alerts before production.

See the [submission requirements](docs/play-submission-requirements.md), [owner publication checklist](docs/legal/owner-publication-checklist.md) and [cloud environment handoff](docs/cloud-environment-handoff.md).

## Project map

| Area                                       | Source                                                                                                                                         |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Screens, components and shared theme       | [`src/screens/`](src/screens/), [`src/components/`](src/components/), [`src/utils/`](src/utils/)                                               |
| Local/cloud completion engines and routing | [`src/api/completionEngines.ts`](src/api/completionEngines.ts), [`src/services/router/`](src/services/router/)                                 |
| Agent orchestration and tools              | [`src/services/agent/`](src/services/agent/), [`src/services/talents/`](src/services/talents/)                                                 |
| MCP, Composio and browser integrations     | [`src/services/mcp/`](src/services/mcp/), [`src/services/composio/`](src/services/composio/), [`src/services/browser/`](src/services/browser/) |
| State, conversations and memories          | [`src/store/`](src/store/), [`src/database/`](src/database/), [`src/services/memory/`](src/services/memory/)                                   |
| Native platform code                       | [`android/`](android/), [`ios/`](ios/)                                                                                                         |

## Contributing

Open an issue or a pull request with the problem, intended behavior and relevant validation. Use a feature branch and Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`). Run the checks appropriate to your change and keep Play/sideload behavior and privacy disclosures aligned.

## License and attribution

Task Thread's source is released under the [MIT License](LICENSE). See [ATTRIBUTION.md](ATTRIBUTION.md) for third-party credits. Downloaded models and connected services have their own licenses and terms.
