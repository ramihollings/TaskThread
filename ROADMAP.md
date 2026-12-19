# Task Thread roadmap

*Updated December 19, 2026 · [Try the demo](https://task-thread.subdued-ellipse.workers.dev/demo/) · [Watch the walkthrough](https://task-thread.subdued-ellipse.workers.dev/demo/walkthrough.mp4)*

Task Thread helps people connect what they save and choose what to do next. A person can also give another agent a small, reviewed set of sources. The core and local connector are [open source under MIT](LICENSE).

## Private knowledge agent · In development

[Product specification](spec.md) · [Phone walkthrough and privacy boundaries](docs/private-knowledge-agent.md) · [Try the local agent connector](tools/thread-knowledge/README.md)

The published Android 0.51.0 test build and public demos are unchanged. The following work is in the source branch.

- **First minute.** Try a trip or a quote offline. Change one detail and see the advice change. Start privately, follow a question about a missing detail and connect a quote to a budget or an arrival to a check-in deadline. Review competing matches before acting.
- **Private recall.** Search eligible personal sources, open the evidence, check a quotation from a loaded local model or draft a task. Android supports a readable Notebook export. Configured Firebase builds offer optional Notebook and feed sync.
- **Other agents.** Choose up to five excerpts from a private search. Mark unresolved details, review exactly what will leave the app and save an unencrypted file. The local MCP connector lets an agent search just that file. Access to the live library remains closed.

## What we will build next

| Order | Deliverable | How we will know it works |
| --- | --- | --- |
| 1 | **Make the first minute useful on real phones.** Check small screens, TalkBack, large text and returning users. Test both examples and a personal save. | Four of five new testers find and verify a meaningful connection in 60 seconds in airplane mode. No unexpected network request, permission, task or model setup. |
| 2 | **Remember corrections.** Let a person link a replacement to an old statement, undo a correction and ask within one chosen project. Keep source links on approved tasks. | A revised quote replaces the earlier amount in future results. Conflicting sources stay visible and a private note never enters another project. |
| 3 | **Curate for reuse.** Name a collection, preview changes and refresh the agent copy. Add a review inbox for proposed corrections. | A second client can cite the correct version, preserve uncertainty and find no excluded text. A proposed update needs a person's approval. |
| 4 | **Earn repeat visits.** Offer one optional briefing from chosen interests, saved material and actions. Include a source, a reason to care today and a way to dismiss or snooze it. | Repeated or dismissed suggestions stay quiet. A meaningful change can reopen a question with evidence. |
| 5 | **Offer bounded live access.** Grant one agent read access to one collection for a limited time, with an access log and a stop switch. | Test expiry, revocation, account changes and hostile saved text against two clients before any live library connection. Existing copies remain outside our control. |

**Optional Firebase work runs alongside these milestones.** Test two-device sync, conflicting offline edits, sign-out, deletion, account separation and backup recovery with fictional data. Separate notes from feed subscriptions. Measure reads, storage and costs before enabling any hosted service. Keep local capture, search, export and agent access independent of a paid account.

## Available now

| Surface | What works | Boundary |
| --- | --- | --- |
| [Interactive demo](https://task-thread.subdued-ellipse.workers.dev/demo/) | Three identical voice tracks, three different gestures. Make a call, hear the summary and replay the exact moment behind each finding. | The examples are synthetic. The Astra results are saved. No model runs during playback. |
| [Field work demo](https://task-thread.subdued-ellipse.workers.dev/demo/field/) | Compare $660 with $810, then add or remove a signed change order and edit the reply. | Prepared local example on Android and web. No AI call, payment or message. |
| [Browser workspace](https://task-thread.subdued-ellipse.workers.dev/#new) | Paste a brief, attach reference material, compare a delivery, mark timestamps and edit a follow-up. | Local rules flag changes to prices, dates and quantities. Review the visuals yourself. Export notes before closing the tab. |
| [Android 0.51.0 test build](README.md#get-task-thread) | Start without an account, keep private checks and revisit earlier revisions. An eligible OpenAI project can review personal recordings or proofs. | Paid analysis is optional. A recording requires permission. The browser demo and personal API billing are separate. |

## What changed after launch feedback

[One LinkedIn reviewer](https://lnkd.in/p/g-XjJQVW) raised a specific risk. “Maybe make that button a bit bigger” could turn into an instruction the client never approved. We have one report so far. We need to see how often this happens in real handoffs.

- **Available now.** The browser and Android distinguish **Requested**, **Suggested** and **Unclear**. In a private check, tentative wording prompts a question. When Android extracts a suggestion from a recording, it stays outside the proposed recap until the reviewer confirms it. An ambiguous request needs clarification. The practice toggle is separate from the recorded Astra results.
- **Try it with someone.** On the web, share a sample verdict, compare calls and give feedback after the review. Get the Android test build or open the roadmap from any example. [Anonymous completion counts](docs/static-demo.md#completion-counts) show which examples people finish. They cannot tell us whether a verdict was correct.
- **Validate next.** Ask two designers to independently classify a short consented or fictional brief. Include a direct instruction, a tentative edit and a later retraction. Compare their decisions with the draft, counting invented requirements and missed requests separately. Check that a later correction supersedes the original and that declining a suggestion leaves no demand in the reply. Use synthetic inputs and local checks first.

## One app, four destinations

**Home** lets you save a thought, ask privately, chat or start a recap. **Activity** holds approvals, today’s work, the feed and ideas. **Projects** keeps tasks beside the files, media and notes they depend on. **Explore** finds tools across the app. [Tour the Android workspace](https://task-thread.subdued-ellipse.workers.dev/android/).

The featured example uses the [same saved findings](firebase/hosting/public/demo/replays.json) in Android and the browser. Marin reads the client’s words. Cedar reads short summaries. Both voices are AI-generated. Open a finding to replay the original clip. The prepared checklist stays separate.

GitHub distributes the source and standalone test APK. Cloudflare serves the [static demo](docs/static-demo.md). The Loop & Knot icon now matches the assistant. Open Assistant settings for OpenAI first, other providers through AI providers, or an on-device model. Personal Astra reviews go directly to OpenAI with the user’s own eligible API key.

## Coming soon

- **ChatGPT sign-in** requires provider approval. A ChatGPT plan does not cover OpenAI API usage.
- **Account sync, shared reviews and the cloud Hub** are unavailable in the standalone APK. The Firebase implementation remains in source for independent builds. Before enabling these services, verify access controls, operating costs and recovery on physical devices. Legacy cloud briefings are paused. Local briefings continue to work.

[Build 4012 and phone checks](docs/testing-handoff.md#first-device-check-for-0510)

## Distribution and agreement checks before wider release

1. **Verify Android distribution.** Use a private release signing key and register the correct app signing fingerprint. Test a Play Integrity token, protected shared review and account sync on two real phones. Keep App Check active. Never register the public development key.
2. **Test harder feedback.** Collect permitted examples with reversed layouts, natural speech, hidden pointers and cropped deliveries. Record missed discrepancies and incorrect approvals separately. Show where the evidence runs out.
3. **Finish a review on two devices.** Exercise owner and guest corrections, expired links, offline edits and reconnection. Confirm that a changed term requires a fresh decision and a private note never enters the shared proposal.
4. **Follow a correction to delivery.** Compare the next proof against the agreed version. Preserve what was checked before, make the changed detail easy to find and suppress reminders once the work closes.

## Under consideration

- Optional spoken explanations for personal reviews, with a visible cost and privacy choice before any cloud request.
- Reusable checks for recurring design, print and field work.
- Shared capture only after everyone agrees. Test refusal, late arrivals, withdrawal, interruption and deletion first. Keep the written path usable with camera and microphone permissions denied.

Timing depends on the release checks above. [Read the specification](spec.md#build-order-and-release-tests) or [report a problem](https://github.com/ramihollings/TaskThread/issues). Use an example you can share publicly and leave out client material and credentials.
