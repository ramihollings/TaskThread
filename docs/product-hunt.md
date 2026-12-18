# Task Thread launch kit

[Open Task Thread](https://task-thread-e8aad.web.app/) · [Try your own brief](https://task-thread-e8aad.web.app/#new) · [Watch the feedback](https://task-thread-e8aad.web.app/demo/)

## Product Hunt listing

**Name**

Task Thread

**Tagline**

Catch changes between the brief and the delivery

**Description**

You agreed on $4,500. The invoice says $4,950. Task Thread flags the difference, puts the original request beside the delivery and helps you draft a correction. Try the sample, paste your own brief or replay a client’s feedback. The browser review runs in your tab without signup or uploads.

**Suggested topics**

Productivity, Freelance, Design Tools

## First comment from the maker

Hey Product Hunt 👋

I built Task Thread for the last five minutes of a project, when someone asks, “Are we good to go?”

Try the print order first. Tap **Check delivery** and look at the total. Mark the price **Needs a fix**, confirm the other three items, and you’ll get a reply you can edit.

Then try **Video demo**. A client points to a label and says, “Actually, use this one instead.” Switch takes. The words stay the same, but the right answer changes. On the last take, there isn’t enough evidence to say yes.

You can bring a brief of your own. The browser uses local text checks, and you can mark moments in a clip you have permission to use. You decide what matches and what to send.

What’s the last detail you caught just before signing off on a job? I’d love to know where you would have wanted Task Thread to look.

## Walkthrough

| Time | Show | Point to make |
| --- | --- | --- |
| 0–3 s | The North Pier brief and Harbor Press invoice | Would you sign off on this order? |
| 3–7 s | **Check delivery** | The invoice is USD 450 higher. Both amounts stay visible. |
| 7–10 s | **Needs a fix** for price and **Matches** for the rest | A person makes each decision. |
| 10–15 s | The editable draft | Change the wording, include both prices if appropriate, then copy. Nothing sends itself. |
| 15–24 s | [Video example](https://task-thread-e8aad.web.app/demo/check#clip=A) → **Check delivery** → **Compare checks** → **Replay 0:04** | The pointer chooses the moon. The delivered label still has the sun. The sample uses prepared notes and synthetic audio. |
| 24–30 s | [Use my own brief](https://task-thread-e8aad.web.app/#new) | Paste a real request and see the same review flow. |

## Gallery captions

1. Compare the request with the work you received.
2. See where the price changed and check the original invoice.
3. Draft a correction without sharing your private notes.
4. Replay the exact moment the client changed direction.
5. Hear the same words over three different gestures.

## Demonstrate saved findings

Open [Take A](https://task-thread-e8aad.web.app/demo/#take=A) and make a prediction. Once the [three recordings have verified results](agreement-evidence.md#saved-astra-reviews-for-product-hunt), choose a timestamp under **Saved Astra review**. Switch to the sample checklist to see the prepared answer. Repeat with B and C. The web demo makes zero live model calls. If no saved review appears, describe the walkthrough as scripted.

Use this line only after verifying the deployed recordings.

> We ran GPT-6.3 Astra on three recordings with identical narration. Play back its saved findings, then switch takes to see what a different gesture changes. On Android, you can connect an eligible OpenAI API key to check your own work. OpenAI bills your account for those requests.

## Before publishing

- Use the public browser link as the primary destination. The signed Android build is for ARM64 testing and requires GitHub sign-in to retrieve from Actions.
- The browser keeps work in the tab. Save a text copy before reloading. The file includes all review text and decisions. Media stays out of the file. An Android private check stays in its device profile.
- The browser flags literal changes in English prices, dates and quantities. It can miss changes or flag formatting differences. Users review images and mark their own clips manually.
- Review the [draft privacy notice](https://task-thread-e8aad.web.app/privacy) and confirm publisher details, contact information and the applicable terms before a public campaign.
- For the [Astra Challenge](https://www.producthunt.com/contests/gpt-6-3-astra-challenge), confirm the current submission rules and timing in the contest portal. The public examples use prepared answers. Avoid claiming live Astra processing or contest qualification based on them.
- For a model-powered demonstration, verify access, data handling and billing first. Follow the [launch checklist](agreement-evidence.md#operator-checklist). Use only the synthetic samples for the first run. Check that A catches the wrong symbol, B matches, and C asks for clarification. Capture the actual results and disclose the route used. The current Google pilot accepts confirmed terms and a still image. Video requires a separately authorized direct route.
