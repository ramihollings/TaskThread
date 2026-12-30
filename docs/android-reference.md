# Android reference

[Current test APK](../README.md#get-task-thread) · [Quick start](getting_started.md) · [Living Threads](living-threads.md) · [Local build](../BUILD_ON_YOUR_MACHINE.md)

This reference includes optional integrations. The public test APK runs standalone. On Android 8+, [personal encrypted sync](personal-cloud.md) works in the public APK. Wider workspace sync, project sharing and scheduled Firebase jobs require your own Firebase-enabled build. Some tools in the source have [purchase checks](feature-tour.md#purchases).

## Find your way around Android

These directions follow Android 0.55.0. The 0.54.0 test APK has the earlier menus.

Open **More** for Settings, Memories or Tools. Search on More to open a specific feature, including the shared avatar editor. Settings has five choices.

| Choose | Find |
| --- | --- |
| Assistant settings | OpenAI and other providers, on-device setup and your model library |
| Appearance & voice | Theme, language, spoken replies and daily briefings |
| Data & privacy | The device-only switch, encrypted backup, assistant memory, offline files and optional sync |
| Help & about | Help, version, feedback, license notices and collapsed diagnostics |
| Advanced | Connected chat tools, local performance, model tuning and legacy exports |

Tap **+** in the dock or tablet rail. Reselect the active tab to scroll back to its controls while keeping your draft. Use **Inbox** for things you’re still reading and **Library** for the knowledge you’ve chosen to keep.

| Choose | What happens next |
| --- | --- |
| **Link or text** | Preview a link or passage. Choose **Add to inbox** to read later or **Review knot** to save it in Notebook. |
| **File** | Review text from a PDF, DOCX, HTML, EML, Markdown or text file. Keep a reference when text extraction is unavailable. |
| **Voice** | Open Capture. Import audio or get everyone’s consent before starting a recording. |
| **Feeds** | Follow RSS, Atom or a Google News topic. Review an OPML import or export your subscriptions. |
| **Mail** | Connect one read-only IMAP mailbox with an app password over TLS on port 993. Preview up to 25 recent messages in memory. Remote mail images stay blocked. Review and send replies in your mail app. |
| **Connections** | Request a read using your own Composio account or MCP server. Inspect the source and choose what to save. [Setup and limits](connections.md) |

**Let another agent read selected knowledge.** Choose excerpts and review the exported file before sharing. The [MCP companion](../tools/thread-knowledge/README.md) searches that snapshot. Later changes stay on your phone until you share a new export. Anyone with a copy can retain it.

### 1. Start on Home

Use **Pin** in a thread overview for a favorite topic. The first four pins appear around the avatar on this phone. On smaller screens or with large text they appear below the map. Look for **Linked** under **Your knowledge** after you save a knot with two or more #topics.

Start with a note, pasted link or question. Tap **Review knot**, confirm the source and choose a thread. Open **Your knowledge** to explore related sources or **Library → Notebook** for search and editing. The **…** menu by the composer holds Dots and Start recap.

Open **More → Settings → Assistant settings**. **OpenAI & other providers** is the single place for API keys. **On this device → Device picks** recommends models for this phone. Open **Catalog settings** for updates. **Enable catalog updates** checks the Task Thread list on GitHub now and on startup when the daily cache expires. **Check catalog** refreshes it on demand. Your downloads stay unchanged. **Browse Hugging Face** searches live GGUF listings. File size, memory needs and runtime support vary. **Manage models** is where you import files or change providers. Search Settings for advanced controls or expand **More settings**.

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

**Firebase builds only.** In a separately configured Firebase build, tap **Home → … → Draft on other devices**. Choose **Save to Firebase** to share up to 4,000 characters. On your other phone, open the same control to review the text and use it on Home. If you already have a draft, the new text is appended. Replacing or clearing the saved copy requires confirmation.

### 5. Follow a story and connect it to a thread

To concentrate on a passage, tap it and choose **Focus here**. On a longer article you can also start with the **Focus reading** icon in the text controls. Change the type size and line spacing, move one passage at a time, then tap the passage to clip it. These display preferences stay on the phone. In a PDF, the passage controls work within the current page.

1. Open **+ → Feeds**. Choose a publisher, enter a topic for Google News, or paste a public HTTPS RSS or Atom feed URL. Follow up to 32 sources. Tap a subscribed publisher to manage its settings.
2. Choose **RSS** in Reading. Tap **Show image** for an available preview. **Inbox settings → Load story images** allows automatic requests to image hosts for the first three items in Reading and Ideas. Open a story to **Discuss** it in an editable chat draft. Under **Reading options**, keep the story in Notebook or file it in a folder.
3. Check **Inbox → Ideas** for suggestions based on open tasks, unfinished recordings and saved stories.
4. Open **Library → Files** to search imported documents and spaces. **Media** shows recordings and local images from up to 100 recent image messages. Tap an image to return to its conversation.

Open **+ → Feeds** and select a source to pause Matches for any feed or enable **Daily on Home**. This optional foreground check contacts the selected feed at most once per 24 hours. Matching uses local words and tags. Composio and MCP imports always start with an explicit request.

**For you** uses recency, publishers and words from saved headlines to rank stories on the phone. **Latest** restores date order. Choosing RSS refreshes stale sources after 30 minutes. **Stay on this device** pauses requests and previews. Use public addresses without tokens or private credentials.

### 6. Build a personal notebook

The [Living Threads guide](living-threads.md) covers pinning, the Linked view, questions, source history, and how to restore an encrypted backup.

1. Type a thought on **Home**, tap **Review knot** and confirm the destination, or share a link or text from Android. When you share an image, review the extracted text before saving it. The reviewed text becomes a knot. Android can also retain a separate private preview when you turn it on.
2. Open **Library → Notebook**. A single row groups notes and saved stories by tags, recurring words, subjects and websites. Tap a group to filter and tap it again to clear. The groups update when you edit or delete items. Adding your own `#tags` is optional.
3. Search across notes, saved stories, general memories and the titles of documents, projects, spaces, open tasks and recordings. Document passage search starts at three characters. Exact matches appear first. Search for `#garden` to match that tag precisely.
4. Tap a note or saved story to see up to three **Related** items and why they match. Follow a link to open its source. In a note you can also edit, delete, or open an HTTPS link. Use **Discuss** or ask about up to five search results to prepare an editable chat draft. General memories can be opened for review but are excluded from these drafts. Project-specific memories stay out of Notebook.
5. **Inbox → Ideas** can bring back one older note per day under **Worth revisiting**. A note at least a week old can return when it connects to an open task, recent note or saved story. After 30 days, a note can return on age alone. Opening a note or tapping **Hide for two weeks** pauses it on this device. This history stays local.
6. Use **Brief me on today** in Ideas for an on-demand AI summary of up to three open tasks and three personalized headlines. The assistant needs an active local or connected model. Cloud requests show a one-time review before sending. The briefing excludes Notebook content.

**Search by meaning** is optional. In **Settings → Data & privacy → Assistant memory → Find related memories**, download the 23 MB English MiniLM pack once. Searching for “vacation in Japan” can then find “Book a flight to Tokyo.” The same pack powers related items without a model picker. It compares the beginnings of notes and saved stories, then recent titles and general memories, up to 256 items in total. Document passages use keyword search. Similarity calculations stay on the phone. Text search, topic groups and word-based connections work without the pack.

Android 0.55.0 stores notes, saved stories and reading copies in SQLite. The previous 150-note, 40-story and 80-copy limits apply to 0.52.1. Notes still have a 4,000-character limit and you can follow 32 feeds. The optional Firebase snapshot format retains its smaller limits. A larger library stays local. Notes enter chat only when you choose them.

## Meet your Thread

Tap the avatar on Home to choose **Loop & Knot**, **Cobalt glass**, **Aurora**, **Pearl silk**, **Sunrise** or **Dusk**. The six looks share a pearl, two eyes and orbiting threads. **Customize → Colors → Shuffle look** stays within that family. Tap the preview to cycle through eight expressions. **Motion** pauses movement. **Customize** opens one group of adjustments at a time. Your existing custom look stays on this device until you change it.

- **On Home**, hold the pearl to focus it. Drag it sideways to dock it left, center or right. On Home, lights represent saved knowledge. Tap a named thread to explore its knots. An amber light means a request needs your attention.
- **In a conversation**, the strands respond to microphone and playback levels. They tighten while Task Thread works, then brighten on success. Warm jagged strands signal a problem. Opening a voice shortcut takes you to Capture and leaves microphone control with you.
- **At rest**, the avatar closes its eyes after 45 seconds of inactivity. Touch the screen to wake it. Large portraits respond to gentle tilt on supported devices. System reduced motion keeps expressions visible while stopping movement and tilt. Small list icons and the Android widget stay still.

[See all eight expressions together](../doc/screenshots/task-thread/loop-knot.png)

<details>
<summary>Watch the avatar move through all eight states</summary>

![Loop and Knot moves through idle, listening, thinking, success, speaking, error, standby and touch focus](../doc/screenshots/task-thread/expressions.gif)

This preview uses Task Thread’s SVG artwork and motion functions with simulated inputs. The app uses React Native SVG and Reanimated on Android and iOS.

</details>

## Make Task Thread work on your phone

- **Settings → Advanced → Device performance** offers Saver, Balanced and Max. Balanced is the default. It checks battery, heat and available memory when loading a model. If Android or iOS interrupts a load, choose that model again in Models to retry with lower memory use. Your custom settings are preserved.
- **Settings → Data & privacy → Assistant memory → Find related memories** downloads an optional 23 MB English MiniLM model. Try saving “Pay the landlord on the first of each month” and asking a local model “When is the rent due?” Open the context inspector to see which note was used. Keyword search still covers all eligible notes. For chat context, meaning-based search considers the 24 most recently updated unpinned memories in scope. You can remove the model from the same screen.
- **Settings → Appearance & voice → Daily briefings on this phone** enables a morning plan at 8 am and an evening recap at 6 pm in your local time. Home shows completed work, open deadlines and what’s due tomorrow. Both work offline.
- **Firebase builds only.** Cloud schedules depend on a separately configured Firebase backend. The two legacy scheduler jobs are paused.

## Sync two Android phones

**Firebase builds only.** These developer checks require an independent Firebase build. Supply your own Android configuration and matching `FIREBASE_PROJECT_ID`. The public GitHub workflows omit project credentials. Leave the APK’s private workspace enabled if you do not run a backend.

1. Use a Firebase-enabled build and sign in to the same account on both phones. On the first phone, open **Settings → Data & privacy → Account & sync → Other sync options → Enable workspace sync**. Review what will be uploaded, then confirm.
2. Tap **Sync now** and check the status before enabling sync on the second phone. Existing content on both devices is included. Use **Sync now** after offline work or wait for the two-minute check while the app is open.
3. If both phones changed the same item, review which version to keep before continuing. Deletions also sync. **Pause sync** leaves existing copies in place.

4. For optional **Sync notebook and feed**, turn it on separately in Workspace sync on each phone. Notes, subscription URLs including search topics, and saved excerpts sync. Avoid URLs containing private tokens. Cached headlines, preview images and generated briefings are excluded. Pausing this option leaves existing copies in place.

Projects, tasks, links, activity, Dots, memories, saved skills, Spaces, chat text, searchable document text and meeting transcripts and summaries can sync. Each category currently supports up to 4 MiB of serialized data. Recordings, original files, tool history, credentials and downloaded models stay local. Firestore data is private to your account and is not end-to-end encrypted.

Use the Firestore and Storage rules in this repository for your own Firebase project. [Review the sync checklist](testing-handoff.md#android-workspace-sync) before broader rollout. Do not add the repository’s public test key as a trusted signing identity.

## Privacy and cloud features

- **Settings → Data & privacy → Stay on this device** pauses content connections. Download local models and speech files before going offline. Cloud chat, connected tools and remote processing use the services you configure.

The following controls require a Firebase-enabled build.

- To stop a cloud schedule, turn it off and confirm the change while online before signing out or switching to device-only mode. Previously enabled schedules run on Firebase independently of the phone.
- Firebase is optional. In cloud mode, **Settings → Data & privacy → Account & sync → Check configuration** reports SDK and endpoint availability. A configuration check does not confirm a successful sync.
- To share a project, sign in and open **Manage & Share**. Use the collaborator’s Firebase UID from their Account tab. A display handle or the link alone does not grant access. Only the owner can publish updates through the project API.

See the [privacy policy draft](legal/privacy-policy.md) and [Firebase and Android test checklist](testing-handoff.md).

## Developer checks

Run from the repository root after [local setup](../BUILD_ON_YOUR_MACHINE.md). The Firebase checks are for contributors working on that optional integration.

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
