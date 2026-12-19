# Task Thread · Private knowledge agent

*Working specification · December 19, 2026 · Android source branch*

**Save something once. Ask in your own words. See where the answer came from and decide what to do next.**

Anyone should be able to save an idea and find it again before choosing a model, signing in or paying for a request.

## One assistant

| Surface | Job |
| --- | --- |
| Home | Save a thought, ask privately or open an editable chat. Show a single useful connection after a save. Keep approvals and time-sensitive work visible. |
| Activity | Review decisions, deadlines and recordings. Use Feed to follow chosen sources and Ideas to revisit something relevant. |
| Projects | Find original files, media, Notebook entries, project tasks and agreements. A project boundary governs what can be retrieved together. |
| Explore and Settings | Find specialist tools, choose models, manage data and connections. Everyday capture and recall work with no account. |

The Loop & Knot avatar stays the common identity. A visible action should reflect real work. Never start the microphone, publish a note, send a message or create a task just because a suggestion appears.

## Try the first minute

1. Enter “Ravens recognize familiar faces #birds #memory” on the welcome screen. Tap **Review knot**, read the preview and confirm **Save to 2 threads**. Leave the field empty and tap **Start privately** if you prefer to begin on Home.
2. A thread is a topic. A knot is one original note or saved story. Tap **#birds** on the map. Follow **#memory** beneath the knot. Both point to the same original. Tap it to read or edit it in Notebook.
3. Add another thought on Home. Use tags if you like. Thread also looks for familiar subjects and repeated words. Tap **Your knowledge** to see all knots, including ungrouped ones. Unsaved feed stories, recordings, chats and project files stay off the map.
4. Choose **Ask about these knots** and select specific excerpts. Each can be marked **Needs verification**. **Review in Chat** prepares a question about connections or gaps. Check your draft before sending. If you choose a cloud model, its provider receives what you send and may charge for the request. The map and private recall need no model.

## Bring in a source

- **Link or text** · Paste into the welcome screen, Home or Notebook and tap **Review knot**. Check the address, including any private query details. Task Thread never loads the page to create a bookmark.
- **File** · With an empty field, tap **Choose a file** or the paperclip on Home. Choose a local TXT, DOCX or text-based PDF up to 10 MiB. The preview covers the first 12,000 extracted characters. Pick a part, then use **Edit excerpt** to shorten it. Only the filename, approved excerpt and tags become a note. Use Documents to keep the whole file.
- **Android Share** · Choose Task Thread, then **Review knot**. You can go back to the shared item or use its other actions. Text from images requires a separate on-device reading step.

Confirm **#inbox**, tap an existing thread or enter a name such as **oceans**. Clear the field to save without an extra tag. For inline tags, edit the source text to change them. Confirm the destination shown on the button. Each saved note can contain up to 4,000 characters including tags. Notebook sync settings apply after confirmation.

## Find something related

Open **Activity → Feed** and follow a public feed. [Thread matches](connections.md#thread-matches) compares downloaded headlines and excerpts to your saved knowledge. If a story connects, open the match in Activity or on Home. Review the shared words and the original note. Edit the excerpt, connect a tag and choose **Save knot**, or skip it. Matches work with cached stories in airplane mode. In **Sources**, each feed has its own switch for matches and an optional daily check when Home opens.

## Share a selection with another agent

On Android, ask privately about birds and tap **Choose excerpts for an agent**. Start with an empty selection. Select passages you have permission to share. Mark uncertain observations **Needs verification**. Save the selection to a private location with the system picker.

The [local connector guide](../tools/thread-knowledge/README.md) includes a fictional example, MCP configuration and test instructions. A second agent can search and cite the selected material. It cannot edit your library through the connector. This is a snapshot. An agent or cloud folder can retain copies, and later phone edits do not reach them. Review the exact text for personal information before saving. The unencrypted export includes source kind, available date, document page and any verification flag. Search questions and model answers stay out.

## Find the original and follow through

1. On Home, enter “The cabin deposit is $320. Pay by January 12.” Tap **Review knot** and confirm the save. Save another note about the cabin and open the suggested connection. No manual tagging is required.
2. Ask “How much was the cabin deposit?” and tap **Ask privately**. Look for up to five original excerpts with dates and source controls. Open the note or a matching page in a personal document. A task includes its actual due date when set.
3. **Answer on device** appears when a local model is loaded. It receives the question and bounded excerpts only. The answer must reference a supplied excerpt, include a literal quote and pass a numeric consistency check. These checks cannot guarantee interpretation. Read the evidence before acting. When the model fails, the original matches remain.
4. Tap **Draft task** on a note or document passage. Edit the wording and date, then save or cancel. Nothing gets assigned, scheduled or sent by the lookup. A saved task follows the workspace sync setting.
5. Choose **Done** to clear the question. Open **Notebook** to edit or delete a note. At the bottom of the unfiltered Notebook, **Export Notebook** saves a readable text copy of notes and saved stories through Android’s file picker. It is an unencrypted export, with no automatic restore.
6. For a client handoff, use **Home → … → Start recap** or **My agreements**. The written path works with recording permissions denied.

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

## Phone checks before release

1. On a clean install in airplane mode, paste a link, cancel once and confirm that the draft survives. Save it to a new topic, restart and reopen the exact address in Notebook. Check TalkBack, large text and the keyboard on a small screen.
2. Use both the picker and Android Share with local TXT, DOCX and text-based PDF files. Review a later part, edit the excerpt and verify the saved filename and text. Check canceled selection, a scanned PDF, revoked access, a file over 10 MiB and temporary file cleanup.
3. On an existing installation, confirm older notes and optional connections remain usable. Verify no unexpected network requests during local intake. Check sync disclosures in an independently configured test build.

## Release evidence to collect

Give five people a small fictional library and ask each to find a price, locate the source, identify an unresolved change and draft a follow-up in airplane mode. Record whether they found the right passage without help, time to first useful result, wrong numbers, mistaken approvals and unexpected connections. A cross-project disclosure, unapproved network request or silently created task blocks release. Then repeat with a small on-device model, an active remote provider, large text, TalkBack, a background interruption and a low-memory phone. Test export cancellation, inspect the resulting file, and verify the backup rules on Android 11 and Android 12 or later.

## Where this came from

- The [November 16 design review](https://github.com/ramihollings/TaskThread/blob/72f3065b37d0b50de0808686bf952bc95c22e644/docs/superpowers/specs/2026-11-16-local-workspace-premium.md) described a private workspace with local models, cited document answers, scoped memory and projects connecting tasks, meetings and conversations.
- The [December 13 walkthrough](https://github.com/ramihollings/TaskThread/blob/e04ec60a752bf28a5c54c69d302402f5c5f00c51/README.md#6-build-a-personal-notebook) described the second brain in practice. Android share intake, editable notes, saved stories, automatic groups, related items, optional MiniLM search and a single older note worth revisiting were already present.
- The [December 14 specification](https://github.com/ramihollings/TaskThread/blob/af5f2652caa1332154be4a454d62f1adb4667d88/spec.md) explored a specific job. Remember what people agreed on, distinguish suggestions from requirements and check a delivery. Preserve this workflow, including consent, revisions and human review.

This document combines those directions. The walkthrough below describes the development branch. The published 0.51.0 test APK and the browser examples still have their original behavior.
