# Task Thread roadmap

*Updated December 18, 2026 · [Try the demo](https://task-thread-e8aad.web.app/demo/) · [Watch the walkthrough](https://task-thread-e8aad.web.app/demo/walkthrough.mp4)*

Task Thread helps people check what arrived against what they agreed on. Every suggested correction should lead back to the evidence. The person reviewing the work decides what to send, approve or question.

## Available now

| Surface | What works | Boundary |
| --- | --- | --- |
| [Interactive demo](https://task-thread-e8aad.web.app/demo/) | Three identical voice tracks, three different gestures. Make a call, hear the summary and replay the exact moment behind each finding. | The examples are synthetic. The Astra results are saved. No model runs during playback. |
| [Browser workspace](https://task-thread-e8aad.web.app/#new) | Paste a brief, attach reference material, compare a delivery, mark timestamps and edit a follow-up. | Local rules flag changes to prices, dates and quantities. Review the visuals yourself. Export notes before closing the tab. |
| [Android 0.48.1](README.md#get-task-thread) | Start without an account, keep private checks and revisit earlier revisions. An eligible OpenAI project can review personal recordings or proofs. | Paid analysis is optional. A recording requires permission. The browser demo and personal API billing are separate. |

## On main for the next Android build

- The Android example uses the same three Marin recordings as the web demo. Cedar reads a short summary when you tap **Hear Thread**. Both voices are AI-generated.
- The avatar responds to playback. Changing examples, opening evidence or leaving the screen stops the summary.
- The Android sample uses a scripted checklist. The [web demo](https://task-thread-e8aad.web.app/demo/) also exposes the full [saved Astra findings](firebase/hosting/public/demo/replays.json).

[Android voice test steps](docs/testing-handoff.md#next-android-build--recorded-voice-checks)

## Next checks before wider release

1. **Test harder feedback.** Collect permitted examples with reversed layouts, natural speech, hidden pointers and cropped deliveries. Record missed discrepancies and incorrect approvals separately. Show where the evidence runs out.
2. **Finish a review on two devices.** Exercise owner and guest corrections, expired links, offline edits and reconnection. Confirm that a changed term requires a fresh decision and a private note never enters the shared proposal.
3. **Follow a correction to delivery.** Compare the next proof against the agreed version. Preserve what was checked before, make the changed detail easy to find and suppress reminders once the work closes.

## Under consideration

- Optional spoken explanations for personal reviews, with a visible cost and privacy choice before any cloud request.
- Reusable checks for recurring design, print and field work.
- Shared capture only after everyone agrees. Test refusal, late arrivals, withdrawal, interruption and deletion first. Keep the written path usable with camera and microphone permissions denied.

Timing depends on the release checks above. [Read the specification](spec.md#build-order-and-release-tests) or [report a problem](https://github.com/ramihollings/TaskThread/issues). Use an example you can share publicly and leave out client material and credentials.
