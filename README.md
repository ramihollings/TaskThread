# Task Thread

<img src="firebase/hosting/public/demo/avatar.svg" width="120" alt="Task Thread’s Loop and Knot avatar" />

**A private knowledge assistant for Android.** Save a thought, find the source when you need it and turn it into a next step. Task Thread keeps notes, stories, files and tasks together. Agreement review helps you catch missed changes before you sign off.

## Try the private assistant on the source branch

1. Choose **Plan a trip**. The train gets in 75 minutes after check-in closes. Try the earlier train to see how the advice changes. Try **Check a quote** for the same idea with money. Both work offline. Returning users can choose **Home → … → Connect sample notes**.
2. Tap **Start privately** and save two notes on Home. Try “Studio budget is $1,200.” Tap the question about a quote and finish the second note with “1,450.” Thread shows the $250 difference, both notes and a suggested next step. It waits for you to decide.
3. Ask about the studio with **Ask privately**. Open the original or draft a task. With a local model loaded, you can also request an answer with a quotation.
4. **Use that knowledge with another agent.** On Android, select excerpts and flag anything that needs verification. Save a plain JSON copy for an agent you trust. Try the [read-only MCP connector](tools/thread-knowledge/README.md) with the included sample and Node.js. It needs no API key or Firebase account.

[Product spec](spec.md) · [Phone walkthrough](docs/private-knowledge-agent.md) · [Roadmap](ROADMAP.md) · [MIT license](LICENSE)

The **0.51.0 test APK and browser demos** below retain the earlier experience. Agreement tools and sample reviews remain under **Home → …** in development.

## Try the delivery review

[Play the Astra demo](https://task-thread.subdued-ellipse.workers.dev/demo/) · [Check the fence invoice](https://task-thread.subdued-ellipse.workers.dev/demo/field/) · [Watch the 53-second walkthrough](https://task-thread.subdued-ellipse.workers.dev/demo/walkthrough.mp4) · [Check your own brief](https://task-thread.subdued-ellipse.workers.dev/#new) · [Roadmap](#roadmap) · [Explore Android](https://task-thread.subdued-ellipse.workers.dev/android/) · [Get the test APK](#get-task-thread)

A client points at two labels and says, “Actually, use this one instead.” The transcript misses the most important part. **Which one?** Task Thread compares the request with what arrived and lets you replay the moment that matters.

[![Task Thread showing two proposed North Pier labels beside the delivered design. Play the ten-second feedback clip and make your call.](firebase/hosting/public/demo/cover.jpg)](https://task-thread.subdued-ellipse.workers.dev/demo/)

1. **Make your call.** Play [Take A](https://task-thread.subdued-ellipse.workers.dev/demo/#take=A) and choose **Looks right**, **Needs edits** or **Ask first**.
2. **Check the evidence.** Tap **Hear Thread** for a short spoken summary. Open a saved GPT-6.3 Astra finding and tap its timestamp to see what happened.
3. **Change just the gesture.** Try [B](https://task-thread.subdued-ellipse.workers.dev/demo/#take=B) and [C](https://task-thread.subdued-ellipse.workers.dev/demo/#take=C). Review the draft before deciding what to send.

The demo uses synthetic recordings, OpenAI voices and [real saved Astra findings](firebase/hosting/public/demo/replays.json). Playback needs no login, microphone or API key. Marin reads the feedback. Cedar reads separately written summaries. The three controlled examples show how this works and do not measure general accuracy.

### Was that a request or an idea?

“Maybe make that button a bit bigger.” Should that block sign-off? Look for **Requested**, **Suggested** and **Unclear**. Try **Simulate client confirmation** in the extra example. The labels and practice exercise are part of Task Thread. The nine original saved Astra findings are unchanged.

In a private checklist, a tentative change prompts a question instead of a demand. Local hints use English wording and can miss context. On Android, review extracted ideas before adding them to a recap. Use **Client confirmed this** only after checking with the client.

After a web review, **Give feedback** opens a draft in your email app. **Share result** lets a friend make their own call before seeing yours. Only public examples have challenge links. The [demo counter](docs/static-demo.md#completion-counts) records a sample code on completion. Turn off **Anonymous counts** before choosing to skip it for this page visit.

[Download the Android test build](https://task-thread.subdued-ellipse.workers.dev/android/#install) · [Read the roadmap](ROADMAP.md)

[![Two reviewers pick different answers on Take C. The saved findings and separate suggestion exercise are visible below their calls.](doc/screenshots/task-thread/compare-calls.png)](https://task-thread.subdued-ellipse.workers.dev/demo/#take=C)

### A second opinion on a contractor’s bill

[Would you pay $810 on a $660 quote?](https://task-thread.subdued-ellipse.workers.dev/demo/field/) Choose **Compare totals**. The invoice lists ten panels, but the quote covers eight. **Add signed change order** to see why the extra $150 might be correct. Remove the change order to return to the original question. Each version keeps its own editable reply while the example is open.

On Android choose **Home → Try a sample review → Try the fence invoice**. Both versions calculate the prepared example locally. They never submit a payment or contact the contractor.

## What comes with the app

| Where to start | What you can do |
| --- | --- |
| **Home** | Try the North Pier review, check your own brief privately, save a thought, see a priority or start a chat. |
| **Activity** | Review approvals, revisit conversations, follow RSS sources and turn an idea into a next step. |
| **Projects** | Organize tasks, meeting notes, documents and reminders. Browse Files and Media or search your Notebook. |
| **Explore** | Search for Capture, Dots, Memories, Skills, assistant styles, Patterns, Spaces and Routines. Find settings and help here too. |
| **+ and the gear** | Save a quick thought or start a recap from any main tab. Use the gear to set up your OpenAI key, an on-device model or the avatar. |

[See the Android tour](https://task-thread.subdued-ellipse.workers.dev/android/) · [Download the Android guide (PDF)](https://task-thread.subdued-ellipse.workers.dev/android/Task-Thread-0.51.0-guide.pdf) · [Read the feature guide](docs/feature-tour.md) · [Build from source](#build-from-source)

## Roadmap

| Stage | Scope |
| --- | --- |
| **Live in the browser** | Three saved Astra reviews with AI voices, plus the field invoice example. A separate private workspace lets you check your own brief using local text rules. |
| **Android 0.51.0 test build** | Both examples work offline. The Loop & Knot launcher opens the same workspace. The wider app includes projects, capture, chat and personal knowledge tools. |
| **Source branch** | Offline onboarding, note comparisons, private recall, optional on-device answers, Notebook and agent exports, a local MCP connector and optional Notebook and feed sync in configured builds. |
| **Coming soon** | ChatGPT plan sign-in needs approval. Account sync, shared reviews and the cloud Hub need trusted builds and a sustainable hosting arrangement. |
| **Next** | Verify the build on physical phones, compare results on unfamiliar recordings, and test two-device handoffs, conflicts and offline recovery. |
| **Later** | Explore consent-based shared capture, reusable checks and optional spoken reviews of personal work. |

[Full roadmap and release checks](ROADMAP.md) · [Private knowledge specification](docs/private-knowledge-agent.md) · [Agreement specification](spec.md#agreement-review-workflow) · [Walkthrough](#walkthrough)

## Get Task Thread

**Task Thread 0.51.0** · build **4012** · Android 7+ · ARM64 · `com.taskthread.app`

- **Included** — Both examples work offline without a login, microphone or API key. Checklists, private recaps, notes and tasks work without an AI model.
- **Optional setup** — Local chat and transcription need compatible downloads. Personal Astra reviews require your own eligible OpenAI API project and can incur charges. Some tools need a Pro entitlement or add-on.
- **GitHub** distributes the app. **Cloudflare** serves the [static demos](docs/static-demo.md). The standalone APK includes no publisher Firebase configuration or shared OpenAI key.
- **Coming soon** · ChatGPT sign-in, cloud accounts, sync and shared reviews. Existing Firebase users should back up cloud-only work before switching. The standalone APK cannot retrieve it. Scheduled cloud briefings are paused. Daily briefings on your phone still work offline.
- **Test device only** — This APK uses a development signing key. Use sample data. Google Play billing may be unavailable. Back up existing work before updating. If Android reports a signature conflict, preserve your installation and use another test device.

[Download the test ZIP on GitHub](https://github.com/ramihollings/TaskThread/actions/runs/50362676985/artifacts/17258066210) · [Build log](https://github.com/ramihollings/TaskThread/actions/runs/50362676985) · [Source for this APK](https://github.com/ramihollings/TaskThread/commit/90af9aa0fe89467c3f1f5f1d828b50f6d672799b) · [Phone checklist](docs/testing-handoff.md#first-device-check-for-0510)

Sign in to GitHub, download the **taskthread-0.51.0-apk** artifact and unzip it. Run `sha256sum -c SHA256SUMS.txt` before installing `TaskThread-0.51.0.apk`. This artifact expires January 17, 2027. [Earlier releases](https://github.com/ramihollings/TaskThread/releases) predate this walkthrough.

APK SHA-256 · `c4cde52aed5b214ffd0337c6ab841bf320f38e601f078437d9892f27ee802a58`

## Walkthrough

### Check a delivery in the browser

[![A print brief for USD 4,500 and an invoice for USD 4,950 in Task Thread](firebase/hosting/public/cover.png)](https://task-thread.subdued-ellipse.workers.dev/)

1. [Open the print order](https://task-thread.subdued-ellipse.workers.dev/) and choose **Check delivery**. Compare the USD 4,500 request with the USD 4,950 invoice.
2. Choose **Needs a fix** for price. Confirm the other items after checking them. Open **Review decisions** to change a finding. Edit the reply, copy it or save a private text record.
3. Choose **Check another delivery** to compare a revision. Earlier rounds stay in this tab. Save before closing or reloading. The text export omits photos and video.
4. [Use your own brief](https://task-thread.subdued-ellipse.workers.dev/#new). Paste text or import a .txt or .md document. Add a delivery note or photo. With permission, attach an existing MP4 or WebM feedback clip and use **Mark this moment** to timestamp a requirement. Adjust the lines, then choose **Compare checks**. Replay a timestamp while reviewing the delivery.

Local text rules flag possible changes to prices, dates and quantities. Formatting can cause false alerts. Review images, recordings and wording yourself. The browser workspace has no account requirement and sends no review content to a server.

### Try the North Pier review on Android

On a fresh install choose **Start privately**. For upgrades, follow the [0.51.0 phone checklist](docs/testing-handoff.md#first-device-check-for-0510). Open **Home → Try a sample review** or **Projects → Overview → Agreements → Try a sample review**. The clips and label come with the Android build. No login, recording permission or API key is needed.

1. Play ten seconds of feedback or read the transcript with pointer descriptions. Tap the delivered label to enlarge it.
2. Choose **Looks right**, **Needs edits** or **Ask first**. Choose **Hear Thread** to play a short summary. Open a finding under **Saved Astra review** and tap **Replay** to jump to the evidence. **See checklist** switches to the prepared guide. Try all three takes.
3. Edit a sample reply. It stays in memory until you leave the example. **Start my own recap** opens a blank draft.

For your own work, paste the brief on Home and choose **Start recap**. Split it into checks, adjust each line and choose **Check privately**. Compare an optional photo and record what you found. **Save private check** keeps the recap, note and decisions on this device. Choose **Draft follow-up** or **Draft thank-you** to prepare a reply. Use **My agreements → Open device drafts** to revisit your work. A recap can keep the latest check and up to five previous checks. If the terms change, Task Thread shows the earlier findings separately and starts a fresh checklist. See the [agreement guide](docs/agreement-evidence.md) for sharing and the optional AI pilot.

### Review with your own OpenAI account on Android

The app is [open source](LICENSE). You can use its private checks without a subscription or key. For optional paid analysis, use a dedicated OpenAI API project with GPT-6.3 Astra access, file permissions and a spending limit. OpenAI bills the project that owns the key. The public demo plays recordings and never uses your key.

1. Allow external connections, then open **Settings → Assistant settings → ChatGPT & OpenAI**. Paste your personal API key in the OpenAI card. **AI providers** has the same setup and other provider options. ChatGPT sign-in is coming soon. For chat, select the suggested text model or choose another under Manage models. Keep it out of source code and build files.
2. Open **Home → My agreements → New recap**. With blank terms, tap **Review a recording with my OpenAI key**. You can download [Take A](https://task-thread.subdued-ellipse.workers.dev/demo/review-A.mp4) and the [delivered proof](https://task-thread.subdued-ellipse.workers.dev/demo/revision.png) to try the same example. With written terms, use **Check with my OpenAI key** and select an image.
3. Check your permissions and confirm the charge. Replay each cited moment. Choose which terms to keep. The app never approves or sends the result on your behalf.

The [personal review guide](docs/agreement-evidence.md#use-your-own-openai-key-on-android) covers media limits and key removal. The direct route needs no Firebase account. **Stay on this device** disables connected reviews.

### Try the North Pier review in your browser

A client points to a coffee label and changes their mind. Play the clip, decide whether the revised design matches and replay the moment that explains the answer. Switch takes to see how the same words can lead to a correction, an approval or a question.

We ran GPT-6.3 Astra on each recording with the same proof and no answer key. The [interactive demo](https://task-thread.subdued-ellipse.workers.dev/demo/) compares your call with the [saved findings](firebase/hosting/public/demo/replays.json). Tap a time to replay the evidence. Expand a finding to see what Astra saw in the proof and what it suggests doing next.

| Recording | What changed | Astra’s finding |
| --- | --- | --- |
| [Take A](https://task-thread.subdued-ellipse.workers.dev/demo/#take=A) | The pointer moves from the sun to the moon. | The designer kept the wrong symbol. |
| [Take B](https://task-thread.subdued-ellipse.workers.dev/demo/#take=B) | The pointer moves from the moon to the sun. | The symbol and both text edits match. |
| [Take C](https://task-thread.subdued-ellipse.workers.dev/demo/#take=C) | The pointer stays between the designs. | Ask the client to confirm the symbol. |

These are three synthetic examples with identical narration. Playback requires no account, upload or live model request. The sample checklist and reply drafts are written separately. [How the demo works](docs/agreement-evidence.md#saved-astra-reviews-for-product-hunt).

Your practice notes stay in the tab until refresh. **Share demo** links to the selected take. **Share result** includes your choice as well. Choose **Open this example as a checklist** to edit the sample notes and replay marked moments beside the delivery.

Run `firebase emulators:start --only hosting --project demo-taskthread` from the repository root, then open [the local demo](http://127.0.0.1:5000/demo/). Serve the directory over HTTP so the browser can load its media. The demo is separate from [private agreement reviews](docs/agreement-evidence.md).

### Find your way around Android

[![Android app guide covering Home, Activity, Projects and Explore for a North Pier revision.](doc/screenshots/task-thread/android-0.51.0.png)](https://task-thread.subdued-ellipse.workers.dev/android/)

Use **Home**, **Activity**, **Projects** and **Explore** at the bottom of the phone or in the side rail on wider screens. Search Explore for a feature by name. Your recent chats are under the history icon. The gear opens Settings.

### 1. Start on Home

Write two lines on Home, for example “Use the blue label” and “Ship by Friday”. Tap **Start recap** and choose **Check privately**. To return to saved checks, open **My agreements → Open device drafts**. Use **Chat** for a question. Opening a draft does not send it.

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

### 5. Follow a story and turn it into a next step

1. Open **Activity → Feed** on Android. Choose a publisher, enter a topic for Google News, or paste a public HTTPS RSS or Atom feed URL. Use **Sources** to change your list. Choose up to ten sources.
2. Tap **Show image** when a publisher supplies a preview. To request available images for the first three stories automatically, enable **Load story images** during setup or in **Sources**. This applies to Feed and Ideas on this phone. Image hosts receive requests. **Save** keeps the excerpt offline. **Discuss** opens an editable draft with the headline, excerpt and link.
3. Check **Activity → Ideas** for suggestions based on open tasks, unfinished recordings and saved stories. Approvals stay visible across Activity.
4. Open **Projects → Files** to search imported documents and spaces. **Media** shows recordings and local images from up to 100 recent image messages. Tap an image to return to its conversation.

**For you** uses recency, publishers and words from saved headlines to rank stories on the phone. **Latest** restores date order. Opening Feed refreshes stale sources after 30 minutes. **Stay on this device** pauses requests and previews. Use public addresses without tokens or private credentials.

### 6. Build a personal notebook

![Illustration of automatic Notebook groups, a note connected to a memory and task, and an older note suggested in Ideas.](doc/screenshots/task-thread/notebook.png)

1. Type a thought on **Home** and tap **Save note** (**… → Save to Notebook** in 0.51.0), or share a link or text from Android. When you share an image, review the extracted text before saving it. Only the reviewed text goes into Notebook.
2. Open **Projects → Notebook**. A single row groups notes and saved stories by tags, recurring words, subjects and websites. Tap a group to filter and tap it again to clear. The groups update when you edit or delete items. Adding your own `#tags` is optional.
3. Search across notes, saved stories, general memories and the titles of documents, projects, spaces, open tasks and recordings. Document passage search starts at three characters. Exact matches appear first. Search for `#garden` to match that tag precisely.
4. Tap a note or saved story to see up to three **Related** items and why they match. Follow a link to open its source. In a note you can also edit, delete, or open an HTTPS link. Use **Discuss** or ask about up to five search results to prepare an editable chat draft. General memories can be opened for review but are excluded from these drafts. Project-specific memories stay out of Notebook.
5. **Activity → Ideas** can bring back one older note per day under **Worth revisiting**. A note at least a week old can return when it connects to an open task, recent note or saved story. After 30 days, a note can return on age alone. Opening a note or tapping **Hide for two weeks** pauses it on this device. This history stays local.
6. Use **Brief me on today** in Ideas for an on-demand AI summary of up to three open tasks and three personalized headlines. The assistant needs an active local or connected model. Cloud requests show a one-time review before sending. The briefing excludes Notebook content.

**Search by meaning** is optional. In **Settings → Assistant memory → Find related memories**, download the 23 MB English MiniLM pack once. Searching for “vacation in Japan” can then find “Book a flight to Tokyo.” The same pack powers related items without a model picker. It compares the beginnings of notes and saved stories, then recent titles and general memories, up to 256 items in total. Document passages use keyword search. Similarity calculations stay on the phone. Text search, topic groups and word-based connections work without the pack.

Notebook supports up to 150 notes of 4,000 characters each, ten subscriptions and 40 saved story excerpts, subject to a shared local storage limit. These are separate from assistant memories. Notes are only included in chat when you choose them.

## Meet your Thread

Tap the avatar on Home to choose **Loop & Knot**, **Cobalt glass**, **Aurora**, **Pearl silk**, **Sunrise** or **Dusk**. The six looks share a pearl, two eyes and orbiting threads. **Shuffle** stays within that family. Tap the preview to cycle through eight expressions. **Advanced** keeps the individual controls. Your existing custom look stays on this device until you change it.

- **On Home**, hold the pearl to focus it. Drag it sideways to dock it left, center or right. Small lights represent open tasks and saved thoughts. An amber light means a request needs your attention.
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
