# Evidence reviews in Task Thread

In the standalone Android test build you can compare a delivery against a brief privately, replay saved examples or send authorized evidence directly to OpenAI with your own eligible API key. A private check never accepts an agreement, writes a delivery or contacts the reviewer.

Separately configured Firebase builds can use an enrollment-only pilot. The Google Cloud integration sends written terms and an image to the OpenAI partner model. The direct OpenAI integration also supports a recording. The pilot stays off until its Firebase function is configured and the signed-in owner is enrolled.

## Review privately on Android

Choose **Start recap** on Home. To reopen prior work, use **My agreements → Open device drafts**. In 0.47.0, open **Projects → Overview → Agreements** instead. Enter one requirement per line and tap **Check privately**. Optionally choose one local PNG or JPEG up to 2 MB. The image is temporary. Task Thread requests no AI analysis for this check.

Enter an evidence note and choose a finding for each line. Tap a line to change your answer. **Save private check** writes your recap, note and findings to the app’s protected draft storage on this device. Anyone using the same anonymous device profile can reopen its drafts. Other devices do not receive them. You can delete the local draft from the recap screen.

A recap keeps its latest saved private check and up to five earlier checks. Editing terms starts a fresh checklist and preserves earlier findings. While editing, **Split into … checks** proposes one term per line. **Undo split** restores the paragraph. Local text hints flag possible changes to prices, dates and quantities, plus missing years and dollar currencies.

**Draft follow-up** uses the unresolved terms. **Draft thank-you** appears when everything matches. Neither includes the private evidence note. You can edit the message before opening the system share sheet. Home can surface unfinished reviews when no higher priority action is waiting.

In builds with sharing enabled, sending a proposal keeps a separate local copy of the private check and sends only the selected terms and reviewer name as proposal content.

**Try a sample review** uses fictional North Pier material bundled with Android. Choose **Try the fence invoice** for a second example that checks a $150 difference against a change order. The example keeps its editable replies in memory until closed. It never submits an invitation or records a real finding.

## Use your own OpenAI key on Android

In version 0.51.0, **Settings → Assistant settings → ChatGPT & OpenAI → OpenAI** accepts a personal API key. Choose a restricted project key, check its spending limit and confirm that your project has GPT-6.3 Astra and video tool access. ChatGPT subscription billing is separate. The device needs permission to make content requests. **Stay on this device** switches off this option.

1. Open a new recap with blank terms. Choose **Review a recording with my OpenAI key**. Attach an authorized narrated MP4 up to 30 seconds, 1080p and 6 MB. Add an optional PNG or JPEG proof up to 2 MB.
2. If you already have written terms, enter them first. Tap **Check with my OpenAI key** and choose a proof image. In this case the recording is optional.
3. Inspect the selected evidence. Tap **I have permission · Bill my OpenAI account** only if you consent. The app sends the selected files, metadata and applicable terms directly to OpenAI. You can replay the cited moments and check each suggestion. Only a person can decide what to keep or send.

Personal review needs no Firebase enrollment. The connection stores your key in the device keychain. Disconnect in Settings and revoke the key at OpenAI when finished. A stopped or rejected request never triggers a sponsored retry. Cancellation cannot undo a charge. **Check privately** continues to work offline.

## Shared review walkthrough

Use a configured, trusted build for these steps. The standalone 0.51.0 test APK uses a development signing key and omits Firebase. Shared reviews are coming soon for that edition. Protected server requests require a valid App Check token. Use private checks for the test build.

1. Open **Agreements → New recap**. Enter one written term per line, or, on the direct integration, select **Draft from a recording** in an empty recap. For a recording, choose a narrated MP4 that everyone involved has authorized for this use. Preview it and review the upload notice.
2. For a recording, tap **I have permission · Send once** and open the cited moments. **Use clear terms in draft** copies only clear suggestions. Resolve open questions yourself. For both written and recorded terms, open **Invite a reviewer**, enter a name and tap **Preview for review**. In 0.47.0 the name field is already visible. Check the terms and recipient before you confirm. Send the link and temporary code separately.
3. Once both people have confirmed, open **Check a delivery → Check with Task Thread**. Choose the delivery image. The direct integration also lets you select the original authorized feedback recording again. Confirm the upload. The server reads the current terms from the signed-in owner's agreement. Conflicting feedback requires clarification.
4. Compare each suggestion with the source and delivery. Tapping a recording citation starts the local player at that point. Playback continues so you can hear context. Dismiss private suggestions or replace a file to clear them. Saving a private replay requires a separate opt-in. A new review runs only after another explicit send.
5. Enter your own evidence note and choose one finding per requirement. **Save shared check** publishes those manual choices and that note. Only the owner can subsequently close the agreement. Anyone can continue using the manual workflow when the pilot is unavailable.

## Resolve a discrepancy

A check with a discrepancy or an unanswered question stays open. The owner has three options.

1. **Draft correction** builds an editable message from the unresolved terms. It leaves out matched lines and private suggestions. After the reviewer opens the invitation, preview the recipient and final wording. **Post to** adds the message to that review only. No email, text message or push notification is sent. If the invitation is inactive, use **History and access** to issue a fresh invitation to the same reviewer.
2. **Check a new delivery** starts with blank findings and a new evidence note. Each submission adds a separate check. It never changes the first check. The latest check must belong to the current confirmed terms.
3. **Review an exception** lists every unresolved term on this check. Provide a reason, preview it and confirm the exception. The reviewer can see the reason. The original findings remain as recorded. Accepting this exception covers all open terms on this check only. If only some are acceptable, get another delivery or clarify the terms first.

The reviewer can post one reply to the correction in the same browser tab. They can describe the updated proof or clarify the issue. They cannot approve delivery. If the check or terms change while a reply is being edited, posting stops and the browser keeps the draft available to copy. A second check supersedes the old exchange. Each check supports one correction and one reply. Corrected media is exchanged separately.

**Accept and close** is a separate owner action. The latest check must have all terms matched or an explicit exception. Changes to the terms require fresh confirmation and a new check. Open **History and access** to inspect every shared finding, request, reply and exception against its original version.

## Replay a private check

1. During an assisted delivery check, compare the private suggestions with the original files. Choose **Keep private replay when I save** only if you have permission to retain the annotations. Changing a file or dismissing the analysis cancels that choice.
2. Record your own findings and save the shared check. The owner’s evidence note and manual findings are shared. Firebase stores the optional suggestions, quoted excerpts, timestamps, locations, proposed follow-ups and SHA-256 file fingerprints in an owner-only record. Original files and local file paths stay out of history.
3. On an authorized signed-in Android device, open the agreement and choose **History and access → Replay check**. The private result shows the original suggestions alongside the recorded decisions. Select the original image or recording to inspect it. Task Thread compares its fingerprint on the device before displaying or playing it. Edited or re-encoded copies may look the same but will not match. If the original is unavailable, the saved notes are still readable. Replaying does not call OpenAI.
4. **Delete private replay** removes that record without changing the shared check. Deleting the whole agreement also removes its saved replays in the same Firestore transaction. Annotations persist until one of these actions. Copies already viewed or exported and provider retention policies are separate.

### Implementation boundaries

A check is identified by its immutable position in the agreement’s append-only delivery history. The revision number identifies the confirmed terms. Shared corrections and replies use that check number and the current agreement version. Firestore transactions reject a stale version, another owner, an expired guest session, a duplicate reply and attempts to close against superseded findings.

Private records live under `agreements/{id}/replays/{check}`. Only the protected API accesses them. The list and regular agreement reads omit annotation content. Guest reads omit even the replay index. Replay data is owner-supplied review context. A file fingerprint can establish that the same bytes are being viewed. It does not establish that a model understood them correctly.

The correction exchange, exceptions and manual history can run independently of the paid analysis pilot. They require matching Android code, `agreementsApi` and Hosting assets. Roll them out together. Test with the Firebase emulators before deploying. A previous backend will reject new correction commands. The assisted check uses a distinct write when a replay is requested, so an older backend cannot silently save just the public portion.

## Private follow-ups

1. Once both people confirm the current terms and the reviewer has an active session, open **Remind me**. Pick a local date and time between 8 AM inclusive and 9 PM exclusive, before reviewer access ends. This one-time rule is private. It never turns on the microphone, analyzes files or contacts the reviewer.
2. Choose **Set one reminder**. On Android 13 and newer, grant notification permission if prompted. Declining cancels setup. Only the phone where you set the time queues the alert. Other signed-in devices can see the schedule in Agreements. Setting a new time on a different phone moves the pending alert there.
3. Open the reminder to pause, resume, change time, snooze or delete it. Snoozing moves it forward an hour or to 8 AM if necessary. New terms, closure, deletion or replacement of the invitation invalidate the pending reminder. Reopening does not restart it. Revocation or expiry blocks delivery. After expiry, you can delete the inactive rule.
4. At the scheduled time, Android WorkManager needs a connection. Firebase checks the signed-in owner, App Check, reminder ID, deadline and active confirmed revision in a transaction. One device may claim the alert. The reply contains a delivery decision only. A generic notification opens Task Thread. Open **Agreements** and look for **Follow-up due**. The last authorization time records the server decision. It cannot prove Android displayed the notification.
5. WorkManager can delay delivery while the device sleeps or lacks a connection. Both the original schedule zone and the current phone must be outside quiet hours. Delivery expires after 24 hours or when access ends, whichever comes first. A lost response can mean a missed alert. Duplicate alerts for that rule are suppressed. An already released alert cannot be recalled remotely.
6. Signing out or turning on **Stay on this device** cancels pending work on that phone. It leaves the private schedule in Firebase. Choose a new time to enable phone alerts again. If the notification channel is disabled, the saved reminder still appears in Agreements. Delete the reminder to remove its times and status. A private version counter remains to reject stale changes.

### Verify on two phones

Use a test owner on phones A and B and a separate browser reviewer. Schedule for a few minutes ahead on A. Pause from B and verify neither phone alerts. Resume from B and verify only B alerts once. Repeat with A offline, then close the agreement or revoke access from B before reconnecting A. Test a denied notification permission, account switch and an overnight delay. The guest and lock screen must never show the reminder details.

## Privacy and limits

- The availability check uses the signed-in account and App Check. It sends no agreement text, media or file paths. Stay on this device blocks the route. Android uses the document picker with a bounded local copy. No microphone, screen recorder or camera is started.
- The pilot accepts one PNG or JPEG up to 2 MiB, 4096 pixels per edge and 12 megapixels. An optional MP4 must have one video and one audio track, at most 30 seconds, 6 MiB and 2,073,600 video pixels per frame. A recording is required for draft extraction. Use a clean export because embedded metadata travels with the file.
- Temporary copies live in the app cache. Dismissal, replacement and unmount attempt removal. The next Android launch cleans up snapshots from the previous process. The original remains with the person who selected it. Saving a private replay is optional and does not retain a copy of the original media.
- Firebase checks the account, attestation, enrollment, consent flag and current agreement state. For direct OpenAI checks with video, the server sends the necessary inputs with a neutral clip name, requests expiry after one hour, requests deletion even after cancellation, and rejects results if deletion cannot be verified. Responses use `store: false`. [Provider retention rules](https://developers.openai.com/api/docs/guides/your-data) still apply. Cancellation cannot recall data already transmitted or reverse provider charges.
- Task Thread pays for the pilot. A Firestore transaction reserves up to three attempts per owner and twelve total per UTC day across instances, including failed runs. The current counter document stores daily hashes and rolls over on the next day's first request. The provider gets one Responses request with up to 4,096 output tokens. Only the direct route can use up to four hosted video reads. The analysis deadline is 47 seconds with a separate five seconds for deletion. These limits constrain usage. They do not guarantee a dollar ceiling. Keep enrollment private until actual billing and an enforceable monetary budget have been verified.
- The backend checks that the requested terms match exactly, all rows are present in order, and, for video only, a completed hosted read returned audio and each cited interval contains an inspected video frame. It cannot prove what the words or gesture mean, verify the truth of a quote, or guarantee that all requirements were extracted from a recording. Inspect every citation. Model failures leave the manual check usable.

## Saved Astra reviews for Product Hunt

On December 18, 2026 we sent three separate narrated MP4s and the same PNG proof to GPT-6.3 Astra through the direct OpenAI Responses API. Each request used the same instructions, neutral filename and empty list of terms. The answers, captions and take labels stayed out of the prompt. The three clips have identical audio. The hosted video reader returned audio and 30, 30 and 20 sampled frames respectively. Each of the nine findings cites an interval containing an inspected frame. OpenAI confirmed deletion of all three uploaded clips.

The [public demo](https://task-thread.subdued-ellipse.workers.dev/demo/) reads [saved results](../firebase/hosting/public/demo/replays.json) and derives the headline from the returned statuses. The client checks the media fingerprints and shows the hand-written checklist if the archive is missing or stale. The checklist and reply drafts remain separate from the model findings. Playback makes no live model requests and accepts no API key. This demonstration covers three illustrative samples. General accuracy requires a larger evaluation.

Android 0.51.0 imports that same archive. Open **Home → Try a sample review**, choose a verdict and expand any saved finding. **Replay** starts at its source time. The Android build checks all three clip fingerprints, the delivered proof, the nine evidence ranges and the packaged audio and video. Run `python3 scripts/check-review-apk.py path/to/TaskThread-0.51.0.apk` from the same source checkout to repeat the check.

### Feedback intent

The December 18 archive remains unchanged. Task Thread adds review labels and a separate fictional suggestion for practice. For new recording extractions the response schema includes feedback intent for each item. Only explicit requests can enter the proposed recap by default. A reviewer can confirm an optional idea or return it to the list of suggestions. Unclear items need clarification. Delivery status remains a separate judgment. Local private checks use English wording cues and ask for confirmation when those cues suggest uncertainty.

### Voice edition

The December 18 voice update replaced the original narration with one AI-generated OpenAI Marin track. The three MP4s contain identical audio and retain the original video frames. We archived the previous results, kept the monthly spend counter and ran each new clip through Astra once. We compared all nine exported rows to the responses and checked for a sampled frame in each cited interval. The walkthrough and the three Cedar summaries are separately scripted playback aids. They never enter the analysis request. The app and site contain only finished media.

The private ledger also counts a conservative allowance of five cents per short narration, thirty cents total. This allowance is separate from token-based estimates and is not an invoice. Do not regenerate completed examples or clear the counter when editing the presentation. If a sample changes, preserve its prior review, update the allowed fingerprints and obtain a fresh, budgeted analysis before publishing it. The browser hides the archive if a clip or proof no longer matches.

### Operator checklist

1. Use a dedicated OpenAI project key with model read, file upload and deletion, and Responses permissions. Set its [monthly hard limit](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform) to **$25**. If the per-key control is unavailable, use the dedicated project's **Limits → Enforce a hard limit**. An alert alone allows more requests. Enforcement may lag. Verify the current [model rates](https://developers.openai.com/api/docs/models/gpt-6.3-astra) and video availability first.
2. Add the key directly as a version of the private launch secret in Google Secret Manager. Keep it out of environment files, browser code, Android builds, CI and Cloud Functions. Use a trusted operator workstation with Google Application Default Credentials for the launch project. The operator needs read and write access to the private Firestore budget and access to this one secret for model checks and generation.
3. From the repository root, prepare the operator tool. Initializing an existing budget never resets it. Checking access reads model metadata only.

```sh
cd firebase/functions
npm ci
npm run build
node test/launch-replay.cjs --init-budget
node test/launch-replay.cjs --status
node test/launch-replay.cjs --check-access
```

4. Only after confirming the provider limit and the intended model, run the paid command once. It is restricted to the three fingerprinted North Pier recordings and their illustrated proof. It uses the same evidence validation as Android, with no supplied answers. The confirmation flag records an operator decision at invocation. It cannot inspect your billing settings.

```sh
node test/launch-replay.cjs --generate --confirmed-hard-limit
node test/launch-replay.cjs --status
node test/launch-replay.cjs --review
```

5. Check the output against the pictures, speech and exact timestamps. A should flag the wrong symbol, B should match, and C should ask which label was meant. If a take fails, keep the scripted guide and investigate. Never relabel edited text as model output. After review, run `node test/launch-replay.cjs --publish-reviewed` to write the static archive locally. Inspect the diff, test Hosting and deploy Hosting separately. Revoke the launch key after verification. Playback works without the secret.

### Cost controls

The operator script keeps a private Firestore record at `evidenceLimits/astra-launch` in the launch project. The **$25 per UTC month** estimate applies only to this script. Personal keys, hosting, Firebase usage and any separate pilot have independent billing. There is no recurring job. The three completed takes stay recorded across months and cannot be regenerated by repeating the command.

Before each request the script reserves $20 using a conditional write. It releases the unused portion only after successful validation, usage reporting and clip deletion. It accounts conservatively at $20 per million input tokens and $60 per million output tokens, rounded up to cents. It limits each analysis to four hosted video reads and 4,096 output tokens. The OpenAI usage dashboard is the authority for actual charges.

A timeout, incomplete response or uncertain charge leaves a pending reservation that blocks further work, even after month rollover. Inspect the provider's usage and Files records, verify cleanup, and reconcile manually before any further run. Do not delete the record to clear an error or use the unrestricted lab command with the launch key.

## Reproduce the experiment

Use Node 22. From `firebase/functions` run the following commands. The web demo directory contains the same synthetic clips and label as the Android example.

```sh
npm ci --ignore-scripts
npm test
npm run test:agreements
node test/evidence-lab.cjs ../hosting/public/demo
```

The default experiment validates all three MP4s and the PNG locally and never calls OpenAI.

### Verify direct OpenAI visibility

For a separate check with a project key, use a trusted Bash terminal. This command reads a hidden value inside a subshell. The key stays out of shell history and disappears when the subshell exits. Leave shell tracing disabled.

```bash
(
  set +x
  read -rsp 'OpenAI project key ' OPENAI_API_KEY || exit 1
  printf '\n'
  export OPENAI_API_KEY
  node test/evidence-lab.cjs --check-access
)
```

This sends one model metadata request to OpenAI. It sends no media and starts no generation. A restricted key may lack permission to read model metadata. Visibility alone cannot confirm access to video tools, sufficient credit or approval for the separate Google Cloud integration.

### Paid synthetic experiment

The separate paid experiment requires a project authorized for [Astra video understanding](https://developers.openai.com/api/docs/guides/tools-video-understanding) and a securely injected `OPENAI_API_KEY` in that process. The lab talks directly to OpenAI and uses its own billing project. It bypasses the app's Firebase quotas. It sends at most three synthetic cases per invocation and stops on the first incomplete result. Never embed a launch key in a mobile build, report, repository or chat.

```sh
node test/evidence-lab.cjs ../hosting/public/demo --live > report.jsonl
```

The runner shuffles takes A, B and C. Each request receives one MP4, the same revision image and generic instructions. No expected choices, original file names, captions or prior replies enter the request. The experiment asks for extraction and comparison together to test grounding. The app separates these steps with human confirmation.

Review the report locally. Check each time range against the source. Record latency, usage, provider-billed cost and wrong all-clear results. The standard-rate estimate assumes uncached short-context input and omits any provider adjustments. Confirm charges against the [pricing guide](https://developers.openai.com/api/docs/pricing) and actual billing. Protect reports as content.

| Take | Design decision | Independent text checks |
| --- | --- | --- |
| A | The final choice is the moon. Report a discrepancy. | North Pier and Decaf match. |
| B | The final choice is the sun. The design matches. | North Pier and Decaf match. |
| C | Ask which design was intended. | North Pier and Decaf match. |

An all-clear in A or C is a failed run. A missing row, invented citation or unnecessary question in B also requires investigation. Next test unfamiliar artwork, natural speech, reversed positions, obscured gestures and a cropped delivery. Never present the reference answers as live results.

## Operator setup

### Google Cloud and OpenAI

The target is `task-thread-e8aad`. The [OpenAI Google Cloud guide](https://developers.openai.com/api/docs/guides/google-cloud) links to the [access request](https://openai.com/form/openai-on-google-cloud/). Google also accepts applications through the [Cloud account team](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/partner-models/openai). Enabling the two APIs does not grant model access. After approval, the project owner must review the [Model Garden listing](https://console.cloud.google.com/agent-platform/publishers/openai/model-garden/gpt-6.3-astra?project=task-thread-e8aad), pricing and terms before activation. The default safety terms allow prompt and response logging for up to 30 days in the US, even with `store: false`.

Use this project-specific server configuration in the ignored file `firebase/functions/.env.task-thread-e8aad` for the closed pilot.

```dotenv
TASKTHREAD_EVIDENCE_PROVIDER=google
TASKTHREAD_EVIDENCE_UIDS=
```

The Firebase Admin runtime supplies a short-lived Google OAuth token. No OpenAI key, service-account key file, SDK on the phone or additional media bucket is required. Use a runtime identity with permission to invoke the partner model and access the agreement and usage records. Check the [Google Responses API](https://docs.cloud.google.com/gemini/platform/models/partner-models/openai/responses) for required permissions. The server selects the project, global endpoint and model. It accepts confirmed written terms and one inline image. MP4 drafting, file uploads and hosted video tools are disabled on this route.

Only after access, billing and terms are verified, fill the enrollment value with the comma-separated Firebase Auth UIDs of authorized test owners. The server requires the matching non-anonymous account, App Check and permission for each upload. A missing or unknown provider, empty enrollment or changed route blocks analysis. No automatic fallback occurs. Clear enrollment and redeploy the isolated function to disable it.

### Optional direct integration

For a separate authorized direct OpenAI pilot, set `TASKTHREAD_EVIDENCE_PROVIDER=openai` in both the deploy shell and the server environment. Bind a restricted `OPENAI_API_KEY` through the Firebase secret prompt. Only the direct function configuration declares that binding. This route uses separate billing. Ensure the phone shows the intended processor before any upload.

### Rollout checks

Deploy `agreementsApi` and the matching Hosting assets with the new client for the manual workflow and reminders. Deploy `evidenceApi` and its Hosting rewrite when the pilot is approved. The client requires the native Firebase project's default HTTPS web.app origin. No Firestore rules change is needed. Check Android Play Integrity, the notification channel, cancellation, account switching, airplane mode and revocation during a check. For direct video, also verify playback, process interruption, cleanup and expiry of a test upload. Use synthetic inputs for the first live check. Compare the provider bill with the configured limits before expanding enrollment.
