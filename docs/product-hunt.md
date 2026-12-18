# Task Thread launch kit

[Interactive demo](https://task-thread-e8aad.web.app/demo/) · [Narrated walkthrough](https://task-thread-e8aad.web.app/demo/walkthrough.mp4) · [Try your own brief](https://task-thread-e8aad.web.app/#new) · [Roadmap](../ROADMAP.md)

## Product Hunt listing

**Name**

Task Thread

**Tagline**

Catch missed design changes in client feedback videos

**Description**

A client points to a design and says, “Actually, use this one instead.” Did the designer get it right? Play three clips with identical audio, make your call and hear Task Thread explain the result. Replay the exact moments GPT-6.3 Astra flagged in each saved review. Then check your own brief locally in your browser, free and without an account.

**Topics**

Artificial Intelligence, Freelance, Open Source

## First comment from the maker

Hey Product Hunt 👋

I built Task Thread for the last five minutes of a project, when someone asks, “Are we good to go?”

Try Take A before you look at the saved review. Then play B and C. The client says exactly the same words each time. All that changes is where they point.

I gave GPT-6.3 Astra each recording and the same finished coffee label. Tap a timestamp to check what it saw. My favorite is Take C, where the most helpful thing the assistant can do is ask a question.

The clips are synthetic and the Astra reviews are saved. You can try the demo without an account, check your own brief locally in the browser, or connect an eligible OpenAI API key on Android for a paid review. Task Thread is open source.

What’s the last detail you caught just before signing off on a job?

## Walkthrough

[Watch the 53-second video](https://task-thread-e8aad.web.app/demo/walkthrough.mp4). The synthetic client uses OpenAI’s Marin voice. Cedar narrates the walkthrough and the short summaries available through **Hear Thread**.

| Time | What to look for |
| --- | --- |
| 0–3 s | Three clips, identical words and one delivered design. |
| 3–15 s | [Take A](https://task-thread-e8aad.web.app/demo/#take=A). The client points at the moon. The designer delivers the sun. |
| 15–20 s | Choose **Needs edits**. Listen to the summary, then inspect the evidence. |
| 20–33 s | [Take B](https://task-thread-e8aad.web.app/demo/#take=B). The pointer moves to the sun. All three details match. |
| 33–46 s | [Take C](https://task-thread-e8aad.web.app/demo/#take=C). The cursor stays between the labels. Astra asks which one the client intended. |
| 46–53 s | **Draft a question** opens an editable note. Nothing sends automatically. |

## Gallery captions

1. Which label did the client point to?
2. Replay the exact moment the request changed.
3. Ask for clarification when the evidence is ambiguous.
4. Turn a recording into a checklist.
5. Catch a price change in the browser workspace.
6. Review the correction before you send it.

## How GPT-6.3 Astra fits

A transcript gives you “use this one instead” but loses where the client pointed. For the demo, we gave GPT-6.3 Astra three recordings with identical speech and the same finished label, without captions or an answer key. It checked what the client said and pointed to against the delivery, then returned timestamped findings. In A it caught the wrong design. In B it confirmed the match. In C it asked which design the client meant. Visitors can make their own call, then replay the evidence behind each saved review without an account or a live API call.

## Demonstrate saved findings

Each recording uses the same synthetic narration. Task Thread sent the clip and proof to GPT-6.3 Astra without captions or an answer key. Astra flagged the mismatch in A, matched the design in B and asked for clarification in C. It also verified NORTH PIER and DECAF on all three proofs.

Tap a timestamp under **Saved Astra review** to replay its source. Expand the row to inspect the feedback and the proof. **See sample checklist** switches to the prepared guide. The web demo makes zero live model calls. [Review the recorded results](https://task-thread-e8aad.web.app/demo/replays.json).

## Before publishing

- Use the interactive demo as the primary destination. The signed Android build is for ARM64 testing and requires GitHub sign-in to retrieve from Actions.
- The browser keeps work in the tab. Save a text copy before reloading. The file includes all review text and decisions. Media stays out of the file. An Android private check stays in its device profile.
- The browser flags literal changes in English prices, dates and quantities. It can miss changes or flag formatting differences. Users review images and mark their own clips manually.
- Review the [draft privacy notice](https://task-thread-e8aad.web.app/privacy) and confirm publisher details, contact information and the applicable terms before a public campaign.
- For the [Astra Challenge](https://www.producthunt.com/contests/gpt-6-3-astra-challenge), check current submission rules, eligibility and timing. Describe the web experience as playback of saved GPT-6.3 Astra findings. The three synthetic examples demonstrate the workflow. They do not establish general accuracy.
- The [launch checklist](https://github.com/ramihollings/TaskThread/blob/main/docs/agreement-evidence.md#operator-checklist) explains the separate operator process. Public playback needs no launch key.
