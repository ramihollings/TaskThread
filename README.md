# Task Thread

<img src="firebase/hosting/public/demo/avatar.svg" width="120" alt="Task Thread’s Loop and Knot avatar" />

**An open-source knowledge assistant for Android.** Save something interesting and come back to it from any topic it touches.

A **thread** is a topic. A **knot** is one saved note, link, file excerpt or story. A single knot can tie several threads together. Edit it once and the change appears everywhere on your map.

## Try it on the development branch

You can try the whole first save in airplane mode without signing in.

1. On the welcome screen, type *Ravens recognize familiar faces*, paste a link or choose a local file. On Home, the paperclip opens the file picker.
2. Tap **Review knot** for text or a link. Files open a preview after selection. Check the source and the exact text. A link stays unopened.
3. Replace **#inbox** with **birds** and tap **Save to #birds**. Open **#birds** beside the avatar to find the original in Notebook. A thought containing **#birds #memory** can belong to both threads.
4. To use sources from other apps, open **Explore → [Connections](docs/connections.md)**. This is optional. Providers may charge for reads.

- Open **Home → [Reading inbox](docs/private-knowledge-agent.md#reading-inbox)** for RSS, newsletters, web articles, personal PDFs and recent email. Switch between [large covers and compact thumbnails](docs/reading-covers.png), pin stories, find passages, save article text offline or clip one quote into a thread.
- Use the envelope for optional read-only IMAP with an app password. Previews stay in memory. Compose and Reply open the installed email app. No shared email backend or model key is required.
- Follow a source in **Activity → Feed**. When a downloaded story overlaps with saved knowledge, open **[Thread matches](docs/connections.md#thread-matches)** on Home or in Activity. See the shared words, trim the excerpt, and save only what you want to keep.
- For offline recall, type a question on Home and choose **Ask privately**. Android can also export approved excerpts to the [read-only MCP connector](tools/thread-knowledge/README.md).

The published 0.51.0 test build predates the reading inbox, email, intake flow, map, Connections and Thread matches. [Build the current source](#build-from-source) to try this experience.

[Product spec](spec.md) · [Phone walkthrough](docs/private-knowledge-agent.md) · [Roadmap](ROADMAP.md) · [MIT license](LICENSE)

## What comes with the app

| Where to start | What you can do |
| --- | --- |
| **Home** | Save a knot, browse connected topics, ask privately or prepare a chat. |
| **Activity** | Review approvals, revisit conversations, follow RSS sources and turn an idea into a next step. |
| **Projects** | Organize tasks, meeting notes, documents and reminders. Browse Files and Media or search your Notebook. |
| **Explore** | Search for Capture, Dots, Memories, Skills, assistant styles, Patterns, Spaces and Routines. Find settings and help here too. |
| **+ and the gear** | Save a quick thought or start a recap from any main tab. Use the gear to configure an assistant, an on-device model or the avatar. |

[Feature guide](docs/feature-tour.md) · [Build from source](#build-from-source)

## Roadmap

Next we want to make it easier to correct a connection, follow how an idea changes and bring a useful discovery back when it matters. Optional Firebase sync and agent access stay separate from local capture. See the [full roadmap and release checks](ROADMAP.md).

## Get Task Thread

**Task Thread 0.51.0** · build **4012** · Android 7+ · ARM64 · `com.taskthread.app`

- **Earlier test build** with offline notes, chat setup, checklists and agreement review. The private knowledge map and reviewed agent handoffs are in source.
- **Optional setup** for local models or your own provider credentials. Cloud requests can incur charges. The standalone APK includes no shared API key or publisher Firebase configuration.
- **Coming soon** · ChatGPT sign-in, cloud accounts, sync and shared reviews. Existing Firebase users should back up cloud-only work before switching. The standalone APK cannot retrieve it. Scheduled cloud briefings are paused. Daily briefings on your phone still work offline.
- **Test device only** — This APK uses a development signing key. Use sample data. Google Play billing may be unavailable. Back up existing work before updating. If Android reports a signature conflict, preserve your installation and use another test device.

[Download the test ZIP on GitHub](https://github.com/ramihollings/TaskThread/actions/runs/50362676985/artifacts/17258066210) · [Build log](https://github.com/ramihollings/TaskThread/actions/runs/50362676985) · [Source for this APK](https://github.com/ramihollings/TaskThread/commit/90af9aa0fe89467c3f1f5f1d828b50f6d672799b) · [Phone checklist](docs/testing-handoff.md#first-device-check-for-0510)

Sign in to GitHub, download the **taskthread-0.51.0-apk** artifact and unzip it. Run `sha256sum -c SHA256SUMS.txt` before installing `TaskThread-0.51.0.apk`. This artifact expires January 17, 2027. [Earlier releases](https://github.com/ramihollings/TaskThread/releases) predate this walkthrough.

APK SHA-256 · `c4cde52aed5b214ffd0337c6ab841bf320f38e601f078437d9892f27ee802a58`

## Walkthrough

### Find your way around Android

Use **Home**, **Activity**, **Projects** and **Explore** at the bottom of the phone or in the side rail on wider screens. Search Explore for a feature by name. Your recent chats are under the history icon. The gear opens Settings.

### 1. Start on Home

Start with a note, pasted link or question. To keep it, tap **Review knot**, confirm the source and choose a thread. Use **Your knowledge** to see how your sources fit together. **Notebook** opens the larger library including files. The **…** menu keeps other workflows such as private recaps and agreements available.

Open **Settings → Assistant settings**. **Device picks** recommends models for this phone. **Enable catalog updates** checks the Task Thread list on GitHub now and on startup when the daily cache expires. **Check catalog** refreshes it on demand. Your downloads stay unchanged. **Browse Hugging Face** searches live GGUF listings. File size, memory needs and runtime support vary. **Manage models** is where you import files or change providers. Search Settings for advanced controls or expand **More settings**.

If a local reply starts repeating symbols, tap **Reload using CPU** in chat and resend the question. Tap **Stats** under a reply for performance details. You can save thoughts and manage tasks without loading a model.

Try typing *“Help me turn my notes into a plan for the community garden.”* Tap **Chat**, review the draft, then send it. Use the history icon on Home to find, pin, rename or export conversations.

For a deadline, type *“Call Sam tomorrow at 3 pm”* and tap **Review reminder**. Check the title and local time. **Save task** adds it to your list. On Android, **Save and open Calendar** also opens an event draft. Choose an alert and save it in Calendar to get a notification. Date recognition currently understands English and skips recurring requests.

### 2. Capture an idea

Open **Home → … → Dots**, enter *“Ask the garden club about seed trays #garden”* and tap **Connect**. Select a tag to see related thoughts. Search appears once you have more than three Dots.

For a meeting, tap the microphone or **+ → Capture**. Record with everyone’s permission or import audio. Review the transcript and summary, then choose which suggested actions to turn into tasks.

On Android, add **Task Thread → Quick capture** from the launcher’s widget picker. Tap **Task**, **Voice** or **Chat** to open the corresponding screen. Nothing starts recording or sends a message.

Share a screenshot from your gallery. Tap **Read text on device**, correct the words and choose **Create task**, **Save text to Documents** or **Open editable draft**. The reader recognizes Latin-script text in PNG, JPEG and WebP images up to 20 MiB and 32 megapixels.

For a conversation, go to **Capture → Talk to Thread**. Review each turn manually or choose **Start hands-free**. That mode requires a loaded on-device chat model, a downloaded speech pack and a selected neural voice. Pause to hear the reply. Listening resumes when playback ends and stops when you leave, press Stop or reach six turns. Two optional Precision packs offer larger English and multilingual models at about 190 MB each.

### 3. Give the work a home

Open **Projects → All projects and tasks → New project**. Name it *Community garden* and tap **Create project**. Select the project, choose **Add task**, enter *Choose a planting date*, set a due date and tap **Save task**.

Open **Explore → Chat & assistant tools** for styles, skills and benchmarks. Find Patterns, Spaces, Memories and Routines in **Projects → Project tools**. Manage documents from **Projects → Files**.

In **Memories**, type `[[` at the end of a note and choose another note to link. Open **Connections** to see both directions of a link and suggestions from shared topics or the same chat. Project memories stay within their project.

### 4. Pick it up later

**Activity** brings together open tasks, conversations and recordings. Select a task to edit it or mark it complete. Home prioritizes requests that need approval, then an enabled briefing and nearby deadlines. It can also surface an undated task that has been idle for three days. Tap **×** to hide a suggestion for the day without changing the task.

Tap **+** or hold the **Home** tab to open **Quick actions**. A status pill appears while background work is running or a request needs a decision. Review the action and expiry time before choosing **Approve** or **Decline**.

**Coming soon in the standalone APK.** In a separately configured Firebase build, tap **Home → … → Draft on other devices**. Choose **Save to Firebase** to share up to 4,000 characters. On your other phone, open the same control to review the text and use it on Home. If you already have a draft, the new text is appended. Replacing or clearing the saved copy requires confirmation.

### 5. Follow a story and connect it to a thread

1. Open **Activity → Feed** on Android. Choose a publisher, enter a topic for Google News, or paste a public HTTPS RSS or Atom feed URL. Use **Sources** to change your list. Choose up to ten sources.
2. Tap **Show image** when a publisher supplies a preview. To request available images for the first three stories automatically, enable **Load story images** during setup or in **Sources**. This applies to Feed and Ideas on this phone. Image hosts receive requests. **Save** keeps the excerpt offline. **Discuss** opens an editable draft with the headline, excerpt and link.
3. Check **Activity → Ideas** for suggestions based on open tasks, unfinished recordings and saved stories. Approvals stay visible across Activity.
4. Open **Projects → Files** to search imported documents and spaces. **Media** shows recordings and local images from up to 100 recent image messages. Tap an image to return to its conversation.

**Development branch** · Open **Sources** to pause Matches for any feed or enable **Daily on Home**. This optional foreground check contacts the selected feed at most once per 24 hours. Matching uses local words and tags. Composio and MCP imports always start with an explicit request.

**For you** uses recency, publishers and words from saved headlines to rank stories on the phone. **Latest** restores date order. Opening Feed refreshes stale sources after 30 minutes. **Stay on this device** pauses requests and previews. Use public addresses without tokens or private credentials.

### 6. Build a personal notebook

![Illustration of automatic Notebook groups, a note connected to a memory and task, and an older note suggested in Ideas.](doc/screenshots/task-thread/notebook.png)

1. Type a thought on **Home** and tap **Review knot** and confirm the destination (**… → Save to Notebook** in 0.51.0), or share a link or text from Android. When you share an image, review the extracted text before saving it. Only the reviewed text goes into Notebook.
2. Open **Projects → Notebook**. A single row groups notes and saved stories by tags, recurring words, subjects and websites. Tap a group to filter and tap it again to clear. The groups update when you edit or delete items. Adding your own `#tags` is optional.
3. Search across notes, saved stories, general memories and the titles of documents, projects, spaces, open tasks and recordings. Document passage search starts at three characters. Exact matches appear first. Search for `#garden` to match that tag precisely.
4. Tap a note or saved story to see up to three **Related** items and why they match. Follow a link to open its source. In a note you can also edit, delete, or open an HTTPS link. Use **Discuss** or ask about up to five search results to prepare an editable chat draft. General memories can be opened for review but are excluded from these drafts. Project-specific memories stay out of Notebook.
5. **Activity → Ideas** can bring back one older note per day under **Worth revisiting**. A note at least a week old can return when it connects to an open task, recent note or saved story. After 30 days, a note can return on age alone. Opening a note or tapping **Hide for two weeks** pauses it on this device. This history stays local.
6. Use **Brief me on today** in Ideas for an on-demand AI summary of up to three open tasks and three personalized headlines. The assistant needs an active local or connected model. Cloud requests show a one-time review before sending. The briefing excludes Notebook content.

**Search by meaning** is optional. In **Settings → Assistant memory → Find related memories**, download the 23 MB English MiniLM pack once. Searching for “vacation in Japan” can then find “Book a flight to Tokyo.” The same pack powers related items without a model picker. It compares the beginnings of notes and saved stories, then recent titles and general memories, up to 256 items in total. Document passages use keyword search. Similarity calculations stay on the phone. Text search, topic groups and word-based connections work without the pack.

Notebook supports up to 150 notes of 4,000 characters each, ten subscriptions and 40 saved story excerpts, subject to a shared local storage limit. These are separate from assistant memories. Notes are only included in chat when you choose them.

## Meet your Thread

Tap the avatar on Home to choose **Loop & Knot**, **Cobalt glass**, **Aurora**, **Pearl silk**, **Sunrise** or **Dusk**. The six looks share a pearl, two eyes and orbiting threads. **Shuffle** stays within that family. Tap the preview to cycle through eight expressions. **Advanced** keeps the individual controls. Your existing custom look stays on this device until you change it.

- **On Home**, hold the pearl to focus it. Drag it sideways to dock it left, center or right. On Home, lights represent saved knowledge. Tap a named thread to explore its knots. An amber light means a request needs your attention.
- **In a conversation**, the strands respond to microphone and playback levels. They tighten while Task Thread works, then brighten on success. Warm jagged strands signal a problem. Opening a voice shortcut takes you to Capture and leaves microphone control with you.
- **At rest**, the avatar closes its eyes after 45 seconds of inactivity. Touch the screen to wake it. Large portraits respond to gentle tilt on supported devices. System reduced motion keeps expressions visible while stopping movement and tilt. Small list icons and the Android widget stay still.

[See all eight expressions together](doc/screenshots/task-thread/loop-knot.png)

<details>
<summary>Watch the avatar move through all eight states</summary>

![Loop and Knot moves through idle, listening, thinking, success, speaking, error, standby and touch focus](doc/screenshots/task-thread/expressions.gif)

This preview uses Task Thread’s SVG artwork and motion functions with simulated inputs. The app uses React Native SVG and Reanimated on Android and iOS.

</details>

## Make Task Thread work on your phone

- **Settings → On-device workspace → Local performance** offers Saver, Balanced and Max. Balanced is the default. It checks battery, heat and available memory when loading a model. If Android or iOS interrupts a load, choose that model again in Models to retry with lower memory use. Your custom settings are preserved.
- **Settings → Assistant memory → Find related memories** downloads an optional 23 MB English MiniLM model. Try saving “Pay the landlord on the first of each month” and asking a local model “When is the rent due?” Open the context inspector to see which note was used. Keyword search still covers all eligible notes. For chat context, meaning-based search considers the 24 most recently updated unpinned memories in scope. You can remove the model from the same screen.
- **Settings → On-device workspace → Daily briefings on this phone** enables a morning plan at 8 am and an evening recap at 6 pm in your local time. Home shows completed work, open deadlines and what’s due tomorrow. Both work offline.
- **Coming soon** · Cloud schedules depend on a separately configured Firebase backend. The two legacy scheduler jobs are paused.

## Sync two Android phones

**Coming soon for the standalone APK.** These developer checks require an independent Firebase build. Supply your own Android configuration and matching `FIREBASE_PROJECT_ID`. The public GitHub workflows omit project credentials. Leave the APK’s private workspace enabled if you do not run a backend.

1. Use a Firebase-enabled build and sign in to the same account on both phones. On the first phone, open **Settings → Account & sync → Enable workspace sync**. Review what will be uploaded, then confirm.
2. Tap **Sync now** and check the status before enabling sync on the second phone. Existing content on both devices is included. Use **Sync now** after offline work or wait for the two-minute check while the app is open.
3. If both phones changed the same item, review which version to keep before continuing. Deletions also sync. **Pause sync** leaves existing copies in place.

4. For optional **Sync notebook and feed**, turn it on separately in Workspace sync on each phone. Notes, subscription URLs including search topics, and saved excerpts sync. Avoid URLs containing private tokens. Cached headlines, preview images and generated briefings are excluded. Pausing this option leaves existing copies in place.

Projects, tasks, links, activity, Dots, memories, saved skills, Spaces, chat text, searchable document text and meeting transcripts and summaries can sync. Each category currently supports up to 4 MiB of serialized data. Recordings, original files, tool history, credentials and downloaded models stay local. Firestore data is private to your account and is not end-to-end encrypted.

The hosted project uses the Firestore and Storage rules in this repository. [Review the sync checklist](docs/testing-handoff.md#android-workspace-sync) before broader rollout. Do not add the repository’s public test key as a trusted signing identity.

## Privacy and cloud features

- **Settings → On-device workspace → Stay on this device** pauses content connections. Download local models and speech files before going offline. Cloud chat, connected tools and remote processing use the services you configure.

The following controls require a Firebase-enabled build.

- To stop a cloud schedule, turn it off and confirm the change while online before signing out or switching to device-only mode. Previously enabled schedules run on Firebase independently of the phone.
- Firebase is optional. In cloud mode, **Settings → Account & sync → Check configuration** reports SDK and endpoint availability. A configuration check does not confirm a successful sync.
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
npm --prefix firebase/functions ci
npm --prefix firebase/functions test
npm --prefix firebase/functions run test:wakes
npm --prefix firebase/rules-tests install --no-package-lock
npm --prefix firebase/rules-tests run test:emulators
```

With the Hosting emulator running, `python firebase/hosting/test_review.py` checks the private review at four viewport sizes. Run `python firebase/hosting/test_demo.py` to exercise the demo at phone and desktop sizes. It uses Python Playwright and Chromium. For WebKit use `DEMO_BROWSER=webkit python firebase/hosting/test_demo.py`. The tests cover every take, captions, jumps to evidence, sharing, practice notes and missing media.

The emulator tests use the local `demo-taskthread` project. Install the Firebase CLI and a compatible JDK first. The tests do not deploy rules or functions.

</details>

## Contribute

[Report an issue](https://github.com/ramihollings/TaskThread/issues) · [Pull requests](https://github.com/ramihollings/TaskThread/pulls) · [Model routing](src/services/router/) · [Tools](src/services/talents/) · [Artwork](assets/brand/README.md) · [Release checklist](docs/play-submission-requirements.md)

**Mr.Technology** · [mr.technology](https://mr.technology) · [editor@mr.technology](mailto:editor@mr.technology)

## License

Task Thread is released under the [MIT License](LICENSE). [Third-party credits](ATTRIBUTION.md), downloaded models and connected services have their own licenses and terms.
