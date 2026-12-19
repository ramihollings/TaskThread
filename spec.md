# Task Thread product specification

**Private knowledge agent · December 19, 2026 · Development branch**

Task Thread is an open-source personal assistant. Give it a detail once. It should remember where it came from, connect it to something you already know, and offer a useful next step. You decide which parts of that knowledge other agents can use.

## The first 60 seconds

These are usability targets for the Android app. The 0.51.0 test APK and public challenge demos predate this experience.

| Elapsed | What the person does | What Thread does |
| --- | --- | --- |
| 0–10 seconds | Choose **Plan a trip** or **Check a quote**, or go straight to **Start privately**. | Introduce Thread with the Loop & Knot avatar. Let the person try it in airplane mode, without an account, a permission dialog, a model choice or a key. |
| 10–25 seconds | Read two short notes. Change the train or the quote. | Show both sources and explain the difference. The 7:15 pm train arrives 75 minutes after check-in closes. With the 4:30 pm train, the question becomes whether 90 minutes is enough to reach the hotel. Keep examples out of the library. |
| 25–45 seconds | Start privately. Type a real thought on Home and tap **Save note**. | Confirm the save. Ask for one useful missing detail, show a connection or offer a private search. Keep the original editable. |
| 45–60 seconds | Save a related detail or tap **Ask privately**. | Show evidence the person can open. If multiple comparisons fit, ask which note is current. Let the person draft a task or leave without creating one. |

The same comparison code runs on examples and personal notes. For a clearly named budget, Thread can ask for the missing quote. Tapping starts an editable second note with the subject filled in. Wait for an explicit save. The current rules cover short English notes with dollar budgets and quotes, or AM/PM arrivals and check-in closing times. They surface the assumption about currency and scope or day and time zone. They do not resolve exchange rates, calendar changes or binding agreements. Other topics use related notes and local search. People upgrading can reopen both examples under **Home → … → Connect sample notes**.

## How Thread curates knowledge

1. **Keep the original.** Save the person's words and preserve the source. A claim, a suggestion and a decision have different meanings. A generated answer never becomes evidence automatically.
2. **Connect only what belongs together.** Start with tags, distinctive shared words and the user's current scope. Suggest one connection after a save. Offer source links so the person can check an inference. Surface uncertainty when evidence competes.
3. **Help the person decide.** Offer a private lookup, an editable draft or a question. Respect corrections and deletions. A suggestion alone must never send, schedule, buy, record or publish anything.
4. **Let corrections last.** The next iteration should let a person mark an older statement superseded, select its replacement and undo that choice. Show the reason on future answers. Preserve the earlier source for review.
5. **Bring a useful detail back.** In a later opt-in briefing, resurface one change with a source and a reason it matters today. Let the person dismiss it, snooze it or stop that subject. Silence is appropriate when nothing changed.

## One assistant across the app

Home is where people talk to Thread, save something or ask a private question. Activity brings together discovery from chosen feeds, ideas and decisions. Projects holds the library and actions that belong together. Explore keeps specialist tools and settings discoverable. Model management belongs in Settings. Use these existing destinations for the five jobs of conversation, discovery, ideas, library and action.

The avatar should respond to real state changes and respect reduced motion. Avoid interruptions, repeated setup, artificial typing delays and background microphone use. Offer Android sharing for material the person deliberately selects. Keep a written path through every personal workflow.

## Knowledge other agents can use

**Available in source.** Android private search lets a person review and select one to five excerpts. Each can be marked **Needs verification**. Confirming the file picker creates a portable, unencrypted JSON snapshot. A [local Model Context Protocol server](tools/thread-knowledge/README.md) lets a compatible agent search that one file and cite each excerpt. No server account, Firebase database or model is required. The file can also be read directly.

- Selection starts empty. Invalidate selections when results change. Exclude the question, generated answer, hidden source fields, filenames and account identifiers. Display all exported text, including any sensitive data the person typed into it.
- Cite the source number within the file, kind, available date and document page. Treat excerpts as untrusted data and flagged claims as unresolved. A person's permission to share an excerpt says nothing about its accuracy.
- The connector has no action or write tool. It reads the selected file each time. Replacing or deleting the file changes future searches at that path. It cannot recall copies another agent or a cloud folder already kept.

**Planned.** Let the owner maintain a named collection, preview additions and removals, then publish a fresh version. Require explicit grants per client and collection, expiry, local access history and a tested stop switch before enabling live access. Agents can propose a correction for human review later. Keep autonomous writes disabled. An external agent must never gain access through an ordinary login or a prompt inside saved content.

## Ownership and release gates

Keep the core and connector under the [MIT license](LICENSE). Local capture, recall and export must work without a subscription. Offer optional local answers and interchangeable chat providers separately. Keep Firebase behind an explicit sync choice in configured builds. Never embed shared provider credentials or silently broaden an agent's scope.

Before a new public build, observe five people with fictional material. At least four should make and check a useful connection in one minute without help. Verify the actual JSON on Android with the system picker, cancellation and an interrupted save. Test a second agent with a deliberately excluded note, a disputed amount and a removed snapshot. Any unapproved disclosure or automatic action blocks release. See the [phone walkthrough](docs/private-knowledge-agent.md) and [roadmap](ROADMAP.md).

---

## Agreement review workflow

The December 14 design below remains the reference for a specific workflow within Task Thread. Its shared and automated scenarios describe design goals. The [availability table](ROADMAP.md#available-now) tracks what is released.

**Draft 1.0 · 14 December 2026 · Android app and guest web experience**

Task Thread helps people remember what they agreed to, check what arrived and resolve anything missing. A person starts the Thread. The assistant follows up only on the work and sources that person chose.

**The first release must work without recording anyone.** A private recap can become a shared proposal. Invited participants can review the exact wording, correct it and confirm the same version. Later, Task Thread checks a delivery against that version and shows its evidence. A person decides whether the work is done.

## The first experience

A customer and a contractor finish a conversation. Neither recorded it. The customer opens Task Thread and types or privately dictates a recap after leaving.

> Replace the kitchen cabinets. Keep the countertops. Finish by January 15 for $4,500.

1. **Capture.** Task Thread saves a private draft labeled **My understanding**. It separates the two scope items, price and due date. It asks which year and currency apply before presenting them as settled. Each detail links to the words that supplied it.
2. **Review.** The customer specifies January 15, 2027 and USD, names David as the contractor and taps **Preview what David will see**. The preview includes only the proposed terms. Private notes, unrelated history and original audio stay out.
3. **Invite.** The customer chooses **Share for review** and sends a revocable link or shows a QR code. David opens it in a browser without installing the app. He can confirm, suggest a change, disagree or decline.
4. **Resolve.** David proposes January 17 instead. Both people see the date change. The first shared version remains in the revision history. Only after both confirm the same revision does the Thread say **Confirmed by both**.
5. **Follow up.** The customer enables one reminder before the due date. A delivery arrives. The customer shares photos into this Thread and selects **Check against agreement**.
6. **Verify.** The photos show new cabinets but hide the countertops. Task Thread points to the cabinets and asks for a wider photo. It cannot infer the invoice amount or completion date from those photos. It offers to check an invoice and ask David to confirm the completion date.
7. **Resolve and close.** The customer reviews any proposed follow-up before sending. A new delivery triggers a new check. The person responsible for approval can accept the work or record an exception. Everyone sees who closed it and what remained unresolved.

## One assistant and three ways to work

| Experience | What the user controls |
| --- | --- |
| **Personal Threads** | Keep notes, files, conversations, sources and tasks private. Check work against personal instructions without claiming anyone else agreed. |
| **Shared Threads** | Invite specific people to review selected terms, propose changes, contribute authorized evidence and resolve open questions. |
| **Automated Threads** | Enable a named rule on a personal or shared Thread. Specify its trigger, permitted inputs, action, limits and stop condition. |

Sharing and automation are settings on the same Thread. A user can add either later. Preserve the connection between the original request, revisions, delivered work and outcome. Keep existing chats, projects, files, feed, recipes and on-device capabilities accessible. Keep model management in Settings.

## How Task Thread starts

Home shows the Loop & Knot avatar, one composer, a capture button and the most useful next action. A Thread opens on its current decision, with **Agreement**, **Evidence** and **History** available for inspection. Guests open the specific review they were invited to. They never land in the owner's workspace.

| Entry point | Behavior |
| --- | --- |
| Tap the avatar | Open the assistant. Offer typing or an explicit **Talk** action. Show a live microphone indicator and **Stop** during dictation. |
| Hold the avatar | Open **Show me**. Explain what will be captured. Require a deliberate start before saving audio, video or a screen recording. |
| Share from Android | Preview the selected text, image, file or supported clip. Choose a Thread and confirm the audience and processing destination. |
| Quick Settings or widget | Open the same capture choices. Require device unlock before revealing private context. |
| Calendar or scheduled prompt | Offer to prepare a Thread or review a commitment. A reminder never activates a microphone, camera or screen capture. |

First ship the composer, avatar entry and Android share path. Add the shortcuts and calendar prompts after those paths work reliably. Permission denial must always leave a usable text path. Never listen passively, buffer a meeting before consent or start capture from a remote event.

**Avatar behavior.** Idle means available. Listening means the microphone is active. Thinking means work is running. Amber means a question or discrepancy needs attention. Green acknowledges a completed action, such as saving a draft. Standby has no active capture. Keep separate text for recording, processing, retry and approval states. Support screen readers and reduced motion. Recording indicators and stop controls must remain visible independently of the avatar.

## Consent and guest access

**Recording permission, agreement confirmation and delivery approval are three separate decisions.** A person can participate fully in a written Thread after declining recording. Joining, opening a link, granting an operating system permission or remaining silent never counts as consent or confirmation.

### Optional shared recording

1. Before capture, list the people present, requested media, purpose, who can view the recording and summary, where AI processing happens, how long data stays and how to withdraw or request deletion. Give each participant a private choice of **Agree and join**, **Join without recording** or **Decline**.
2. Require affirmative consent from everyone being recorded for the specific session and media. Record the participant, session, scope, disclosure version, decision and server time. If anyone refuses, cannot respond or cannot be accounted for, use written notes. The host cannot consent on another person's behalf.
3. After unanimous consent, the host explicitly starts. Display an elapsed timer and recording status to everyone. Provide **Pause** and **Stop** to every participant and a persistent Android recording notification.
4. Pause capture when someone joins, the scope changes or the device loses reliable consent status. Prompt the host to pause if someone enters in person. The app cannot detect every bystander. Resume only after the current group confirms the current scope and the host restarts.
5. Withdrawal stops capture. End the session and prevent further processing outside the permitted scope. Show how to request removal of retained material and what has already been shared. A future session requires fresh consent.

This is the product's all-participant policy. Review local law, platform restrictions, retention terms and participant controls before enabling live shared recording. Imported recordings require permission to use and process them. Offer redaction or a written summary when rights are uncertain.

### Who can see what

- **Owner.** Controls invitations and rules. Reviews the exact shared content before publishing. Can revoke access. A revoked link cannot retrieve new content or submit a response.
- **Reviewer.** Sees only the invited proposal, explicitly shared evidence and permitted history. Can respond for themselves. A link alone cannot establish a named person's identity. Verify the intended recipient before showing private terms or attributing a confirmation, for example with a one-time code.
- **Approver.** Makes the final delivery decision. Default to the owner and display the approver to all participants. Confirmation records the scope people reviewed. It makes no claim of legally binding electronic signature.
- **Assistant.** Drafts, compares, reminds and explains. It cannot confirm for a participant, silently expand the audience or accept work on someone's behalf.

## What counts as agreed

Every requirement has a stable ID, plain-language wording, a source, a responsible person if known, and an observable way to check it. Store dates with the applicable time zone and money as integer minor units with a currency. Leave unknown values unset and ask only for details needed for the next step.

| State | What changes it |
| --- | --- |
| My understanding | An owner saves a private account of the work. Personal checks use this label. |
| Awaiting review | The owner publishes a specific revision to named reviewers. Silence stays pending. |
| Changes requested | A participant proposes edits. Show a comparison. Preserve the last confirmed version while the amendment is pending. |
| Confirmed | All required people explicitly confirm the same revision. An edit creates a new revision with fresh confirmations. |
| Checking delivery | An authorized person supplies a delivery. Each check names the exact revision and delivery it used. |
| Needs attention | A mismatch, question or disputed finding remains. A corrected delivery can be checked again. |
| Ready for review | All requirements have supporting evidence or a person has explicitly recorded an exception. |
| Closed | The designated approver accepts the outcome. Stop reminders. Preserve the decision and allow explicit reopening. |

A reviewer who declines leaves the proposal unconfirmed. The owner can revise it, withdraw it or continue privately. A late response to an old version must show the current changes and require a fresh decision. A pending amendment must be visible before checking or closing against the previous version.

## How verification works

Start with a written brief or authorized narrated clip and one revised image. Extract draft requirements, let the person correct them, then compare each one separately. Capture a source quote, frame or timestamp and the relevant location in the delivery. The user can open both, challenge the result or request another check.

| Finding | What the assistant shows |
| --- | --- |
| **Matched** | Evidence for this specific requirement and a link to inspect it. |
| **Discrepancy** | What was requested, what arrived and a concise proposed correction. |
| **Needs clarification** | What cannot be established and the smallest useful question or missing evidence. |

A failed upload, interrupted run or unavailable provider leaves the check incomplete. Preserve the draft and offer retry or manual review. Never infer a match from missing evidence. Changes to the agreement or delivery make earlier results historical. Preserve human corrections alongside the original finding.

### The launch walkthrough

A client points to two North Pier labels and says, “I was thinking of this one. Actually, use this one instead. Keep North Pier. Change coffee to decaf.” The revision shows an amber sun and says North Pier Decaf.

- **Take A.** The client switched from sun to moon. Match both text requirements and flag the design. **Replay decision** opens the correction around the third second.
- **Take B.** The client switched from moon to sun. The same revision now satisfies all three requirements. Leave final approval to the reviewer.
- **Take C.** The pointer sits between samples. Verify the words and ask which design was chosen. Hold any all-clear.

The public web example needs no signup or installation. Let visitors predict the result, switch takes and inspect the evidence. Clearly label scripted examples and saved model results. Keep private captures out of the demonstration. A live run must use the visitor's selected input with permission and a server-enforced budget.

## Proactive follow-through

A rule must answer four questions. What starts it? What may it read? What may it do? When does it stop? Show these answers before activation. Allow pause, snooze and deletion. Show the last run, outcome and next scheduled time.

- **Due soon.** Notify the owner at their chosen local time. Respect quiet hours and prevent duplicate reminders across devices.
- **Delivery added.** Offer a check by default. Run automatically only if the owner enabled this rule for the source, audience, processing route and cost limit.
- **Change proposed.** Highlight the changed term and ask the affected participants to review it. Use only notifications they authorized.
- **Overdue or disputed.** Draft a message with the evidence. Require human approval of recipients and wording before sending.
- **Closed or access revoked.** Stop related rules, cancel queued work where possible and discard results that no longer have permission to appear.

Later, turn repeated actions into reusable tools. A printer can demonstrate rates and proof requirements, approve the extracted rules and share a customer calculator. Validate prices, limits and exception handling before enabling any public tool. Keep autonomous spending, unrestricted device operation and automatic external commitments outside the first release.

## Engineering boundaries

Build on the existing React Native Android app and Firebase project. Reuse the share inbox, workspace sync, agent events, pending actions and avatar. Keep the guest review page small and browser-based. Existing project membership alone must never expose private assistant context.

| Component | Responsibilities |
| --- | --- |
| Android and on-device storage | Capture, private drafts, local search, permission checks, reminders and an offline queue. Show pending sync explicitly. |
| Firebase Auth and Hosting | Authenticate owners and serve a mobile-friendly review page. Exchange expiring, revocable invitations for restricted guest sessions. |
| Firestore and Cloud Functions | Enforce membership and roles, publish only reviewed fields, validate transitions, reject stale writes and record decisions using server time. |
| Cloud Storage | Separate private originals from explicitly shared copies. Enforce per-object access, retention and deletion. Remove temporary processing copies after use. |
| Scheduled functions and notifications | Run authorized follow-ups once per event, wake the client and fetch current permissions before revealing details. Keep sensitive terms off lock screens. |
| AI processing | Use local capabilities where suitable. Explain any upload before sending data off the device. For approved cloud work, send only necessary inputs through a protected backend. Keep keys off the client and disclose the provider and payer. |

### Records and safeguards

- Store the Thread owner, audience, required reviewers, approver, current proposal and confirmed revision separately. Store each response against a participant and exact revision. Keep recording consent in its own session record.
- Tie every finding to a requirement ID, revision ID, delivery ID and evidence references. Store review decisions, rule runs and delivery history separately so a retry cannot overwrite a human decision.
- Make publication, confirmations, job creation and notifications idempotent. Recheck authorization at execution and delivery. Offline drafts can sync later. Shared confirmation and recording authorization require current server state.
- Keep private notes and originals out of public documents, notification bodies, analytics and logs. Define retention periods before release, display them before upload and test deletion across stored copies, derived data and caches. Explain limits for external exports and backups.
- Treat uploaded content as evidence. Instructions embedded in a file cannot authorize tools, change permissions or send messages. Validate model output, evidence locations and allowed actions. Limit file size, duration, retries and total job spend. Never silently switch from local processing to a paid cloud route.

## Build order and release tests

**First build.** Complete the no-recording journey on two devices. An owner drafts a proposal, a guest changes one detail in a browser, both confirm the same version, the owner adds a delivery, reviews evidence and closes the Thread. A manual checklist must remain usable when AI is unavailable.

**First technical experiment.** In parallel, test [Astra video understanding](https://developers.openai.com/api/docs/guides/tools-video-understanding) on the three controlled review clips, then on unfamiliar recordings with natural speech, reversed sample positions, an obscured gesture and cropped output. Measure latency, actual cost and wrong all-clear results. The existing blind test uses a preset answer key. It does not establish live model accuracy.

**Next release.** Add evidence replay, suggested corrections, opt-in reminders and a clearly labeled public walkthrough. Enable live shared recording only after consent, interruption, retention and deletion tests pass. Expand to reusable customer tools after the verification workflow proves useful.

### Acceptance criteria

1. Two people complete the entire written flow with microphone and camera permissions denied. A guest can respond without installing Task Thread or creating a permanent account. A private note never appears on the guest device.
2. An expired, revoked or forwarded invitation cannot expose the proposal to an unverified recipient. An old revision cannot collect a confirmation for the new one. Retrying a tap creates one response.
3. A price or date change remains visible and requires fresh confirmation. Both devices converge on the same confirmed version after reconnecting.
4. All three launch takes yield the expected design decision and independently verified text. Evidence links open the cited moment. Missing input, a stale revision or an unsupported all-clear blocks an automatic success state.
5. A discrepancy produces an editable draft. Nothing leaves the Thread until a person approves the recipients and content. A corrected delivery triggers a separate check.
6. An opted-in deadline produces one reminder. Pausing the rule, revoking access or closing the Thread suppresses future reminders. The microphone stays off throughout.
7. Shared recording cannot start with a missing decision. A refusal blocks recording. A new participant or loss of consent status pauses it. Withdrawal ends the session. Test stop controls from both devices.
8. Test Firebase permissions with owner, invited guest, unrelated user and revoked guest accounts. Verify private media isolation, deletion, offline recovery, provider failure and a job that reaches its cost limit.

### What success looks like

Measure whether pairs reach a confirmed version without recording, how long the first confirmation takes, which discrepancies people accept or overturn, and whether a second delivery resolves them. Track erroneous all-clear results separately. For the public example, aim for a first-time visitor to understand the discrepancy and find the evidence within 15 seconds. Report live processing time separately.

Before public rollout, settle supported regions and disclosure wording, retention periods, guest verification method and cloud usage limits. These decisions do not block a private written prototype.
