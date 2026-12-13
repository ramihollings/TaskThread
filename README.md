# Task Thread

![Task Thread with its smiling blue companion inside a woven halo](doc/screenshots/task-thread/task-thread.png)

Task Thread is a mobile AI workspace for conversations, voice notes and projects. Run a model on your phone or connect a provider. **Home suggests one next step** based on what’s waiting, from an approval request to a recording you haven’t transcribed.

[Android builds](#get-task-thread) · [Walkthrough](#walkthrough) · [Avatar](#meet-your-thread) · [Feature guide](docs/feature-tour.md) · [Build from source](#build-from-source)

## Get Task Thread

**One Android app** · `com.taskthread.app` · Android 7 or later · ARM64 test target

- **Task Thread 0.41.0** is the version in this source tree. For a test install, open [Build Android test APK](https://github.com/ramihollings/TaskThread/actions/workflows/build-test-apks.yml), select a successful run for the branch you want to try and download the APK artifact under **Artifacts**. GitHub requires sign-in. Unzip it to find `TaskThread-0.41.0.apk` and `SHA256SUMS.txt`.
- **Previous public test build** · [0.40.1 APK](https://github.com/ramihollings/TaskThread/releases/download/v0.40.1/TaskThread-0.40.1.apk) · [Checksum and release notes](https://github.com/ramihollings/TaskThread/releases/tag/v0.40.1). This build predates the walkthrough below.

Use a test device. From the unzipped artifact directory run `sha256sum -c SHA256SUMS.txt`, then open the APK on Android. If Android reports a signature conflict, preserve your data and use a separate test device. Test builds use a development signing key. Some Google Play services, including billing and app verification, may be unavailable.

## Walkthrough

![Illustrated example of the three tabs. Home suggests a planting date, Activity lists the next tasks and a meeting, and Projects groups the community garden work.](doc/screenshots/task-thread/walkthrough.png)

*Task Thread in light and dark mode, illustrated with sample data.*

![Illustrated preview of Home, chat tools and Assistant settings.](doc/screenshots/task-thread/assistant-review.png)

### 1. Start on Home

Start typing on Home. Task Thread prepares an installed assistant when you open chat. With no setup yet, tap **Set up assistant** to download for offline use or connect Grok. You can skip the initial download and still capture ideas and manage tasks.

Use **Settings → Assistant settings → Advanced settings** to manage downloads, import files or change providers. You can also reach Assistant settings from Library or the chat menu. **Chat tools** opens project context, document selection and Skills. The arrow in the composer opens **Styles** and **Advanced**, where you can turn on automatic routing. Changing a style keeps your current connection. Voice conversations require on-device replies.

If a local reply starts repeating symbols, tap **Reload using CPU** in chat and resend the question. Tap **Stats** under a reply for performance details. You can save thoughts and manage tasks without loading a model.

Try typing *“Help me turn my notes into a plan for the community garden.”* Tap **Continue in chat**, review the draft, then send it. Use the history icon on Home to find, pin, rename or export conversations.

For a deadline, type *“Call Sam tomorrow at 3 pm”* and tap **Review reminder**. Check the title and local time. **Save task** adds it to your list. On Android, **Save and open Calendar** also opens an event draft. Choose an alert and save it in Calendar to get a notification. Date recognition currently understands English and skips recurring requests.

### 2. Capture an idea

Open **Home → Dots**, enter *“Ask the garden club about seed trays #garden”* and tap **Connect**. Select a tag to see related thoughts. Search appears once you have more than three Dots.

For a meeting, tap the microphone or **Activity → Capture**. Record with everyone’s permission or import audio. Review the transcript and summary, then choose which suggested actions to turn into tasks.

On Android, add **Task Thread → Quick capture** from the launcher’s widget picker. Tap **Task**, **Voice** or **Chat** to open the corresponding screen. Nothing starts recording or sends a message.

Share a screenshot from your gallery. Tap **Read text on device**, correct the words and choose **Create task**, **Save text to Documents** or **Open editable draft**. The reader recognizes Latin-script text in PNG, JPEG and WebP images up to 20 MiB and 32 megapixels.

For a conversation, go to **Capture → Talk to Thread**. Review each turn manually or choose **Start hands-free**. That mode requires a loaded on-device chat model, a downloaded speech pack and a selected neural voice. Pause to hear the reply. Listening resumes when playback ends and stops when you leave, press Stop or reach six turns. Two optional Precision packs offer larger English and multilingual models at about 190 MB each.

### 3. Give the work a home

Open **Projects → All projects and tasks → New project**. Name it *Community garden* and tap **Create project**. Select the project, choose **Add task**, enter *Choose a planting date*, set a due date and tap **Save task**.

Use **Projects → Library** for models, assistants, skills, documents and benchmarks. The Projects tab also holds Patterns, Spaces, Memories and Routines.

In **Memories**, type `[[` at the end of a note and choose another note to link. Open **Connections** to see both directions of a link and suggestions from shared topics or the same chat. Project memories stay within their project.

### 4. Pick it up later

**Activity** brings together open tasks, conversations and recordings. Select a task to edit it or mark it complete. Home prioritizes requests that need approval, then an enabled briefing and nearby deadlines. It can also surface an undated task that has been idle for three days. Tap **×** to hide a suggestion for the day without changing the task.

Tap **+** or hold the **Home** tab to open **Quick actions**. A status pill appears while background work is running or a request needs a decision. Review the action and expiry time before choosing **Approve** or **Decline**.

On signed-in Android phones with Firebase configured, tap **Draft on other devices** beside the microphone. Choose **Save to Firebase** to share up to 4,000 characters. On your other phone, open the same control to review the text and use it on Home. If you already have a draft, the new text is appended. Replacing or clearing the saved copy requires confirmation.

### 5. Follow a story and turn it into a next step

1. Open **Activity → Feed** on Android. Choose a publisher, enter a topic for Google News, or paste a public HTTPS RSS or Atom feed URL. Use **Sources** to change your list. Choose up to ten sources.
2. Tap **Show image** to request a preview from its host. **Save** keeps the excerpt offline. **Discuss** opens a draft with the headline, excerpt and link for you to review before sending.
3. Check **Activity → Ideas** for suggestions based on open tasks, unfinished recordings and saved stories. Approvals stay visible across Activity.
4. Open **Projects → Files** to search imported documents and spaces. **Media** shows recordings and local images from up to 100 recent image messages. Tap an image to return to its conversation.

**For you** uses recency, publishers and words from saved headlines to rank stories on the phone. **Latest** restores date order. Opening Feed refreshes stale sources after 30 minutes. **Stay on this device** pauses requests and previews. Use public addresses without tokens or private credentials.

### 6. Build a personal notebook

1. Type or paste a thought on **Home**, then tap **Save to Notebook**. Add a tag such as `#garden` anywhere in the text. On Android, share text or a link to Task Thread, or review text extracted from an image, then choose **Save to Notebook**. Only the reviewed text is saved.
2. In **Projects → Notebook**, edit or delete notes, open HTTPS links and search across notes, saved stories, document passages, and the titles of spaces, open tasks and recordings. Document text search starts at three characters. **Files** and **Media** still open the originals available in the app.
3. Choose **Discuss** on a note or **Ask about top results** after searching. Review the draft before sending it. It includes excerpts from up to five matches. For tasks, recordings and spaces it uses titles only.
4. Open **Activity → Ideas → Brief me on today** for an on-demand AI summary of up to three open tasks and three personalized headlines. The assistant needs an active local or connected model. Cloud requests show a one-time review before sending. No scheduled upload is created.

Notebook supports up to 150 notes of 4,000 characters each, ten subscriptions and 40 saved story excerpts, subject to a shared local storage limit. These are separate from assistant memories. Notes are only included in chat when you choose them.

## Meet your Thread

Tap the avatar on Home to open **Your Thread**. Try **Greet**, **Glance** and **Spin**, then preview Curious, Playful, Zen, Energetic, Focused or Dreamy. Set the face, colors, material and weave independently. Changes save on your device. Tap **Done** to close the studio or **Reset to defaults** to start again.

<details>
<summary>Watch the eight-second avatar preview</summary>

![Thread smiles when greeted, listens, looks upward while thinking and moves its mouth while speaking](doc/screenshots/task-thread/expressions.gif)

This preview uses the app’s SVG artwork and motion functions with simulated audio levels. In the app, the eyes blink, the head tilts and speech levels move the mouth. Small chat icons stay still. System reduced motion keeps state expressions visible without movement.

</details>

## Make Task Thread work on your phone

- **Settings → On-device workspace → Local performance** offers Saver, Balanced and Max. Balanced is the default. It checks battery, heat and available memory when loading a model. If Android or iOS interrupts a load, choose that model again in Models to retry with lower memory use. Your custom settings are preserved.
- **Settings → Assistant memory → Find related memories** downloads an optional 23 MB English MiniLM model. Try saving “Pay the landlord on the first of each month” and asking a local model “When is the rent due?” Open the context inspector to see which note was used. Keyword search still covers all eligible notes. Meaning-based search considers the 24 most recently updated unpinned notes in scope. You can remove the model from the same screen.
- **Settings → On-device workspace → Daily briefings on this phone** enables a morning plan at 8 am and an evening recap at 6 pm in your local time. Home shows completed work, open deadlines and what’s due tomorrow. Both work offline.
- **Projects → Library → Assistant** offers independent Firebase schedules on configured Android accounts. The morning and evening signals use the time zone saved when enabled. Each phone builds its own briefing from local tasks. At 3 am, Gemini can also summarize the last complete UTC day of existing Firebase notes. Review that summary in Assistant. All schedules start off and show results in the app without push alerts.

## Sync two Android phones

1. Use a Firebase-enabled build and sign in to the same account on both phones. On the first phone, open **Projects → Library → Account → Enable workspace sync**. Review what will be uploaded, then confirm.
2. Tap **Sync now** and check the status before enabling sync on the second phone. Existing content on both devices is included. Use **Sync now** after offline work or wait for the two-minute check while the app is open.
3. If both phones changed the same item, review which version to keep before continuing. Deletions also sync. **Pause sync** leaves existing copies in place.

4. For optional **Sync notebook and feed**, turn it on separately in Workspace sync on each phone. Notes, subscription URLs including search topics, and saved excerpts sync. Avoid URLs containing private tokens. Cached headlines, preview images and generated briefings are excluded. Pausing this option leaves existing copies in place.

Projects, tasks, links, activity, Dots, memories, saved skills, Spaces, chat text, searchable document text and meeting transcripts and summaries can sync. Each category currently supports up to 4 MiB of serialized data. Recordings, original files, tool history, credentials and downloaded models stay local. Firestore data is private to your account and is not end-to-end encrypted.

The Firebase project needs the [updated rules and indexes](docs/testing-handoff.md#android-workspace-sync) before rollout.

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
