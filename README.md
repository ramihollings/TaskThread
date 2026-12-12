# Task Thread

![Task Thread with its smiling blue companion inside a woven halo](doc/screenshots/muse/task-thread.png)

Task Thread is a mobile AI workspace for conversations, voice notes and projects. Run a model on your phone or connect a provider. **Home suggests one next step** based on what’s waiting, from an approval request to a recording you haven’t transcribed.

[Android builds](#get-task-thread) · [Walkthrough](#walkthrough) · [Avatar](#meet-your-thread) · [Feature guide](docs/feature-tour.md) · [Build from source](#build-from-source)

## Get Task Thread

**One Android app** · `com.taskthread.app` · Android 7 or later · ARM64 test target

- **Muse 0.41.0** is the version in this source tree. For a test install, open [Build Android test APK](https://github.com/ramihollings/TaskThread/actions/workflows/build-test-apks.yml), select a successful run on `main` and download the APK artifact under **Artifacts**. GitHub requires sign-in. Unzip it to find `TaskThread-0.41.0.apk` and `SHA256SUMS.txt`.
- **Previous public test build** · [0.40.1 APK](https://github.com/ramihollings/TaskThread/releases/download/v0.40.1/TaskThread-0.40.1.apk) · [Checksum and release notes](https://github.com/ramihollings/TaskThread/releases/tag/v0.40.1). This build predates the walkthrough below.

Use a test device. From the unzipped artifact directory run `sha256sum -c SHA256SUMS.txt`, then open the APK on Android. If Android reports a signature conflict, preserve your data and use a separate test device. Test builds use a development signing key. Some Google Play services, including billing and app verification, may be unavailable.

## Walkthrough

![Illustrated example of the three tabs. Home suggests a planting date, Activity lists the next tasks and a meeting, and Projects groups the community garden work.](doc/screenshots/muse/walkthrough.png)

*Illustrations of the Muse layout with sample data in light and dark mode. The screens are illustrated previews.*

### 1. Start on Home

Tap **Choose how to chat** beneath the avatar. Download and load a compatible GGUF model, or set up a provider in **+ → Settings → Connected accounts** and select a model. You can save thoughts and manage tasks without loading a model.

Try typing *“Help me turn my notes into a plan for the community garden.”* Tap **Continue in chat**, review the draft, then send it. Use the history icon on Home to find, pin, rename or export conversations.

### 2. Capture an idea

Open **Home → Dots**, enter *“Ask the garden club about seed trays #garden”* and tap **Connect**. Select a tag to see related thoughts. Search appears once you have more than three Dots.

For a meeting, tap the microphone or **Activity → Capture**. Record with everyone’s permission or import audio. Review the transcript and summary, then choose which suggested actions to turn into tasks.

### 3. Give the work a home

Open **Projects → All projects and tasks → New project**. Name it *Community garden* and tap **Create project**. Select the project, choose **Add task**, enter *Choose a planting date*, set a due date and tap **Save task**.

Use **Projects → Library** for models, assistants, skills, documents and benchmarks. The Projects tab also holds Patterns, Spaces, Memories and Routines.

### 4. Pick it up later

**Activity** brings together open tasks, conversations and recordings. Select a task to edit it or mark it complete. Home prioritizes requests that need approval, followed by overdue and near-term tasks. Dismiss a suggestion with **×** to leave the original item intact.

Tap **+** or hold the **Home** tab to open **Quick actions**. A status pill appears while background work is running or a request needs a decision. Review the action and expiry time before choosing **Approve** or **Decline**.

## Meet your Thread

Tap the avatar on Home to open **Your Thread**. Try **Greet**, **Glance** and **Spin**, then choose a personality, face, colors, material and weave. Changes save on your device. Tap **Done** to close the studio or **Reset to defaults** to start again.

<details>
<summary>Watch the eight-second avatar preview</summary>

![Thread smiles when greeted, listens, looks upward while thinking and moves its mouth while speaking](doc/screenshots/muse/expressions.gif)

This preview uses the app’s SVG artwork and motion functions with simulated audio levels. In the app, the eyes blink, the head tilts and speech levels move the mouth. Small chat icons stay still. System reduced motion keeps state expressions visible without movement.

</details>

## Make Muse work on your phone

- **Settings → On-device workspace → Local performance** offers Saver, Balanced and Max. Balanced is the default. It checks battery, heat and available memory when loading a model. If Android or iOS interrupts a load, choose that model again in Models to retry with lower memory use. Your custom settings are preserved.
- **Settings → Assistant memory → Find related memories** downloads an optional 23 MB English MiniLM model. Try saving “Pay the landlord on the first of each month” and asking a local model “When is the rent due?” Open the context inspector to see which note was used. Keyword search still covers all eligible notes. Meaning-based search considers the 24 most recently updated unpinned notes in scope. You can remove the model from the same screen.
- **Projects → Library → Assistant** offers two optional schedules on a configured Android Firebase account. The 8 am briefing uses local open tasks on Home. At 3 am, Gemini can summarize the last complete UTC day of existing Firebase notes. Review that summary in Assistant. Neither schedule is enabled by default. They use the time zone saved when enabled and show results inside the app, with no push alerts.

## Privacy and cloud features

- **+ → Settings → On-device workspace → Stay on this device** pauses content connections. Download local models and speech files before going offline. Cloud chat, connected tools and remote processing use the services you configure.
- To stop a cloud schedule, turn it off and confirm the change while online before signing out or switching to device-only mode. Previously enabled schedules run on Firebase independently of the phone.
- Firebase is optional. In cloud mode, **Library → Account → Check configuration** reports SDK and endpoint availability. A configuration check does not confirm a successful sync.
- To share a project, sign in and open **Manage & Share**. Use the collaborator’s Firebase UID from their Account tab. A display handle or the link alone does not grant access. Only the owner can publish updates through the project API.

See the [privacy policy draft](docs/legal/privacy-policy.md) and [Firebase and Android test checklist](docs/testing-handoff.md).

## Build from source

Use Node.js 22.21 or later, Yarn 1.22.22, JDK 17 and the SDKs in [Build on your machine](BUILD_ON_YOUR_MACHINE.md).

```sh
git clone https://github.com/ramihollings/TaskThread.git
cd TaskThread
yarn install --frozen-lockfile
yarn start
```

In a second terminal run `yarn android` from the repository root with an emulator or device connected. For a standalone test APK use the manual GitHub Actions workflow above. Leave the release tag blank to build without publishing. Store signing and verification follow the [Android release guide](docs/android-release-validation.md).

<details>
<summary>Run checks</summary>

```sh
yarn typecheck
yarn l10n:validate
yarn verify:fonts
yarn test --no-coverage --maxWorkers=2
npm --prefix firebase/functions install --no-package-lock
npm --prefix firebase/functions test
npm --prefix firebase/functions run test:wakes
npm --prefix firebase/rules-tests install --no-package-lock
npm --prefix firebase/rules-tests run test:emulators
```

The emulator tests use the local `demo-taskthread` project. Install the Firebase CLI and a compatible JDK first. The tests do not deploy rules or functions.

</details>

## Contribute

[Report an issue](https://github.com/ramihollings/TaskThread/issues) · [Pull requests](https://github.com/ramihollings/TaskThread/pulls) · [Model routing](src/services/router/) · [Tools](src/services/talents/) · [Artwork](assets/brand/README.md) · [Release checklist](docs/play-submission-requirements.md)

**Mr.Technology** · [mr.technology](https://mr.technology) · [editor@mr.technology](mailto:editor@mr.technology)

## License

Task Thread is released under the [MIT License](LICENSE). [Third-party credits](ATTRIBUTION.md), downloaded models and connected services have their own licenses and terms.
