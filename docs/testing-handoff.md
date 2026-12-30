# Test the Task Thread Android app

## First device check for 0.55.0

[Install and verify](../README.md#get-task-thread) · [Build 4017 workflow](https://github.com/ramihollings/TaskThread/actions/runs/52641171542) · [Source](https://github.com/ramihollings/TaskThread/tree/b27477306f0a1f6e4f9f1c19e9d641cd545c17f9)

Use fictional data with this publicly test-signed APK. Back up 0.54.0 before updating. On Android 8+, its export is under **Library → Notebook → Encrypted backup** with filters cleared. Keep a separate copy of original files. Install 0.55.0 in place and check for your saved knots, feed settings and model choices. If Android reports a signing conflict, keep your earlier installation.

### Checks completed before phone testing

- The full JavaScript suite passed in a single process, with 6,403 tests across 523 suites. TypeScript checks passed. Eight Connect Link service tests used simulated provider responses. Real provider sign-in and revocation still need the device checks below.
- Two JVM clients using the Android sync code exchanged encrypted fictional notes through a live Cloudflare test Worker. A stale edit was rejected, and a simultaneous save produced one success and one conflict. A fresh notebook accepted the new credential and rejected the retired one. The maximum 4 MiB round trip was checked locally with the [Worker simulator](../tools/thread-sync/README.md#test-locally).
- These checks leave the Android installation, browser handoff, device key storage and the full sync screens to test on hardware.

### Personal cloud

1. Follow [Pair two phones](personal-cloud.md#pair-two-phones) with an empty test folder and a different app password and encryption phrase. Try one saved story and one subscription in addition to the note. Confirm that pins, previews, private questions and unread stories stay local.
2. Pause sync on both phones. Make separate changes to the same note. Resume and sync phone A, then phone B. Read both versions on B before choosing. Keep a second note changed only on A and check that it survives either choice.
3. Try **Stay on this device**, an incorrect passphrase on a spare installation, and an offline edit. A rejected sign-in or decryption should pause automatic attempts. Check that a verified backup can be opened while the library has content. Disconnect before restoring into an empty installation.

### Connected sources

1. In **+ → Connections → GitHub, Drive or Notion**, try **My project** with a dedicated Composio test project, or use an invitation from a [private service](../tools/thread-connect/README.md). Never put credentials in bug reports.
2. Cancel browser consent once. Confirm that an inactive account cannot read results. Finish the flow and check the permissions. Import one test result, edit its text and save a knot. Reopen it offline after disconnecting.
3. With two operator invitations, verify that each sees only its own accounts. Revoke one. Check that the other still works. Check provider usage before and after each test. A personal project and an invitation use separate account lists.

### Navigation and backup

1. Open **More**. Check Settings, Memories and Tools. Search for *avatar*, *voice*, *backup*, *OpenAI* and *mail*. Each should go to the same destination as its regular entry point. Try both the in-app back button and Android Back.
2. Confirm that opening Settings requires no model loading or provider setup. Open Assistant settings with content connections paused, then allowed. Test with a fictional key and cancel. Switch away and verify that no unsaved key reappears.
3. In **Your avatar**, cycle expressions with Motion off. Switch looks. Try the system reduced motion setting, large text and TalkBack. Change a single custom setting, close, then reopen from Chat.
4. On Android 8+, use **Settings → Data & privacy → Back up & restore** with sample notes. Export to a phone folder, cancel another export, then check the first file. Checking must not replace the library. Use an empty installation for a confirmed restore. If using your own cloud folder, check upload status in that provider and open the file on a second device.
5. Test the standalone build without sign-in. In an independently configured Firebase build, verify local-only controls, account switching and **Sync only Notebook and feed**. **Other sync options** should disclose broader sync only on request.

The isolated Firestore check runs with two simulated Android clients using the app's sync code, a local emulator and synthetic data. Run `npm run test:sync` in `firebase/rules-tests` with its dependencies installed, the Firebase CLI on the path and a supported Java runtime. Check the real Android bridge and App Check separately on device.

## First device check for 0.54.0

[Previous APK](https://github.com/ramihollings/TaskThread/releases/tag/v0.54.0) · [Run locally](../BUILD_ON_YOUR_MACHINE.md) · [Feature guide](feature-tour.md)

Use an Android 7+ ARM64 test phone and fictional content. Build **4016** targets `com.taskthread.app`. The development signing key is public. Confirm the source and checksum before installing. Keep a separate copy of important work and original files. [Encrypted Notebook backup](living-threads.md#backup-and-recovery) is available on Android 8+ and covers only part of the workspace.

The checks below are a test plan. Mark them passed only after observing the behavior on hardware.

1. **Update in place.** Install over 0.53.0 with the phone offline. Stop if Android reports a signing conflict. Keep the previous installation intact. Compare notes, offline articles and saved stories before and after restarting. If upgrading from 0.52.1, also check the storage migration below.
2. **Save offline.** Start without an account or model. On Home enter *Ravens recognize familiar faces #birds #memory*. Review, cancel once and confirm the draft survives. Save once. Check which matching topics light up. Confirm that reduced motion keeps a static highlight. Open each topic and follow the line of knots to the same source. Choose **Your knowledge → Linked** and check that one shared note appears once and a note with only one tag stays out.
3. **Arrange Home.** Create five distinct topics. Open **Your knowledge**, choose a topic and tap **Pin**. Fill all four places. Tap **Pin** on the fifth and cancel, then try again and choose a replacement. Save another thought, restart and check the pinned topics. Unpin one and verify that the original note remains in Notebook.
4. **Read and clip.** Open a multi-passage item from **Inbox → Reading**. Try **Focus here** on a later passage. Move backward and forward, adjust size and spacing, and cancel a clip. Reopen the review and save one passage to a thread. Verify the exact text and source. Confirm the full reader remains usable with a short item.
5. **Check accessibility.** Try both themes, TalkBack, large type and narrow and wide windows. Verify that all four topics, the dock, the keyboard and settings headings remain usable. Confirm just one set of controls appears, the active tab is announced, and opening **+ → Voice** waits for consent before recording.
6. **Check boundaries.** On the standalone installation, search privately, cancel an agent export, then open a reviewed export locally. Check that only selected passages are present and a later edit in Notebook does not change the earlier file. No paid model request, live mailbox or shared backend is needed for these checks.

Record the device, Android version, app version, screen settings, test steps, expected behavior and observed result. Use sample material for any image or recording and remove identifiers before sharing. [Report a security issue privately](../SECURITY.md).

## Archived device checks

The remaining entries describe previous builds and experiments. Some linked artifacts may have expired. Use the [current installation instructions](../README.md#get-task-thread) for the latest test build.

## First device check for 0.53.0

[Build 4015 source and original checksum](https://github.com/ramihollings/TaskThread/blob/aba68f1543e761dcc75c1a4020fea80d6add7e45/README.md#get-task-thread) · [Workflow run](https://github.com/ramihollings/TaskThread/actions/runs/52336742981) · [App source](https://github.com/ramihollings/TaskThread/commit/0bf57bb8b91b5c6f537bc3c443121fbbdae45b06)

### Verified for this build

- Android 7+, ARM64, package `com.taskthread.app`. The APK checksum and signature verified. The development certificate matches 0.52.1 (4014). Its SHA-256 fingerprint is `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. Use sample data because the test key is public.
- Package inspection found all 12 expected native libraries, five DSP assets and both Hexagon backend symbols. Actual acceleration depends on hardware and drivers.
- TypeScript, changed-file lint and the app and E2E markup checks passed. The full Jest run passed 6,342 tests across 516 suites with 310 snapshots. Jest stopped one worker during teardown. A rerun of 285 tests in 38 affected suites with open-handle detection reported no open handles.
- The archive round trip, wrong passphrase, damaged file and desktop SQLite tests passed. The 10,000-record lookup checks measure SQL only. Phone performance remains unmeasured.

### First upgrade from 0.52.1

1. Use sample data and keep separate copies of anything important. Install the update over 0.52.1. If Android reports a signing conflict, stop and leave the old installation intact.
2. Start offline. Compare notes, saved stories, reading marks and offline copies with the old library. Close and reopen the app and check again.
3. Follow a question in a thread. Use **Your knowledge → Following** to find it. Check the message with no feeds, muted feeds and a matching story. Open **Compare sources** and check that **Timeline** can undo a replacement.
4. Share a sample screenshot with the preview off, then another with the preview on. Search for a word, open its highlight and check that deleting the knot removes its saved preview.
5. On Android 8+, create an [encrypted backup](living-threads.md#backup-and-recovery). Check the count on a separate empty test installation. A wrong passphrase must leave the library unchanged. Do not clear the source device to test restore.

### Still to verify on hardware

- [ ] Back up work first. Install on a test phone, confirm 0.53.0 and try both themes, large text, TalkBack and reduced motion. Check that the dock clears system gestures and the keyboard.
- [ ] In airplane mode save a thought tagged #birds and #memory. Open it from both threads, edit once and verify both views after restarting. Try **Ask privately**.
- [ ] Leave an unsent Home draft. Switch tabs and reselect Home. Check the draft survives. Open each **+** choice, then cancel. Voice should wait for an explicit recording action.
- [ ] Share a link from Android and import a text PDF. Check the preview, cancel once, then save only a selected passage. Check the source in **Library → Notebook**.
- [ ] With network access enabled, follow a public feed. Check image permissions, Reading options, folders and offline reading. Confirm Ideas and Today share one approval queue.
- [ ] Use a disposable IMAP account. Check previews, blocked remote images and reply handoff. Confirm the server mailbox stays unchanged and previews clear when disconnected.
- [ ] Check provider setup under **More → Settings → Assistant settings**. On supported hardware compare a local response with CPU fallback and record the phone, backend and timings.
- [ ] Export a sample selection. Confirm the MCP companion can find only approved excerpts. Keep real credentials and private messages out of bug reports.

## Historical device check for 0.51.0

[Build 4012 on GitHub](https://github.com/ramihollings/TaskThread/actions/runs/50362676985) · Android 7+ · ARM64 · test signing key. The [test ZIP](https://github.com/ramihollings/TaskThread/actions/runs/50362676985/artifacts/17258066210) contains one APK and its checksum. APK SHA-256 · `c4cde52aed5b214ffd0337c6ab841bf320f38e601f078437d9892f27ee802a58`. Verify before installing. Use sample data on a test device. The signing certificate matches 0.50.0.

1. **Check the version.** Back up local files and any cloud-only work before upgrading. Confirm the Loop & Knot avatar appears on the launcher in standard, round and themed modes. Find App Info in Settings and confirm 0.51.0 (4012). If upgrading, check that existing work and avatar settings remain available.
2. **Follow a thread.** Try the sample offline, then start your own recap with “Use the moon” and “Keep North Pier”. Record a mismatch, save it, reopen My agreements → Open device drafts and draft a follow-up. No practice text should appear in your private draft.
3. **Check navigation.** Open all four tabs in both themes. Search Explore for “notebook”, “RSS”, “voice”, “skills” and “sync”. Open each result twice, including after switching the destination tab. Use Back and confirm the gear and + work. Repeat with larger text and TalkBack.
4. **Check the second demo.** Choose Try the fence invoice → Compare totals. Verify that $150 needs approval. Edit the question, add the signed change order and check the updated finding. Remove the change and confirm the question is intact. A new recap must be blank.
5. **Check account boundaries.** Open Assistant settings → ChatGPT & OpenAI. ChatGPT should say Coming soon. The OpenAI key card must appear before Grok. Confirm an eligible text model is offered after discovery. Use only a disposable test key. Turn on Stay on this device and verify cloud use pauses. In Account & sync, verify the Coming soon notice. The standalone APK should make no Firebase requests even when upgrading from a linked build.
6. **Check the opt-in boundary.** Settings → AI providers is separate from Firebase. A personal Astra check should request consent before sending files or incurring charges. Cancel there for a free smoke test. The sample never needs a provider key.

### Suggestions and confirmation

1. Open the offline North Pier sample. Take C should show **Unclear** for the design. Toggle the separate logo example from **Suggested** to **Requested** and back. Replay the citation and confirm its source stays unchanged.
2. Paste “Maybe make that button a bit bigger” and “Keep the original price” on separate lines. Mark both as discrepancies. Check that the draft asks about the first and requests a revision for the second.
3. For a permitted personal recording, check that **Suggested** is excluded from the proposed recap until you choose **Client confirmed this**. Choose **Treat as a suggestion** to undo. Verify **Unclear** needs clarification. Changing a label should never start another API call. Skip this paid test without an eligible project and permission.

### Recorded voice and evidence checks

Use **Home → Try a sample review** with the device offline. The bundled clips and spoken summaries require no account, API key or microphone permission.

1. **Hear the feedback.** Choose Take A, play the clip and dismiss the player. Confirm the voice says “Actually, use this one instead” as the pointer changes direction. With sound off, check that **Transcript** describes both positions.
2. **Make a call.** Choose **Needs edits**, tap **Hear Thread** and watch the avatar while the summary plays. Tap **Stop voice** and confirm it stops immediately. Try it again and let it finish. The control should return to **Hear Thread**.
3. **Interrupt the summary.** Start it again, open a finding and tap Replay. Only the client clip should play. Repeat while switching takes, opening the reply draft, returning to Home or locking the device. The old summary must stay silent.
4. **Check the other two outcomes.** B should describe the match. C should ask for clarification. With audio unavailable, the findings and draft should still work. Check that the sample never writes a note into a real agreement.

[Try the web version](https://task-thread.subdued-ellipse.workers.dev/demo/) for comparison. Compare all nine saved findings, their replay positions and the separate checklist.

## Previous build checks

The remaining versioned sections describe earlier APKs. Follow the first checklist on this page for current menus.

### First device check for 0.48.1

[Build 4009 on GitHub](https://github.com/ramihollings/TaskThread/actions/runs/50221485144) · ARM64 test build. Checksum for `TaskThread-0.48.1.apk` is `55b0e5e26ddf1563597248f871ccc5f40a20bafefe093411150c0e5c7cbc7bdc` (SHA-256). Verify the download before installing. The signing certificate matches build 4008. The test signing key is public in this repository. Only use a verified artifact on a test device and avoid installing updates from other sources.

1. **Check offline first.** Run the [0.48.0 checks](#first-device-check-for-0480) below. With **Stay on this device** enabled, personal review actions should be hidden. The original private checklist should still work.
2. **Check consent without paying.** If testing cloud features, use a restricted, disposable key from your own OpenAI project with a low hard limit, models read, Responses, file upload and deletion, and Astra access. Keep the launch key separate. Allow connections and add your key in **Settings → Connected accounts → OpenAI**. Download [Take A](https://task-thread-e8aad.web.app/demo/review-A.mp4) and [the proof](https://task-thread-e8aad.web.app/demo/revision.png). Go to **Home → My agreements → New recap → Review a recording with my OpenAI key**. Select both files. Close the review before confirming. Check that no analysis ran.
3. **Optional paid check.** Repeat step 2 and tap **I have permission · Bill my OpenAI account** once. The pointer moves to the moon, while the proof has the sun. Verify the actual suggestion and play its citation. Report wrong conclusions as well as errors. A cancellation after sending may still cost money. Check OpenAI usage before retrying.
4. **Check written terms.** Type a requirement in a new recap. **Check with my OpenAI key** should require an image and let you skip the clip. **Check privately** should still work without any upload or charge.
5. Disconnect the key in Settings, revoke it at OpenAI and reopen the recap. The personal review action should disappear. Avoid sharing keys or real client data in bug reports.

## First device check for 0.48.0

[Build 4008 on GitHub](https://github.com/ramihollings/TaskThread/actions/runs/50180421654) · ARM64 Android 7 or newer. The APK and 0.47.0 test build share a signing certificate. Use the Android update prompt to preserve drafts. If installation fails, keep the old app installed and record the error.

APK SHA-256 is `b9e189ca596b48f3f4bbc460361558d481c39cad192d1e751fac3b8a921b8815`.

1. **Check the update.** On upgrade, verify that a saved draft and your working local model remain available. **Start privately** appears on a new install. Home should offer **My agreements** and access to a sample review.
2. **Go offline.** On Home, paste “Print 500 copies. Deliver by January 15. Keep the total at $4,500.” Tap **Start recap**. Check the year and currency prompts, split and undo. Set January 15, 2027 and USD 4,500 before continuing.
3. **Test a real mismatch.** Tap **Check privately**. In **Delivery and evidence**, enter “500 copies. January 15, 2027. Invoice USD 4,950. Private note XYZ.” Look for a price hint. Mark the first two terms **Matched** and the last **Discrepancy**. Save.
4. **Test privacy.** Reopen the check from Home or **My agreements → Open device drafts**. Choose **Draft follow-up**. Confirm the reply omits XYZ and the matched terms. Edit, open the share sheet and cancel. Nothing should send automatically.
5. **Try a revision.** Edit the private check, correct the total and mark everything matched. Save, reopen and inspect **Previous checks**. Confirm **Draft thank-you** is available. Use a different profile to check draft isolation.
6. **Try video.** In the sample review, play each take. A needs edits, B matches and C needs clarification. Check captions, timestamp replay and the delivered image. In the [browser](https://task-thread-e8aad.web.app/#new), try a clip you have permission to use. Mark a moment, type a requirement and replay it beside the delivery.
7. **Check connection and sync separately.** Use the account, guest review and two-device tests below with sample data. Private checks are device-only. The Firebase analysis pilot requires separate enrollment.

Report the phone model, Android version, fresh install or upgrade, and the first step that behaved differently. Omit private notes, login codes and keys.

## First device check for 0.47.0

This build targets ARM64 Android phones and uses a development signing key. Use sample data. If Android reports a signature conflict, keep your existing app and use a separate test device. Uninstalling can erase private drafts.

1. **Try it offline.** In airplane mode open **Projects → Overview → Agreements → Try a sample review**. Play Take A and choose **Needs edits**. Tap **0:03** to check the pointer. Take B matches. Take C needs a question. Tapping an answer never sends a message. On Android 7 the player may seek back to the beginning.
2. **Check your own work.** Tap **Start my own recap**. Enter two terms on separate lines. Tap **Check privately**, enter a note and choose a finding for each line. Save, reopen the device draft and confirm that both decisions survived. Drafts belong to the current profile.
3. **Check your account.** Go online. If you choose to use cloud features, turn off **Stay on this device** in Settings. Open **Projects → Library → Account** and sign in. Under **Connection details**, tap **Test shared reviews**. This checks your sign-in and Firebase App Check without sending an agreement or turning on sync.
4. **Try sharing.** If verification succeeds, create a recap under the signed-in profile and preview it. Use a second browser for the review link and provide its temporary code separately. Suggest a change. Confirm the same wording on the phone, then check a delivery. Verify the result in the guest browser and revoke access.
5. **Test sync separately.** On two test devices signed in to the same account, open **Projects → Library → Account → Workspace sync**. Read the data disclosure before enabling sync. Add a test task on one device and choose **Sync now** on both. Edit the task on the second device and sync in reverse. Original files and private agreement checks stay local.

If device verification fails, check the connection and Google Play services. An APK installed outside Google Play may not meet Play Integrity requirements. Private checks and the [browser demo](https://task-thread-e8aad.web.app/demo/) still work. Keep Firebase protections enabled. The optional AI pilot requires separate authorization. Never paste a provider key into a review.

## Changes after 0.47.0

The following checks require a build from the updated source. The 0.47.0 APK has the previous Home and menus.

- [ ] Write “Print the blue label” and “Ship by Friday” on separate lines on Home. Choose **Start recap**. Check that both terms are present, save a private check and find it under **My agreements** after restarting. Try **+ → Start recap** for a blank draft.
- [ ] In **Settings → Assistant settings**, use **Browse Hugging Face** to search for a small GGUF. Quickly change the search and verify the results match the last query. **Device picks → Enable catalog updates** should ask first. Refresh, disable updates and check that the original downloaded model still replies offline.
- [ ] On Home, tap the avatar, try each style and shuffle. Check the same face appears in chat. Reopen the app to confirm the style persists. Try pausing motion before shuffling.
- [ ] In **Activity → Feed**, choose an image-bearing feed such as Space. Try **Show image** and save the story. Check **Ideas**, then enable **Sources → Load story images**. Expect previews only where the publisher supplies an image. Turn on **Stay on this device** and confirm the saved excerpt remains readable without image requests.
- [ ] Search Settings for “context” while **More settings** is closed. Clear the search, expand **More settings** and check that your changes are still present.

## Install a test build

Open [Build Android test APK](https://github.com/ramihollings/TaskThread/actions/workflows/build-test-apks.yml). Choose a successful run for the branch you are testing and download its artifact. The workflow packages a single `com.taskthread.app` APK with embedded Hermes bytecode, verifies its signature and generates a SHA-256 checksum. It uses the repository test key. Leave the release tag blank to preserve an artifact without publishing a release.

After unzipping the artifact, verify it with `sha256sum -c SHA256SUMS.txt`. Use the [walkthrough](../README.md#walkthrough) for a smoke test.

- [ ] Tap the Home avatar. Try Greet, Glance and Spin. Change the weave, reopen the app, then reset and verify the original appearance returns.
- [ ] Add a dated task, a Dot and a recording. Check the Home suggestion and Activity, then dismiss the suggestion and confirm the original data remains.
- [ ] Open Quick actions using both + and a long press on Home. Check that Back closes one sheet at a time and background controls cannot receive screen-reader focus.

## On-device checks

- [ ] Add Quick capture to the Android launcher. Try all four targets before and after onboarding and on a cold start. Verify that tapping Voice leaves the microphone off.
- [ ] Type “Call Sam tomorrow at 3 pm” on Home and review the draft. Save without Calendar, then try the Calendar option. Cancel the event and confirm the local task remains. Verify the time in the task editor.
- [ ] In airplane mode, share a PNG screenshot into an existing draft. Read, correct and open the text. Confirm the earlier draft survives. Repeat with a JPEG and WebP, save a TXT document, create a task and check that a rejected oversized image leaves no permanent copy.
- [ ] Test Talk to Thread in a quiet room and with background noise. Confirm explicit opt-in, manual review by default, no microphone restart during playback, cancellation on background and the six-turn limit. Compare both Precision packs on a low-memory phone.
- [ ] Type `[[` to link two memories. Check links in both directions, duplicate titles and project boundaries. Enable local briefings and check Home at 8 am and 6 pm with the network off. Dismiss a suggestion, restart and check again tomorrow.

- [ ] Load a local model on battery power and again with system power saving on. Check the active settings in On-device workspace. Try Saver and Max after unloading, then confirm the custom values are intact.
- [ ] End a test process during a model load. After reopening, check that Task Thread waits for a manual retry and reports the reduced settings. If Android has a pending Crashlytics report, verify that device-only mode allows deletion and blocks sending.
- [ ] Download MiniLM from Assistant memory. In airplane mode, save a note about paying the landlord, then ask when rent is due. Check the source, edit the note and repeat. Check project boundaries and remove the download. Confirm that keyword search still works.

### Notebook and Ideas

- [ ] Save “Water the basil #garden” from Home and “Sow tomatoes #garden” from a share. Filter by the tag in Projects → Notebook. Open one note, follow the other under Related, and edit the tag. Verify the original group count changes.
- [ ] With MiniLM installed, save “Book a flight to Tokyo”. Search for “vacation in Japan” in airplane mode. Change the query while results load. Check that a late result cannot replace newer matches. Remove the pack and check that searching for “Tokyo” still works.
- [ ] Save a general memory and a project-only memory with the same keyword. Only the general memory should appear in Notebook. Check the editable draft from a multi-item search. Neither memory should be copied into that draft.
- [ ] On a test workspace with a note older than seven days, create an open task sharing a distinctive term with it. From Activity → Ideas open the suggestion and verify the matching note opens directly. Verify that the same suggestion stays hidden after restart and another one does not replace it that day.

## Firebase checks

- [ ] With the latest rules, use two Android phones signed into one test account. Open the draft on each phone. Save on phone A and try saving the stale copy on B. Check that B must reload, then append the new text to its own draft. Clear the cloud text and confirm local copies remain. Switch accounts and turn on device-only mode to check isolation.

For independent builds only, supply your own `android/app/google-services.json`, set the matching `FIREBASE_PROJECT_ID` in the ignored app `.env`, and leave `STANDALONE_APK=false`. Set `FIREBASE_HOSTING_ORIGIN` for your own hosted endpoints. Both GitHub Android workflows deliberately leave Firebase out. The checks below require a separately configured build. Do not use the public development signing certificate for trusted access.

- [ ] In a test project, enable email/password authentication and configure App Check for the actual app and signing key. A test-signed release APK may fail Play Integrity. Never disable production checks to test it.
- [ ] Open Settings → Data & privacy → Account & sync in cloud mode. Verify that a failed login or sign-out preserves the previous account state. Confirm that a rejected project write does not produce a new invite.
- [ ] Share a project with another test account’s Firebase UID. Verify that only its owner and listed members can read the snapshot and only its owner can sync it. A signed-out visitor should see the sign-in prompt. Test an unrelated account too.
- [ ] Run the [local checks](../README.md#build-from-source). Server writes, live generation and callable functions require App Check by default. An emulator-only opt-out requires both `FUNCTIONS_EMULATOR=true` and `ENFORCE_APP_CHECK=false`. Keep the proxy trust configuration aligned with the actual hosting environment.

### Scheduled check-ins

Use a test project with the updated rules, composite index for `wakes` on `id`, `enabled`, `nextRunAt`, and both scheduled functions. Wait for the index to become ready. The functions check due schedules every five minutes. Overnight review requires Gemini credentials on the server. Keep secrets out of the app.

- [ ] Run `npm --prefix firebase/functions run test:wakes` for the Firestore emulator test. It runs the real scheduled handlers on synthetic accounts, including concurrent claims and a disabled schedule.
- [ ] Sign in on two test phones. Enable Morning briefing and Evening briefing on one, then refresh on the other. Confirm that the timing signal syncs and each phone shows its own open tasks. Switch it off and confirm the change before disconnecting.
- [ ] Opt in to Overnight review using synthetic cloud notes. Confirm that the latest summary is private, appears in Settings → Account & sync → Assistant and leaves handwritten core memory untouched. Repeat with no notes and without a server key.

## Build and launch prerequisites

1. Supply the existing upload keystore path, alias, passwords, expected certificate SHA-256, and next Play version code through secure release settings. Never put signing passwords into app `.env` or chat. Use the same signing identity required for upgrades; do not generate a replacement blindly.
2. Follow [Android release validation](android-release-validation.md) to prepare the pinned bundletool digest and run the manual workflow. A real prod AAB and APK must pass both verifiers before being called release-ready. Debug/E2E variants remain development paths and are not store submissions. No TLS or checksum verification was bypassed to restore dependency access.
3. Before store submission, confirm the published legal URLs and configure a real report receiver using [reporting receiver](legal/reporting-receiver.md). A working mailbox is not a report API. The policy HTML at `docs/legal/privacy-policy.html` is a draft for your future mr.technology page, not an already published policy.
4. Choose, implement and validate [AI-content safeguards](ai-safety-release-gap.md); the on-device/service preference question is pending. Configure the existing products/offers/test accounts in Play Console and complete the current policy declarations and account-specific testing requirements. [play-submission-requirements.md](play-submission-requirements.md) records the official-policy recheck. No Play upload, rollout or website publication has been performed.
5. Repeat the [dependency checks](dependency-advisory-review.md) on the release commit. Review GitHub alerts and native SDK, Maven and iOS pod dependencies separately.

## Your hands-on checklist

Record the device model, Android version, version code and install or upgrade path. Try a narrow screen with large text, a tablet, TalkBack and reduced motion. Test standalone APKs with Metro stopped. Use a disposable device or profile if the installed signing identity differs.

- [ ] **Upgrade and navigation:** first install, existing-data upgrade and relaunch preserve conversations, memories, settings, credentials and avatar choices. Open all five destinations; check phone tabs, tablet rail, Back and retained chat/deep links. Resume, pin/unpin, rename, export, select and bulk-manage history. During Auto model preparation, reset/switch controls explain their temporary busy state; once generation is settled, browsing remains available and replies stay with the correct conversation.
- [ ] **Whole-app layouts:** exercise chat/composer/messages, video, assistant creation/editing, Patterns, model search/download/tuning, Benchmark, Spaces, Memories, Routines/edit/record/disclosure, connections, Settings, Help/About, onboarding/tutorial, paywalls, reports and overlays. Check actual actions plus empty/loading/error states in light and dark mode. Replay the intro from App Info → Show intro again.
- [ ] **Small screens and accessibility:** use a narrow screen, landscape, large system text, TalkBack and RTL. Titles, cards and controls should wrap/scroll; keyboard, tabs, download shelf and safe areas must not cover required actions. Check source-result cards and generated preview/code/copy/fullscreen controls too.
- [ ] **Identity:** check launcher normal/round/themed masks, Play artwork and in-app logos for uncropped knots. Existing assistant records with old thumbnail URLs should show the shared knot without losing their saved instructions or export data.
- [ ] **Avatar controls and propagation:** try presets, palettes, all materials/constructions, density/strand-weight extremes, every weave/shape, depth, halo, speed and energy. Preview idle/listening/thinking/speaking; check clipping and state transitions. Change/reset an appearance and verify other mounted avatars update, then relaunch. Check save errors, speed zero, background/resume and reduced motion; observe responsiveness during inference/speech without assuming a frame rate.
- [ ] **Models and downloads:** install a local model and chat offline. Exercise public/authenticated downloads, interruption, retry/cancel and process restart. The activity shelf must show the correct item and keep stop/dismiss/details reachable without covering the composer, including onboarding/replay. Inspect Logcat for secret leakage; test legacy-token reauthorization and invalidated keys with a disposable account.
- [ ] **Catalog and offline workspace:** compare onboarding and Device picks recommendations on low/high-memory devices. Try a cancelled or checksum-invalid model download and an unavailable/invalid optional catalog feed; retain usable installed models and the last valid catalog. Enable Stay on this device before startup and during a cloud reply, browser task or connected-tool call. Content connections must pause; explicitly chosen downloads remain separate. Check readiness with missing model, speech and voice files.
- [ ] **Documents and sources:** import selectable-text, scanned, encrypted and large PDFs plus TXT/DOCX; verify useful errors and cancellation. Search, select multiple documents, ask a focused question, and open the exact excerpts/pages in Context used. Test the 20 MiB document-import and 10 MiB Pattern limits. Delete a document, relaunch and verify its owned copy is gone while saved chat excerpts remain. No OCR or complete-document review is implied by a partial overview.
- [ ] **Projects and scoped memory:** link a chat, document, meeting, memory and Space; create/edit/move tasks and dates. Verify source links, Inbox and persistence after relaunch. Project memory must stay out of unrelated conversations and global consolidation, including after unlinking/deleting its project. Removing a project must retain its linked source records. Task dates must not imply reminders.
- [ ] **Consent and draft safety:** choose project/document context with a remote model, cancel the named-provider confirmation, then change providers or memory-sharing permission during preparation. No cancelled send/edit/retry may erase the draft, images or existing conversation tail. Check the actual context provenance after accepted sends, and a small local model's context-limit error with a long history or skill.
- [ ] **Skills, Spaces and Android sharing:** import/review/edit/export a bounded SKILL.md and invoke its command explicitly; a skill must not gain script or tool permissions. Save and restore Space revisions and export HTML/text. Send text, a document and audio through Android Share on cold/warm launch; review, dismiss and retry without automatic model submission. Shared audio should open a saved Capture item for manual transcription. Test failed copies, expired temporary shares and full storage.
- [ ] **Chat routing and memories:** compare local, cloud and Auto routing indicators. With cloud-chat memory off, saved notes must stay out of cloud context; enabling it permits context. Consolidation remains separately controlled. Delete memories separately from source chats.
- [ ] **Dictation and speech:** deny/block microphone permission; test missing/failed local Whisper downloads, cancel, local dictation and explicit cloud dictation. Review/edit text before sending. Refusing cloud choice must not upload a recording, and the selected provider must stay the one disclosed for that recording.
- [ ] **Voice library:** search installed voices, expand each engine, install/retry/remove, preview/stop, select a voice and toggle auto-speak. For Supertonic, change quality and language. Check preview failures, playback controls, large text and sheet scrolling; legitimate engine credits/logos should remain.
- [ ] **Meeting recording:** in Capture, record short English speech, use Stop & transcribe, edit the transcript and Save to workspace. Confirm the one-time local English `tiny.en` download, its failure/cancel/retry states and an offline transcription after installation. Try discard and permission refusal. Speaker labels are not expected.
- [ ] **Meeting import and limits:** import known WAV, MP3, M4A and AAC samples with supported device codecs; compare the transcript with the audio. Try invalid/unsupported files, imports above 256 MiB and decoded audio above 60 minutes. Exercise the 60-minute recording boundary separately. Errors should preserve usable retained audio and permit local retry, without silently using cloud transcription.
- [ ] **Speech packs, playback and local voice:** install English and multilingual Whisper packs, change language, and try offline transcription. Compare approximate segment timestamps with retained audio, seek and bookmark, edit reviewed actions and save selected tasks to a project. Try Talk to your Thread with a downloaded local model and neural voice; review before sending, stop, navigate away mid-recording/playback, and resume without microphone or model ownership leaking. Check the six-turn limit and export/open-chat handoff.
- [ ] **Foreground and recovery:** background/lock the device during recording and verify it stops/finalizes rather than continuing in the background. Return and transcribe the retained capture. Interrupt the process, relaunch, inspect the recovery notice/history and transcribe any completed recovered audio pieces. Test storage pressure and failed writes with disposable data; do not assume an unfinished segment survives termination.
- [ ] **Capture cancellation and persistence:** cancel model download, import, transcription and summary work, then retry/start again; no late result should overwrite a newer capture. Edit transcript/summary, explicitly save, relaunch and reopen. Unsaved-edit prompts should protect drafts; changing transcript text should clear its old draft summary. Confirm delete removes the selected capture's audio/text and that storage/deletion failures remain visible and retryable.
- [ ] **Summary consent and handoff:** load a local model and request Summary & action items; review names, decisions, owners and deadlines. Select a cloud model, decline/accept its named text-sharing confirmation and change models during preparation to check stale consent is rejected. Audio must remain local. Save to Memory and Open text in chat must require their own taps, use summary-or-transcript as shown and respect existing memory-sharing settings. Opening chat must not send automatically; oversized text should produce a clear error.
- [ ] **Overlapping work:** try dictation during meeting recording/transcription, and meeting summaries during chat, Patterns or camera analysis. Cancel/stop either task, then start a new one. Busy feedback, microphone ownership and model ownership must prevent cross-session replies, overlapping Whisper use, lost transcripts and one task clearing another's stop/generation state.
- [ ] **Camera:** test permission refusal, capture interval bounds, pause/resume, flip and close. Read/scroll analysis results in portrait/landscape with large text. Background or navigate away, then return; check no late frame/result leaks into another task and no hidden camera work continues.
- [ ] **Connected tools:** images/documents, search, browser, MCP and Composio retain their consent, connect/disconnect/remove flows and honest remote-result/error states. Generated HTML should activate interactive code only after opening its preview and stop when that preview closes or chat loses focus.
- [ ] **Distribution** Check that Routines requires system consent and that autonomous phone controls are absent. Confirm that Projects, Explore and Settings are reachable.
- [ ] **Billing:** with license testers, cover paid-only offers and eligible trials, pending/complete/cancel, restore/reinstall, unavailable network, completed checkout during refresh, acknowledgement retry and subscription management. Do not use real charges merely for testing.
- [ ] **Reports and legal:** test unconfigured/offline/rejected/timeout reporting and real acknowledged delivery, optional model/device/context choices and no automatic transcript attachment. Confirm receipt at the approved receiver. Before release, verify public HTTPS policy/terms/contact pages, publisher details and links from the signed app and Play listing.
- [ ] **Runtime acceptance:** on a 16 KB device/emulator, record `adb shell getconf PAGE_SIZE` returning `16384`, then test install, startup, inference, voice and Capture. Static ELF/ZIP/RELRO checks do not establish runtime compatibility. Check crash/ANR/low-memory behavior, permissions and Play pre-launch results before considering a production rollout.

AI-safeguard implementation, the website/report receiver, release signing/artifacts, dependency advisory triage, device acceptance and Play review remain unfinished. These debug APKs support manual testing; the app is not yet ready for Google Play submission.

<details>
<summary>Archived testing notes from the earlier Android builds</summary>

The following notes document past releases. For the current app, use the single-APK instructions above.

## Historical download: local workspace build 4

Use the [1.19.0 build-4 release](https://github.com/ramihollings/TaskThread/releases/tag/v1.19.0-test.20261116-workspace4), version **1.19.0 / Android code 4**. Download an APK from **Assets**, or use the normal release attachments below while signed into GitHub. These avoid the repository's Download raw route. Exact application source: [`c0dbbda`](https://github.com/ramihollings/TaskThread/commit/c0dbbda54424958b9e456272e010ab09483919e9).

| Edition | Bytes | SHA-256 |
| --- | ---: | --- |
| [Play edition](https://github.com/ramihollings/TaskThread/releases/download/v1.19.0-test.20261116-workspace4/TaskThread-1.19.0-build4-play-debug.apk) | 392,324,455 | `55b0254e4facfbc2d501512cea29e84ae2e020a82a876d6018df6fc1d311b03d` |

This build adds projects and tasks, local PDF/TXT/DOCX sources and visible context provenance, verified model recommendations, on-device connection controls, multilingual Whisper packs, meeting playback/bookmarks and reviewed actions, short local voice conversations, project-scoped memory, explicit Skills, Space revisions and Android Share intake. Existing features and the shared Thread design remain. See the [workspace feature guide](features/local-workspace.md).

Both APKs built from the exact source above in **4m 35s**. Actual artifact inspection passed package/version/signing, all **81 native libraries per edition**, ZIP/ELF/RELRO alignment, native payload/exports, parsed DEX and decoded Hermes edition boundaries, all **21 launcher/logo checks** and retired-image exclusions. Audio wiring and compiled backup rules passed. Independent document/share inspection confirmed all three native modules and their generated method signatures/registration, actual PDF extraction, **112 matching PDFBox resources and two attribution files**, bounded imports, cold/warm share routing and compiled backup exclusions. These are static artifact checks, not device execution.

The [pinned GitHub publisher run](https://github.com/ramihollings/TaskThread/actions/runs/43853807336) succeeded. Both normal release attachments and the checksum file were downloaded back in full into a fresh directory. Sizes and SHA-256 hashes matched the built files and GitHub's server digests. [Download verification](https://github.com/ramihollings/TaskThread/blob/d533424f7272ce3aa9d75fc5f079400329d43f00/test-builds/v1.19.0-test.20261116-workspace4/github-download-verification.json) records the asset IDs, routes and exact results. [Artifact provenance and reports](https://github.com/ramihollings/TaskThread/tree/cde6f27497edbbe9012ca4ec968268f04b6f7d5c/test-builds/v1.19.0-test.20261116-workspace4) preserve the build evidence.

The integrated source passed **421 Jest suites, 5,391 tests and 310 snapshots**, with **zero skipped tests and no worker teardown warning**. Browser fixtures now settle their requests, timer-owning tests unmount and drain correctly, and link-preview tests exercise their asynchronous results. No forced runner exit or blanket timer workaround was added. TypeScript, locale structure, bundled fonts and native bounded-stream checks passed. CI ESLint reported **zero errors and zero warnings** with the existing repository-wide Prettier override; all changed source files passed their formatting check.

These are **debug-signed test builds** for Android 7+ (API 24), arm64-v8a and x86_64, retaining the existing debug certificate. They can update a compatible build-3 installation; preserve data if another installed version has a different signing identity. Launcher artwork remains ribbon v2 and the personal avatar remains v3. Device audio/codecs, animation performance, iOS compilation, 16 KB runtime execution and Play acceptance are not certified. Dependency advisory triage and the production prerequisites below remain open.

To reproduce, use the source-build command below with `APP_RELEASE_VERSION_CODE=4` exported before Gradle. The acceptance checklist below includes the new workspace flows.

## Historical download: personal Thread workspace build 3

Use the [1.18.0 build-3 release](https://github.com/ramihollings/TaskThread/releases/tag/v1.18.0-test.20261115-avatar3), version **1.18.0 / Android code 3**. Download an APK from **Assets**, or use the normal release attachments below while signed into GitHub. These use a different download route from the repository's Download raw links. The exact application source is [`5a779c2`](https://github.com/ramihollings/TaskThread/commit/5a779c26c1a08437c19692913a46ac5c5fcce614).

| Edition                                                                                                                                                    |       Bytes | SHA-256                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------: | ------------------------------------------------------------------ |
| [Play edition](https://github.com/ramihollings/TaskThread/releases/download/v1.18.0-test.20261115-avatar3/TaskThread-1.18.0-build3-play-debug.apk)         | 366,041,336 | `b1c34a25e5f2ffca8c1cea8789f434ab8ec6834872385810ad5c60550cf7cd6c` |

Both APKs built from source in **4m 32s** with warm native caches. Actual APK inspection passed identity/version/signature, all 81 native libraries per edition, ZIP/ELF/RELRO alignment, required native payload/exports, parsed DEX and decoded Hermes edition boundaries, current launcher artwork and absence of retired onboarding imagery. Packaged bytecode matches the fresh generated bundles. Independent inspection also confirmed the audio importer’s actual DEX registration and generated native method signatures, plus manifest-linked compiled backup exclusions for meeting and speech files in cloud backup and device transfer. The existing debug certificate is retained. Launcher artwork remains ribbon v2; the personal avatar and versioned renderer studies are v3.

The [pinned GitHub publisher run](https://github.com/ramihollings/TaskThread/actions/runs/43662932650) succeeded. Both normal release attachments were downloaded back in full into a fresh directory; byte counts and SHA-256 hashes matched the table above and GitHub's server digests. The checksum attachment matched too. [Download verification](https://github.com/ramihollings/TaskThread/blob/3b03b721797a099c5d6e9928544278e81618f85c/test-builds/v1.18.0-test.20261115-avatar3/github-download-verification.json) records the exact asset IDs and routes.

The final integrated run passed **378 Jest suites, 5,166 tests and 310 snapshots**, with two tests skipped. TypeScript, locale structure, font checks and the native streaming PCM harness passed. CI ESLint reported zero errors and 229 warnings; existing repository formatting differences remain outside the scoped formatting checks. The test runner printed its existing open-handle warning and exited normally with code 0. Independent reviews covered screen reachability, native audio integration, shared avatar state and model-task races; their blocking findings were fixed and exercised with targeted regressions.

These are debug-signed test artifacts for Android 7+ (API 24), arm64-v8a and x86_64. No device execution, microphone/codec acceptance, native animation FPS, iOS build, 16 KB runtime or store acceptance is certified. Preserve existing app data and signing compatibility. On an existing install, use the avatar studio's **Champagne filament** preset or **Reset** to try the new six-loop Signature; custom saved settings are preserved. Replay the intro through App Info if desired.

To reproduce, use the source-build command below with `APP_RELEASE_VERSION_CODE=3` exported before Gradle. [Artifact reports and provenance](https://github.com/ramihollings/TaskThread/tree/v1.18.0-test.20261115-avatar3/test-builds/v1.18.0-test.20261115-avatar3) accompany the release. The older builds below are retained as historical evidence.

## Historical download: visual refresh build 2

Use the [build-2 release](https://github.com/ramihollings/TaskThread/releases/tag/v1.17.3-test.20261114-brand2), version **1.17.3 / Android code 2**, artwork **thread-ribbon-v2**. Download an APK from **Assets** on the release page or use the links below; sign into GitHub with repository access. On an existing installation, replay **App Info → Show intro again**. The source for these APKs is [`caadeb0`](https://github.com/ramihollings/TaskThread/commit/caadeb033ecb921fb6570b5f03e941fe92c61858).

| Edition                                                                                                                                                   |       Bytes | SHA-256                                                            |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------: | ------------------------------------------------------------------ |
| [Play edition](https://github.com/ramihollings/TaskThread/releases/download/v1.17.3-test.20261114-brand2/TaskThread-1.17.3-build2-play-debug.apk)         | 386,673,449 | `02ed94ca3b6d2baff26b438c2625d2d73a6b031923c1617a17a4225aef34cc4f` |

The final source build passed in **4m 37s** with warm native caches. Both APKs passed signatures, identity, required native payload/exports, ZIP/ELF/RELRO checks, DEX/Hermes edition boundaries, all 20 current launcher PNGs and absence of retired onboarding images/SVG paths. Each has 81 Android native libraries. Packaged bytecode matches the current generated bundles. The same debug certificate is retained. Both APKs were downloaded back from GitHub into a fresh LFS cache; full byte counts and SHA-256 hashes matched these outputs. [Detailed reports and provenance](https://github.com/ramihollings/TaskThread/tree/v1.17.3-test.20261114-brand2/test-builds/v1.17.3-test.20261114-brand2) accompany the downloads.

The first refresh candidate was rejected because React Native retained removed PNGs in its incremental asset outputs. The final build fixes that cleanup and tracks asset/JSON/configuration changes as bundle inputs. Real-plugin regressions passed for all six variants, including isolated cleanup, sibling/native-cache preservation and unexpected-path rejection. No full native-cache purge was needed.

TypeScript, localization, formatter and scoped ESLint checks pass (existing lint warnings remain). The final About/onboarding/chat run passed 40 tests and four snapshots; related avatar/chat checks and the copy/help regression checks also passed. Independent reviews covered artwork, copy, layout and the packaging fix. These are debug artifacts, with no device execution, 16 KB runtime or store-acceptance claim.

To reproduce this test version, use the source-build command below with `APP_RELEASE_VERSION_CODE=2` exported before Gradle. The initial code-1 build and its earlier evidence remain recorded below for comparison.

## Historical redesign notes

The following describes the redesigned source. Use the versioned download and evidence above to identify the artifact being tested.

- The four main destinations are Home, Activity, Projects and Explore. Use the gear for Settings and the + button for quick actions. Wide screens use a navigation rail.
- Layouts were rebuilt across chat/video, assistants and editing, Patterns, model discovery/tuning, Spaces, Memories, Routines, connections, Settings, Benchmark, onboarding/tutorial and Help/About. Voice setup, downloads, generated HTML previews, source results, sheets and dialogs share the same task-focused composition. Downloads reserve space above navigation, with an onboarding fallback, rather than covering the composer.
- One saved avatar appearance propagates to mounted consumers. Presets, palette, material, fibers/ribbon construction, density, strand weight, weave, shape/depth, halo, movement speed and energy are adjustable, with four preview states, save feedback and reset. The knot replaces old assistant pictures even on existing records; stored image files and import/export data are retained. Static thumbnails do not run their own animation loops; hero/preview motion honors visibility, backgrounding and reduced motion. No device frame-rate claim is made.
- Capture adds foreground meeting recording and WAV/MP3/M4A/AAC import, local English Whisper `tiny.en` transcription, editable saved text and a history of up to 100 captures. Recording/decoded imports are limited to 60 minutes; input files to 256 MiB. Audio is retained in bounded app-owned files for retry/recovery. Recording stops when the app leaves the foreground; speaker identification, call joining and background/locked-screen recording are not provided.
- Meeting summaries/action items run only on request using the selected model. A cloud summary requires confirmation naming that model/provider; audio is not uploaded by Capture. Save to Memory and Open text in chat are separate actions using the summary when present, otherwise the transcript. Opening chat adds text locally without starting a model request. Editing a transcript clears its outdated draft summary.
- Voice setup keeps engine install/retry/remove, previews, voice selection, language/quality and auto-speak controls, and adds installed-voice search. Chat dictation remains editable before sending. Microphone/Whisper ownership and model-task reservations guard overlapping work; cancellation must finish before resources are reused. New-chat/session switching pauses during asynchronous chat preparation, with a busy explanation; settled generation remains browsable.
- Android legacy/round/adaptive/themed icons, Play artwork and shared in-app logos use the filament knot. The current `thread-ribbon-v2` masters live under `assets/brand/`; filament v1 is archived. iOS source icons use the same artwork; iOS build/device acceptance remains separate. Replay onboarding through App Info → Show intro again.
- Ordinary cloud chat uses saved memories only with its separate default-off permission, including Auto routing. Cloud consolidation has its own permission. Cloud dictation requires an explicit per-recording provider/server choice; a failed local download does not authorize upload. Capture's meeting transcription stays local.
- Reports require an accepted HTTPS receipt before showing sent. No receiver is configured yet; failures retain the form. Support contact is `editor@mr.technology`; privacy/terms buttons explain unpublished pages. Billing retains offer/trial, pending purchase, restore, acknowledgement retry and subscription-management handling.
- Download tokens remain Keystore-encrypted; legacy plaintext requires reauthorization. Diagnostic logging avoids secrets, download databases/sidecars are excluded from backup, and retry observation follows the new work UUID. Release signing/version-code inputs and prod/sideload bundle/native boundaries remain enforced; debug builds are not store submissions.

## Automated evidence

The earlier release-preparation integrated app run passed **358 Jest suites, 4,988 tests and 310 snapshots**, with two tests skipped. TypeScript and CI ESLint passed (lint warnings remain); locale JSON and font checks passed. The test runner retains a worker-teardown warning. A video-screen test timed out while CPU-heavy bundle/bytecode builds ran concurrently; the isolated rerun and the full run without that load passed. The native harness also passed. Follow-up checks passed **43/43 release-verifier tests**, **51/51 native-payload tests**, and the real-plugin configuration regression for **all six variants**, including independent review/reruns. Scoped ESLint and diff checks passed.

Actual production and sideload release-mode JavaScript bundles were built, compiled by Hermes, decoded and checked: all four edition-isolation gates passed. This caught and fixed a real prod dependency on the sideload-only OSS sign-in module. Terser's identifier-renaming step was profiled as the release-build bottleneck; Metro now skips that pass while retaining compression/dead-code elimination, with larger intermediate JavaScript as the tradeoff. These are actual bundle/bytecode checks, not a signed APK/AAB or device validation.

Native Gradle configuration (`help --offline`) succeeded. Direct release-input validation rejected missing explicit release inputs as intended. The standalone JVM cipher/attempt-tracker harness and actual migration-SQL/backup-rule checks passed; these are not Android Keystore/LiveData/WorkManager device tests. An offline Gradle regression reproduced and then verified the combined-flavor codegen fix and cached conflicting-flag rejection.

The existing native payload checker remains required. The new release checker inspects manifest/version/package/debug/signing identity, compiled JS/Hermes and DEX flavor boundaries, Android-loaded ELF alignment and GNU_RELRO boundaries, and APK native ZIP offsets. DSP firmware is checked separately by the existing payload checker rather than subjected to Android-loader alignment. AAB verification generates inspection APKs with a disposable local inspection key; it does not replace or choose the publisher's upload key. Its binary fixtures and subprocess tests are not certification of actual signed release files.

For the initial code-1 test artifacts at source `c4442d3`, on 2026-11-14 verified HTTPS access to the previously blocked React Native AAR returned HTTP 206 and ZIP bytes. The final full-ABI source build passed in **48m 49s** (926 actionable tasks), using the pinned, digest-verified Hexagon SDK and the native variant list from the payload manifest:

```sh
source /workspace/.taskthread-tools/env.sh
cd /workspace/TaskThread/android
export ORG_GRADLE_PROJECT_rnllamaBuildFromSource=true
export ORG_GRADLE_PROJECT_rnllamaVariants="$(node ../scripts/verify-android-payload.js --print-variants)"
./gradlew assembleProdDebug assembleSideloadDebug --no-daemon --max-workers=2
```

Both final APKs passed actual ZIP/native ELF/RELRO alignment, parsed DEX edition boundaries, decoded Hermes edition boundaries, and the independent native payload checker. Each contains 81 Android native libraries (45 arm64-v8a, 36 x86_64), with every required library, DSP asset and defined backend export present. The packaged bundles are distinct: prod excludes the phone agent/loopback implementation and sideload contains its expected implementation. `apksigner` verifies both signatures.

Both packages have version **1.17.3 / code 1**, `debuggable=true`, and certificate `CN=Android Debug`, SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. The full release-verifier CLI was run on each and correctly exited 1 with `Artifact is debuggable or value unreadable`, after preceding structural/flavor/signer checks passed. This expected rejection is separate from the passing debug artifact checks. No signed production APK/AAB or device behavior is certified here.

Actual APK inspection caught and resolved issues that compile-only checks missed: React Native overwrote the early per-edition Node wrapper, producing identical prod-only bundles. Configuration now runs after plugin registration and finalizes the arguments; the real-plugin regression covers all six variants. The initial native check also expected obsolete `lm_` Hexagon names. Pinned llama.rn 0.13.0-rc.9 headers and both prebuilt/source `.dynsym` tables confirmed the backend was present under `ggml_backend_hexagon_reg` and `ggml_backend_is_hexagon`. The contract now checks those two exact defined names; legacy-only and undefined-current regressions remain failures. AndroidX mapped-page RELRO padding and actual SDK 36/Hermes inspector formats also have coverage.

The initial code-1 APKs were [published through Git LFS](https://github.com/ramihollings/TaskThread/releases/tag/v1.17.3-test.20261114). These hashes identify that earlier build; the same local output paths are overwritten when rebuilding:

| Edition                 | Local output                                                          | Bytes       | SHA-256                                                            |
| ----------------------- | --------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------ |
| Play edition, debug     | `android/app/build/outputs/apk/prod/debug/app-prod-debug.apk`         | 367,262,196 | `c75bfdf4045079f60e778a3481f8aa5f76396bea9f47370875a11acd31dce160` |

The original pre-preparation APKs were unavailable for binary comparison. Keep the dated test tags to distinguish successive source-built artifacts.

</details>

## Android workspace sync

With the root dependencies and Firebase rules test dependencies installed, run `npm --prefix firebase/rules-tests run test:sync` with the Firebase CLI and Java 21 or newer. This uses the app’s TypeScript sync, merge, account and privacy checks against two clients in the Firestore emulator. A test adapter replaces the Android native bridge. Verify real Firebase authentication, Play Integrity and the Android bridge on physical devices separately.

For project `task-thread-e8aad`, verify the Android client `com.taskthread.app`, sign-in providers and signing certificate fingerprints. Check that the default Firestore database and Storage bucket exist. Review the rules against deployed versions and confirm index changes before deploying from the repository root with an authorized account.

```sh
firebase deploy --only firestore:rules,firestore:indexes,storage --project task-thread-e8aad
```

Only the signed-in owner should have access to their sync heads and parts. Anonymous clients cannot publish revisions. A write must advance the revision and update parts atomically. Exempt the encoded payload from indexing. Check that the owner can upload, download and delete a vault file and a second account cannot access it.

Use two clean Android installs and disposable data. Enable sync on A and create a task, chat, memory, Dot, Space, skill, document and saved meeting. Sync B with the same account and compare text and links. Check that recordings and attachments have stayed local. Edit separate tasks offline on A and B, reconnect and sync A, B, A. Verify both edits survive. Repeat with the same task and verify the choice prompt. Delete a synced task and verify removal after reconnecting. Check pause, device-only mode, restart, sign-out and account switching. Confirm another account cannot upload the linked workspace. Test a category over 4 MiB and verify the error leaves local data intact.
