# Task Thread launch kit

> Archived agreement-review launch material. For the current Android knowledge assistant, see the [feature guide](feature-tour.md) and [installation instructions](../README.md#get-task-thread).

[Interactive demo](https://task-thread.subdued-ellipse.workers.dev/demo/) · [Field invoice](https://task-thread.subdued-ellipse.workers.dev/demo/field/) · [Narrated walkthrough](https://task-thread.subdued-ellipse.workers.dev/demo/walkthrough.mp4) · [Try your own brief](https://task-thread.subdued-ellipse.workers.dev/#new) · [Android app and requirements](https://task-thread.subdued-ellipse.workers.dev/android/) · [Roadmap](../ROADMAP.md)

## Product Hunt listing

**Name**

Task Thread

**Tagline**

Catch missed design changes in client feedback videos

**Description**

A client points to a design and says, “Actually, use this one instead.” Did the designer get it right? Play three clips with identical audio, make your call and hear Task Thread explain the result. Replay the exact moments GPT-6.3 Astra flagged in each saved review. Then check your own brief locally in your browser, free and without an account. The Android test build includes the design review and a fence invoice example alongside notes, files and tasks.

**Topics**

Artificial Intelligence, Freelance, Open Source, GitHub

## First comment from the maker

Hey Product Hunt 👋

I built Task Thread for the last five minutes of a project, when someone asks, “Are we good to go?”

Try Take A before you look at the saved review. Then play B and C. The client says exactly the same words each time. All that changes is where they point.

I gave GPT-6.3 Astra each recording and the same finished coffee label. Tap a timestamp to check what it saw. My favorite is Take C, where the most helpful thing the assistant can do is ask a question.

The clips are synthetic and the Astra reviews are saved. You can try the demo without an account, check your own brief locally in the browser, or connect an eligible OpenAI API key on Android for a paid review. Task Thread is open source.

You can also try the [fence invoice](https://task-thread.subdued-ellipse.workers.dev/demo/field/). The contractor billed $150 more than the quote. Add the signed change order and see how the right reply changes. That example uses local arithmetic.

On Android, both examples live alongside project files, notes, chat and tasks. The [Android tour](https://task-thread.subdued-ellipse.workers.dev/android/) explains what’s included in the test build. ChatGPT plan sign-in and cloud sync are coming soon.

For support, email editor@mr.technology.

What’s the last detail you caught just before signing off on a job?

## Walkthrough

[Watch the 53-second video](https://task-thread.subdued-ellipse.workers.dev/demo/walkthrough.mp4). The synthetic client uses OpenAI’s Marin voice. Cedar narrates the walkthrough and the short summaries available through **Hear Thread**.

| Time | What to look for |
| --- | --- |
| 0–3 s | Three clips, identical words and one delivered design. |
| 3–15 s | [Take A](https://task-thread.subdued-ellipse.workers.dev/demo/#take=A). The client points at the moon. The designer delivers the sun. |
| 15–20 s | Choose **Needs edits**. Listen to the summary, then inspect the evidence. |
| 20–33 s | [Take B](https://task-thread.subdued-ellipse.workers.dev/demo/#take=B). The pointer moves to the sun. All three details match. |
| 33–46 s | [Take C](https://task-thread.subdued-ellipse.workers.dev/demo/#take=C). The cursor stays between the labels. Astra asks which one the client intended. |
| 46–53 s | **Draft a question** opens an editable note. Nothing sends automatically. |

## Gallery captions

1. Which label did the client point to?
2. Replay the exact moment the request changed.
3. [Compare two calls and ask for clarification when the evidence is ambiguous.](../doc/screenshots/task-thread/compare-calls.png)
4. Turn a recording into a checklist.
5. Catch a price change in the browser workspace.
6. Review the correction before you send it.
7. Check two extra fence panels against a signed change order.
8. [Keep the next revision with your notes, files and tasks on Android.](../doc/screenshots/task-thread/android-0.51.0.png)

## How GPT-6.3 Astra fits

A transcript loses where the client pointed. I gave GPT-6.3 Astra three recordings with identical speech and the same delivered label, without captions or an answer key. Changing only the pointer produced three outcomes. It caught the wrong design, confirmed the right one, and asked for clarification when the gesture was ambiguous. Task Thread lets people replay the evidence behind each saved finding without a live API call.

## Demonstrate saved findings

Each recording uses the same synthetic narration. Task Thread sent the clip and proof to GPT-6.3 Astra without captions or an answer key. Astra flagged the mismatch in A, matched the design in B and asked for clarification in C. It also verified NORTH PIER and DECAF on all three proofs.

Tap a timestamp under **Saved Astra review** to replay its source. Expand the row to inspect the feedback and the proof. **See sample checklist** switches to the prepared guide. The web demo makes zero live model calls. [Review the recorded results](https://task-thread.subdued-ellipse.workers.dev/demo/replays.json).

## What visitors can try in 0.51

Ask a friend to make a call with **Share result** on Take C. Look at the separate “Maybe make the logo bigger” exercise, then try **Simulate client confirmation**. It illustrates the difference between an idea and a request. These labels are Task Thread’s addition to the saved reviews. The original nine Astra findings remain unchanged.

The browser offers **Give feedback** after each review. It opens an email draft. The [optional example counter](static-demo.md#completion-counts) records which sample reached the result. It cannot identify visitors or measure agreement. Private checklists have neither the counter nor a shareable result.

## Before publishing

- Use the interactive demo as the primary destination. Android 0.51.0 is a development-signed ARM64 test build and requires GitHub sign-in to retrieve from Actions. Feature the saved reviews, private checks and wider workspace. Label ChatGPT sign-in, sync and shared reviews as coming soon. The standalone APK has no publisher Firebase configuration.
- The browser keeps work in the tab. Save a text copy before reloading. The file includes all review text and decisions. Media stays out of the file. An Android private check stays in its device profile.
- The browser flags literal changes in English prices, dates and quantities. It can miss changes or flag formatting differences. Users review images and mark their own clips manually.
- Review the [draft privacy notice](https://task-thread.subdued-ellipse.workers.dev/privacy) and confirm publisher details, contact information and the applicable terms before a public campaign.
- For the [Astra Challenge](https://www.producthunt.com/contests/gpt-6-3-astra-challenge), check current submission rules, eligibility and timing. Describe the web experience as playback of saved GPT-6.3 Astra findings. The three synthetic examples demonstrate the workflow. They do not establish general accuracy.
- The [launch checklist](https://github.com/ramihollings/TaskThread/blob/main/docs/agreement-evidence.md#operator-checklist) explains the separate operator process. Public playback needs no launch key.
