# Task Thread launch kit

[Open Task Thread](https://task-thread-e8aad.web.app/) · [Try your own brief](https://task-thread-e8aad.web.app/#new) · [Try the Astra demo](https://task-thread-e8aad.web.app/demo/)

## Product Hunt listing

**Name**

Task Thread

**Tagline**

Catch changes between the brief and the delivery

**Description**

A client points and says, “Actually, use this one instead.” Did the designer get it right? Watch three clips with identical audio, make your call and compare it with GPT-6.3 Astra’s saved findings. Tap any timestamp to check the evidence. Then try your own brief in your browser without signing up.

**Suggested topics**

Productivity, Freelance, Design Tools

## First comment from the maker

Hey Product Hunt 👋

I built Task Thread for the last five minutes of a project, when someone asks, “Are we good to go?”

Start with the **Astra demo**. We gave GPT-6.3 Astra three short recordings and the same finished coffee label. The voice track is identical in all three. Only the pointer moves.

Try Take A and make your call before you look at the saved review. Tap a timestamp to check what Astra saw. My favorite is Take C, where the most useful thing the assistant can do is ask a question.

The recordings are synthetic. We ran each one once and saved the results. You can play them without an account. You can also check your own brief locally in the browser, or connect an eligible OpenAI API key on Android for a paid review.

What’s the last detail you caught just before signing off on a job? I’d love to know where you would have wanted Task Thread to look.

## Walkthrough

| Time | Show | Point to make |
| --- | --- | --- |
| 0–5 s | Play [Take A](https://task-thread-e8aad.web.app/demo/#take=A). | Watch the pointer when the client changes their mind. |
| 5–10 s | Choose **Needs edits** and open the discrepancy. | The client chose the moon, but the proof has the sun. |
| 10–16 s | Play [Take B](https://task-thread-e8aad.web.app/demo/#take=B) and choose **Looks right**. | The exact same words now describe the delivered proof. |
| 16–24 s | Play [Take C](https://task-thread-e8aad.web.app/demo/#take=C) and choose **Ask first**. | The pointer stays in the middle. Open the finding to see Astra’s question. |
| 24–30 s | Tap **Draft a question**. | Edit the message. Nothing sends itself. |

## Gallery captions

1. Compare the request with the work you received.
2. See where the price changed and check the original invoice.
3. Draft a correction without sharing your private notes.
4. Replay the exact moment the client changed direction.
5. Hear the same words over three different gestures.

## Demonstrate saved findings

Each recording uses the same synthetic narration. Task Thread sent the clip and proof to GPT-6.3 Astra without captions or an answer key. Astra flagged the mismatch in A, matched the design in B and asked for clarification in C. It also verified NORTH PIER and DECAF on all three proofs.

Tap a timestamp under **Saved Astra review** to replay its source. Expand the row to inspect the feedback and the proof. **See sample checklist** switches to the prepared guide. The web demo makes zero live model calls. [Review the recorded results](https://task-thread-e8aad.web.app/demo/replays.json).

## Before publishing

- Use the public browser link as the primary destination. The signed Android build is for ARM64 testing and requires GitHub sign-in to retrieve from Actions.
- The browser keeps work in the tab. Save a text copy before reloading. The file includes all review text and decisions. Media stays out of the file. An Android private check stays in its device profile.
- The browser flags literal changes in English prices, dates and quantities. It can miss changes or flag formatting differences. Users review images and mark their own clips manually.
- Review the [draft privacy notice](https://task-thread-e8aad.web.app/privacy) and confirm publisher details, contact information and the applicable terms before a public campaign.
- For the [Astra Challenge](https://www.producthunt.com/contests/gpt-6-3-astra-challenge), check current submission rules, eligibility and timing. Describe the web experience as playback of saved GPT-6.3 Astra findings. The three synthetic examples demonstrate the workflow. They do not establish general accuracy.
- The [launch checklist](https://github.com/ramihollings/TaskThread/blob/main/docs/agreement-evidence.md#operator-checklist) explains the separate operator process. Public playback needs no launch key.
