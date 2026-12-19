# Task Thread · Private knowledge agent

*Working specification · December 19, 2026 · Android source branch*

**Save something once. Ask in your own words. See where the answer came from and decide what to do next.**

The first audience is someone juggling personal and client work across screenshots, documents, quick thoughts and voice notes. They remember a detail but forget the app, filename or date. The first useful outcome is getting that detail back with evidence. People should get there before choosing a model, signing in or paying for a request.

## Where this came from

- The [November 16 design review](https://github.com/ramihollings/TaskThread/blob/72f3065b37d0b50de0808686bf952bc95c22e644/docs/superpowers/specs/2026-11-16-local-workspace-premium.md) described a private workspace with local models, cited document answers, scoped memory and projects connecting tasks, meetings and conversations.
- The [December 13 walkthrough](https://github.com/ramihollings/TaskThread/blob/e04ec60a752bf28a5c54c69d302402f5c5f00c51/README.md#6-build-a-personal-notebook) described the second brain in practice. Android share intake, editable notes, saved stories, automatic groups, related items, optional MiniLM search and a single older note worth revisiting were already present.
- The [December 14 specification](https://github.com/ramihollings/TaskThread/blob/af5f2652caa1332154be4a454d62f1adb4667d88/spec.md) explored a specific job. Remember what people agreed on, distinguish suggestions from requirements and check a delivery. Preserve this workflow, including consent, revisions and human review.

This document combines those directions. The walkthrough below describes the development branch. The published 0.51.0 test APK and the browser examples still have their original behavior.

## One assistant

| Surface | Job |
| --- | --- |
| Home | Save a thought, ask privately or open an editable chat. Show a single useful connection after a save. Keep approvals and time-sensitive work visible. |
| Activity | Review decisions, deadlines and recordings. Use Feed to follow chosen sources and Ideas to revisit something relevant. |
| Projects | Find original files, media, Notebook entries, project tasks and agreements. A project boundary governs what can be retrieved together. |
| Explore and Settings | Find specialist tools, choose models, manage data and connections. Everyday capture and recall work with no account. |

The Loop & Knot avatar stays the common identity. A visible action should reflect real work. Never start the microphone, publish a note, send a message or create a task just because a suggestion appears.

## Try the first minute

Open **Plan a trip** on the welcome screen. Read the two Lisbon notes. The train arrives at 7:15 pm and check-in closes at 6 pm. Thread shows a 75-minute gap and suggests checking late arrival with the host. Tap **Try an earlier train**. With a 4:30 pm arrival, the useful question changes to travel time. The avatar focuses when you explore an example. **Check a quote** offers a second example with a budget.

These are temporary local examples. They never enter personal search or sync. Use **Home → … → Connect sample notes** to repeat them. Choose **Start privately** for the workspace without setting up chat.

1. In an empty Notebook, save “Studio budget is $1,200.” on Home. Tap **Do you have a quote to compare?** Thread starts an editable second note with “Studio quote is $” and waits.
2. Finish and save “Studio quote is $1,450.” The quote is $250 over budget. Check the two originals, read the scope and currency assumption, then choose whether to draft a follow-up.
3. Try two different quotes for a separate subject, then save its budget. Thread should offer to review the possible matches together. Choosing a permanent replacement is planned.

These comparisons depend on recognizable words, one amount or time per note and a shared topic or tag. The fallback is a related note or private lookup. Check the original wording every time.

## Share a selection with another agent

On Android, ask privately about the studio and tap **Choose excerpts for an agent**. Start with an empty selection. Select the budget and quote. Mark the quote **Needs verification** if you still need to check whether it includes tax. Save the selection to a private location with the system picker.

The [local connector guide](../tools/thread-knowledge/README.md) includes a fictional example, MCP configuration and test instructions. A second agent can search and cite the selected material. It cannot edit your library through the connector. This is a snapshot. An agent or cloud folder can retain copies, and later phone edits do not reach them. Review the exact text for personal information before saving. The unencrypted export includes source kind, available date, document page and any verification flag. Search questions and model answers stay out.

## Find the original and follow through

1. On Home, enter “The cabin deposit is $320. Pay by January 12.” Tap **Save note**. Save another note about the cabin and open the suggested connection. No manual tagging is required.
2. Ask “How much was the cabin deposit?” and tap **Ask privately**. Look for up to five original excerpts with dates and source controls. Open the note or a matching page in a personal document. A task includes its actual due date when set.
3. **Answer on device** appears when a local model is loaded. It receives the question and bounded excerpts only. The answer must reference a supplied excerpt, include a literal quote and pass a numeric consistency check. These checks cannot guarantee interpretation. Read the evidence before acting. When the model fails, the original matches remain.
4. Tap **Draft task** on a note or document passage. Edit the wording and date, then save or cancel. Nothing gets assigned, scheduled or sent by the lookup. A saved task follows the workspace sync setting.
5. Choose **Done** to clear the question. Open **Notebook** to edit or delete a note. At the bottom of the unfiltered Notebook, **Export Notebook** saves a readable text copy of notes and saved stories through Android’s file picker. It is an unencrypted export, with no automatic restore.
6. For a client handoff, use **Home → … → Start recap** or **My agreements**. The saved examples are under **Try a sample review**. The written path works with recording permissions denied.

## Privacy and limits

- **Personal search** includes Notebook notes, saved story titles and excerpts, open unfiled tasks without an attached source, and searchable pages from unlinked documents. Project documents and tasks are filtered before retrieval. If project information cannot be verified, leave those categories out. Chat, assistant memories, private recaps, raw recordings, transcripts, Dots, unsaved news and external websites stay outside this search.
- **Processing** happens on the phone. Text retrieval needs no model. MiniLM is optional for notes, stories and tasks. Document passages use text search. Questions and generated answers stay in temporary UI state. The answer path cannot route to a remote model or use tools. Editing, leaving the screen or changing sources cancels pending work. Chat, external article links and exports are separate choices.
- **Storage** uses the existing local Notebook. It currently allows 150 notes of 4,000 characters, 40 saved excerpts and ten subscriptions within a shared storage limit. Search uses a short question up to 512 characters. Android backup rules exclude the AsyncStorage databases that also hold preferences, along with sync snapshots. Other data such as chats can remain eligible for system backup. A phone loss or uninstall can lose unsynced notes. This version makes no claim of an encrypted vault or secure erasure.
- **Firebase** remains optional in configured Android builds. **Settings → Account & sync → Sync only Notebook and feed** asks for explicit consent on each phone. The existing interests channel carries notes, saved stories, links, feed URLs and topics together. Sources may be refreshed on linked devices. This option skips the full workspace categories and the two-minute poll. Sync checks run on activation, sign-in or connectivity-policy changes and **Sync now**. Pausing leaves existing copies. Edits and deletions propagate. Firestore access is account-scoped and data is not end-to-end encrypted. Firebase usage can incur charges. No new scheduled service is required.
- **Public builds** keep publisher Firebase and shared model credentials disabled. Sign-in, scheduled briefings and cloud AI are independent of this search. Permission from everyone being recorded is required for meeting capture.

## Next product decisions

The [roadmap](../ROADMAP.md) covers reusable collections and the access controls required before live agent access. All of the following need further work.

1. **Make answers trustworthy in messy notebooks.** Test later corrections, contradictory notes, amounts, partial evidence and unanswered questions. Let people choose evidence, mark an item outdated and undo a correction. Show which version supplied an answer.
2. **Offer a project-specific question.** Explicitly select one project. Include only that project's linked sources, with page, timestamp or message links. Start with user-approved transcript passages. Never widen the scope silently.
3. **Protect and move the library.** Test the existing limited sync on two physical phones with synthetic data, airplane mode, simultaneous edits, wrong account, sign-out, deletion and interrupted restore. Separate notes from subscriptions, validate recovery and measure Firestore reads and bytes before wider access. Design encrypted backup, key recovery and verified restore before offering a vault.
4. **Make follow-through helpful.** Link an approved task back to its note or specific page and surface it at the right time. Ask whether the suggestion helped. Keep feedback and dismissal local unless the user chooses to share.

## Release evidence to collect

Give five people a small fictional library and ask each to find a price, locate the source, identify an unresolved change and draft a follow-up in airplane mode. Record whether they found the right passage without help, time to first useful result, wrong numbers, mistaken approvals and unexpected connections. A cross-project disclosure, unapproved network request or silently created task blocks release. Then repeat with a small on-device model, an active remote provider, large text, TalkBack, a background interruption and a low-memory phone. Test export cancellation, inspect the resulting file, and verify the backup rules on Android 11 and Android 12 or later.
