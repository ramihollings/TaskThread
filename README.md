# Task Thread

<img src="firebase/hosting/public/demo/avatar.svg" width="120" alt="Task Thread’s Loop and Knot avatar" />

**An open-source knowledge assistant for Android.** Save something interesting and come back to it from any topic it touches.

A **thread** is a topic. A **knot** is one saved note, link, file excerpt or story. A single knot can tie several threads together. Edit it once and the change appears everywhere on your map.

[Download Android 0.53.0](#get-task-thread) · [Walkthrough](#walkthrough) · [Privacy](#privacy-and-cloud-features) · [Build from source](#build-from-source) · [Roadmap](ROADMAP.md)

## Home and Inbox on main

![Design preview of Home with four topics around the avatar and Inbox with a reading brief and an illustrated story.](docs/knowledge-ui.png)

*Design preview using sample data and the app’s artwork. These changes are in source and will follow the 0.53.0 test APK.*

- **Home** greets you by time of day. Tap a topic around the avatar to revisit its sources. A new match for a question you follow can appear directly below the map.
- **Knots** show how a source connects to your topics. Try saving *The Moon drives ocean tides #space #oceans* on Home. After you confirm, each matching topic on the map lights up beside the avatar. With reduced motion, the highlight stays still. Open either topic and follow the line of knots to find the original note.
- **Inbox** puts search and reading controls on one row. Tap the unread count to filter the list or open **Your reading brief** for a short selection.
- **Library, Settings and the dock** share the same mint highlight in both themes. Tap anywhere on a settings heading to expand it. With reduced motion on, the **+** button skips its spring and vibration.

## New in 0.53.0 · Living Threads

The [Android test APK](#get-task-thread) includes [Living Threads](docs/living-threads.md). No account, hosted database or model is needed for the following walkthrough.

1. Save *Ravens recognize familiar faces #birds*. Add a second source about ravens. Tap **#birds** on Home and expand **What I’ve saved** for recurring concepts and original passages.
2. Choose **Follow a question** and enter *How do ravens recognize faces?* The phone checks stories it has already downloaded from followed feeds. Your question stays here. Fetching more stories requires a connection. Find all your questions under **Your knowledge → Following**. Questions with new reading appear first.
3. When a match appears, choose **Compare sources**. Save it as context, mark it uncertain, replace the earlier source or dismiss it. **Timeline** keeps the evidence and offers undo. **Ask privately** skips earlier and uncertain material.
4. Share a screenshot to Task Thread, read its text and review the words. **Keep image preview** is off by default. Turn it on to keep the full frame locally. Reopen it from **Library → Notebook → Saved images** or look up the words in private search.
5. For another assistant, choose excerpts from a private search and select **Remember as a collection**. Review changed passages and approve what goes into a Markdown or [MCP JSON](tools/thread-knowledge/README.md) file. These exports are readable by anyone with the file.

**Protect your work.** On Android 8+, open the unfiltered **Library → Notebook → Encrypted backup**. Choose a private destination and keep the passphrase separately. [What gets backed up and how to restore](docs/living-threads.md#backup-and-recovery).

### Navigation

One glass dock brings together four destinations and a single **+** menu. Short transitions follow your motion preferences. Inbox gathers approvals in one place, and Assistant settings is where you connect a provider.

![Dark and light versions of the dock with Home, Inbox, Add, Library and More. Add opens six illustrated source choices.](docs/dock-0.52.1.png)

*0.52.1 design preview using the app’s icons. The illustration shows the expanded menu in both themes.*

## Try Task Thread 0.53.0

You can try the whole first save in airplane mode without signing in.

1. On the welcome screen, type *Ravens recognize familiar faces*, paste a link or choose a local file. After setup, **+ → File** opens the file picker.
2. Tap **Review knot** for text or a link. Files open a preview after selection. Check the source and the exact text. A link stays unopened.
3. Replace **#inbox** with **birds** and tap **Save to #birds**. Open **#birds** beside the avatar to find the original in Notebook. A thought containing **#birds #memory** can belong to both threads.
4. To use sources from other apps, open **+ → [Connections](docs/connections.md)**. This is optional. Providers may charge for reads.

- Open **Inbox → [Reading](docs/private-knowledge-agent.md#reading-inbox)** for RSS, newsletters, web articles, personal PDFs and recent email. Switch between [large covers and compact thumbnails](docs/reading-covers.png), pin stories, find passages, save article text offline or clip one quote into a thread.
- Use **+ → Mail** for optional read-only IMAP with an app password. Previews stay in memory. Write a draft here, then review and send it in your mail app. Replies open there too. No shared email backend or model key is required.
- Follow a source in **+ → Feeds**. When a downloaded story overlaps with saved knowledge, open **[Thread matches](docs/connections.md#thread-matches)** on Home or in **Inbox → Ideas**. See the shared words, trim the excerpt, and save only what you want to keep.
- For offline recall, type a question on Home and choose **Ask privately**. Android can also export approved excerpts to the [read-only MCP connector](tools/thread-knowledge/README.md).

**New in 0.52** · Open **Your reading brief** once you have three unread items outside your mailbox. It picks stories from different sources and favors links to your threads. Open an item and choose **Reading options → Add to folder** to keep it together with other reading. You can follow 32 sources and opt up to four public feeds into background checks on unmetered networks.

[Product spec](spec.md) · [Phone walkthrough](docs/private-knowledge-agent.md) · [Roadmap](ROADMAP.md) · [MIT license](LICENSE)

## What comes with the app

| Where to start | What you can do |
| --- | --- |
| **Home** | Capture a thought, ask privately or start a chat. Tap the avatar to customize it. Open History for earlier chats. |
| **Inbox** | Read incoming sources, review suggestions in Ideas and see deadlines or recordings in Today. Approvals appear above these tabs. |
| **Library** | Find your knots in Notebook. Browse Files, Media and Projects, including tasks and agreements. |
| **More** | Find tools and settings. Search for a feature by name to jump to its usual location. |

[Feature guide](docs/feature-tour.md) · [Build from source](#build-from-source)

## Roadmap

Next we want to make it easier to correct a connection, follow how an idea changes and bring a useful discovery back when it matters. Optional Firebase sync and agent access stay separate from local capture. See the [full roadmap and release checks](ROADMAP.md).

## Get Task Thread

**Task Thread 0.53.0** · build **4015** · Android 7+ · ARM64 · `com.taskthread.app`

- **Android test build** with private search, the knowledge map, reading inbox, Connections and reviewed agent handoffs. [Try the phone walkthrough](docs/private-knowledge-agent.md#reading-inbox).
- **Optional setup** for local models or your own provider credentials. Cloud requests can incur charges. The standalone APK includes no shared API key or publisher Firebase configuration.
- **Coming soon** · ChatGPT sign-in, cloud accounts, sync and shared reviews. Existing Firebase users should back up cloud-only work before switching. The standalone APK cannot retrieve it. Scheduled cloud briefings are paused. Daily briefings on your phone still work offline.
- **Test device only** — This APK uses a development signing key. Use sample data. Google Play billing may be unavailable. Back up existing work before updating. If Android reports a signature conflict, preserve your installation and use another test device.

**Upgrading from 0.52.1?** Preserve a separate copy of important work. Install over the old test app. The first launch moves Notebook and reading items into SQLite. Earlier builds cannot open that database. Check your notes and reading marks, then [save an encrypted backup](docs/living-threads.md#backup-and-recovery). Keep original files and images separately.

**[Download the 0.53.0 test ZIP](https://github.com/ramihollings/TaskThread/actions/runs/52336742981/artifacts/18068288263)** · [Build log](https://github.com/ramihollings/TaskThread/actions/runs/52336742981) · [Test results and phone checklist](docs/testing-handoff.md)

1. Sign in to GitHub and download the **taskthread-0.53.0-apk** artifact. The ZIP contains one APK (about 202 MiB) and `SHA256SUMS.txt`. GitHub lists the artifact expiry as January 27, 2027 at 16:49 UTC. After expiry, [build from source](#build-from-source) or run the [Android test APK workflow](https://github.com/ramihollings/TaskThread/actions/workflows/build-test-apks.yml) in your fork.
2. Extract both files. In that folder run `sha256sum -c SHA256SUMS.txt` on Linux or `shasum -a 256 -c SHA256SUMS.txt` on macOS. On Windows use `Get-FileHash .\TaskThread-0.53.0.apk -Algorithm SHA256`. Compare with the digest below.
3. If the checksum matches, open `TaskThread-0.53.0.apk` on the test phone. If prompted, allow installation from the file manager just for this install. Turn that permission off afterward.

**APK SHA-256** · `e7affb54949e9ee31e1d516e0c6a31fe8ff8ec13cc94a05ed0566dfb1f380304`

## Walkthrough

### Find your way around Android

Tap **+** in the dock or tablet rail. Reselect the active tab to scroll back to its controls while keeping your draft. Use **Inbox** for things you’re still reading and **Library** for the knowledge you’ve chosen to keep.

| Choose | What happens next |
| --- | --- |
| **Link or text** | Preview a link or passage. Choose **Add to inbox** to read later or **Review knot** to save it in Notebook. |
| **File** | Review text from a PDF, DOCX, HTML, EML, Markdown or text file. Keep a reference when text extraction is unavailable. |
| **Voice** | Open Capture. Import audio or get everyone’s consent before starting a recording. |
| **Feeds** | Follow RSS, Atom or a Google News topic. Review an OPML import or export your subscriptions. |
| **Mail** | Connect one read-only IMAP mailbox with an app password over TLS on port 993. Preview up to 25 recent messages in memory. Remote mail images stay blocked. Review and send replies in your mail app. |
| **Connections** | Request a read using your own Composio account or MCP server. Inspect the source and choose what to save. [Setup and limits](docs/connections.md) |

**Let another agent read selected knowledge.** Choose excerpts and review the exported file before sharing. The [MCP companion](tools/thread-knowledge/README.md) searches that snapshot. Later changes stay on your phone until you share a new export. Anyone with a copy can retain it.

### 1. Start on Home

Start with a note, pasted link or question. Tap **Review knot**, confirm the source and choose a thread. Open **Your knowledge** to explore related sources or **Library → Notebook** for search and editing. The **…** menu by the composer holds Dots and Start recap.

Open **More → Settings → Assistant settings**. **OpenAI & other providers** is the single place for API keys. **Device picks** recommends models for this phone. **Enable catalog updates** checks the Task Thread list on GitHub now and on startup when the daily cache expires. **Check catalog** refreshes it on demand. Your downloads stay unchanged. **Browse Hugging Face** searches live GGUF listings. File size, memory needs and runtime support vary. **Manage models** is where you import files or change providers. Search Settings for advanced controls or expand **More settings**.

If a local reply starts repeating symbols, tap **Reload using CPU** in chat and resend the question. Tap **Stats** under a reply for performance details. You can save thoughts and manage tasks without loading a model.

Try typing *“Help me turn my notes into a plan for the community garden.”* Tap **Chat**, review the draft, then send it. Use the history icon on Home to find, pin, rename or export conversations.

For a deadline, type *“Call Sam tomorrow at 3 pm”* and tap **Review reminder**. Check the title and local time. **Save task** adds it to your list. On Android, **Save and open Calendar** also opens an event draft. Choose an alert and save it in Calendar to get a notification. Date recognition currently understands English and skips recurring requests.

### 2. Capture an idea

Open **Home → … → Dots**, enter *“Ask the garden club about seed trays #garden”* and tap **Connect**. Select a tag to see related thoughts. Search appears once you have more than three Dots.

For a meeting, choose **+ → Voice**. Record with everyone’s permission or import audio. Review the transcript and summary, then choose which suggested actions to turn into tasks.

On Android, add **Task Thread → Quick capture** from the launcher’s widget picker. Tap **Task**, **Voice** or **Chat** to open the corresponding screen. Nothing starts recording or sends a message.

Share a screenshot from your gallery. Tap **Read text on device**, correct the words and choose **Create task**, **Save text to Documents** or **Open editable draft**. The reader recognizes Latin-script text in PNG, JPEG and WebP images up to 20 MiB and 32 megapixels.

For a conversation, go to **Capture → Talk to Thread**. Review each turn manually or choose **Start hands-free**. That mode requires a loaded on-device chat model, a downloaded speech pack and a selected neural voice. Pause to hear the reply. Listening resumes when playback ends and stops when you leave, press Stop or reach six turns. Two optional Precision packs offer larger English and multilingual models at about 190 MB each.

### 3. Give the work a home

Open **Library → Projects → All projects and tasks → New project**. Name it *Community garden* and tap **Create project**. Select the project, choose **Add task**, enter *Choose a planting date*, set a due date and tap **Save task**.

Open **More** for assistant styles, skills, benchmarks, patterns, memories and routines. Manage documents and spaces from **Library → Files**.

In **Memories**, type `[[` at the end of a note and choose another note to link. Open **Connections** to see both directions of a link and suggestions from shared topics or the same chat. Project memories stay within their project.

### 4. Pick it up later

**Inbox → Today** shows upcoming tasks and recent recordings. Select a task to edit it or mark it complete. Home can surface one next step based on your saved work.

A status pill appears while background work is running or a request needs a decision. **Review** opens the approval in **Inbox**. Inspect the action and expiry time before choosing **Approve** or **Decline**.

**Coming soon in the standalone APK.** In a separately configured Firebase build, tap **Home → … → Draft on other devices**. Choose **Save to Firebase** to share up to 4,000 characters. On your other phone, open the same control to review the text and use it on Home. If you already have a draft, the new text is appended. Replacing or clearing the saved copy requires confirmation.

### 5. Follow a story and connect it to a thread

1. Open **+ → Feeds**. Choose a publisher, enter a topic for Google News, or paste a public HTTPS RSS or Atom feed URL. Follow up to 32 sources. Tap a subscribed publisher to manage its settings.
2. Choose **RSS** in Reading. Tap **Show image** for an available preview. **Inbox settings → Load story images** allows automatic requests to image hosts for the first three items in Reading and Ideas. Open a story to **Discuss** it in an editable chat draft. Under **Reading options**, keep the story in Notebook or file it in a folder.
3. Check **Inbox → Ideas** for suggestions based on open tasks, unfinished recordings and saved stories.
4. Open **Library → Files** to search imported documents and spaces. **Media** shows recordings and local images from up to 100 recent image messages. Tap an image to return to its conversation.

Open **+ → Feeds** and select a source to pause Matches for any feed or enable **Daily on Home**. This optional foreground check contacts the selected feed at most once per 24 hours. Matching uses local words and tags. Composio and MCP imports always start with an explicit request.

**For you** uses recency, publishers and words from saved headlines to rank stories on the phone. **Latest** restores date order. Choosing RSS refreshes stale sources after 30 minutes. **Stay on this device** pauses requests and previews. Use public addresses without tokens or private credentials.

### 6. Build a personal notebook

![Illustration of automatic Notebook groups, a note connected to a memory and task, and an older note suggested in Ideas.](doc/screenshots/task-thread/notebook.png)

1. Type a thought on **Home**, tap **Review knot** and confirm the destination, or share a link or text from Android. When you share an image, review the extracted text before saving it. The reviewed text becomes a knot. Android can also retain a separate private preview when you turn it on.
2. Open **Library → Notebook**. A single row groups notes and saved stories by tags, recurring words, subjects and websites. Tap a group to filter and tap it again to clear. The groups update when you edit or delete items. Adding your own `#tags` is optional.
3. Search across notes, saved stories, general memories and the titles of documents, projects, spaces, open tasks and recordings. Document passage search starts at three characters. Exact matches appear first. Search for `#garden` to match that tag precisely.
4. Tap a note or saved story to see up to three **Related** items and why they match. Follow a link to open its source. In a note you can also edit, delete, or open an HTTPS link. Use **Discuss** or ask about up to five search results to prepare an editable chat draft. General memories can be opened for review but are excluded from these drafts. Project-specific memories stay out of Notebook.
5. **Inbox → Ideas** can bring back one older note per day under **Worth revisiting**. A note at least a week old can return when it connects to an open task, recent note or saved story. After 30 days, a note can return on age alone. Opening a note or tapping **Hide for two weeks** pauses it on this device. This history stays local.
6. Use **Brief me on today** in Ideas for an on-demand AI summary of up to three open tasks and three personalized headlines. The assistant needs an active local or connected model. Cloud requests show a one-time review before sending. The briefing excludes Notebook content.

**Search by meaning** is optional. In **Settings → Assistant memory → Find related memories**, download the 23 MB English MiniLM pack once. Searching for “vacation in Japan” can then find “Book a flight to Tokyo.” The same pack powers related items without a model picker. It compares the beginnings of notes and saved stories, then recent titles and general memories, up to 256 items in total. Document passages use keyword search. Similarity calculations stay on the phone. Text search, topic groups and word-based connections work without the pack.

Android 0.53.0 stores notes, saved stories and reading copies in SQLite. The previous 150-note, 40-story and 80-copy limits apply to 0.52.1. Notes still have a 4,000-character limit and you can follow 32 feeds. The optional Firebase snapshot format retains its smaller limits. A larger library stays local. Notes enter chat only when you choose them.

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
node scripts/check-markup.cjs
# After installing dependencies in e2e/
node scripts/check-markup.cjs --e2e
python3 android/app/src/test/knowledge/search.py
bash android/app/src/test/knowledge/run.sh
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
