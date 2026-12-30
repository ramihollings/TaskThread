# Task Thread · Private knowledge agent

[Android 0.55.0 guide](README.md) · [Product specification](../spec.md) · [Phone checks](testing-handoff.md)

**Save something once. Ask in your own words. See where the answer came from and decide what to do next.**

Anyone should be able to save an idea and find it again before choosing a model, signing in or paying for a request.

## One assistant

| Surface | Job |
| --- | --- |
| Home | Save a thought, ask privately or open an editable chat. Show a single useful connection after a save. Keep approvals and time-sensitive work visible. |
| Inbox | Use + for email, RSS and Connections. Ideas suggests related material. Today shows tasks and recordings. Review approvals above the tabs. |
| Library | Search Notebook, browse Files and Media, or open Projects for tasks and agreements. Project boundaries still apply. |
| More | Find specialist tools and settings. Open Settings → Assistant settings to configure providers and local models. |

The Loop & Knot avatar stays the common identity. A visible action should reflect real work. Never start the microphone, publish a note, send a message or create a task just because a suggestion appears.

## Try the first minute

1. Enter “Ravens recognize familiar faces #birds #memory” on the welcome screen. Tap **Review knot**, read the preview and confirm **Save to 2 threads**. Leave the field empty and tap **Start privately** if you prefer to begin on Home.
2. A thread is a topic. A knot is one original note or saved story. Tap **#birds** on the map. Follow **#memory** beneath the knot. Both point to the same original. Tap it to read or edit it in Notebook.
3. Add another thought on Home. Use tags if you like. Thread also looks for familiar subjects and repeated words. Tap **Your knowledge** to see all knots, including ungrouped ones. Unsaved feed stories, recordings, chats and project files stay off the map.
4. Choose **Ask about these knots** and select specific excerpts. Each can be marked **Needs verification**. **Review in Chat** prepares a question about connections or gaps. Check your draft before sending. If you choose a cloud model, its provider receives what you send and may charge for the request. The map and private recall need no model.

You can [pin up to four threads](living-threads.md#pin-a-topic-to-home) to keep familiar topics near the avatar. Open a topic through **Your knowledge** to manage its pin. Choose **Linked** to see just the knots carrying two or more different tags.

## Bring in a source

- **Link or text** · Paste into the welcome screen or Home and tap **Review knot**. Check the address, including any private query details. Task Thread never loads the page to create a bookmark.
- **File** · Tap **Choose a file** on the welcome screen or **+ → File** in the app. Choose a local text file, DOCX, text-based PDF, Markdown, code, data, HTML or EML file up to 10 MiB. For unsupported formats, review a filename and description. The original stays where it is. The preview covers the first 12,000 extracted characters. Pick a part, then use **Edit excerpt** to shorten it. Only the filename, approved excerpt and tags become a note. Use Documents to index a complete supported text document.
- **Android Share** · Choose Task Thread. For links and text you can **Add to reading inbox** or **Review knot**. You can go back to the shared item or use its other actions. Text from images requires a separate on-device reading step.

Confirm **#inbox**, tap an existing thread or enter a name such as **oceans**. Clear the field to save without an extra tag. For inline tags, edit the source text to change them. Confirm the destination shown on the button. Each saved note can contain up to 4,000 characters including tags. Notebook sync settings apply after confirmation.

## Reading inbox

Open **Inbox → Reading**. The **+** in the dock opens the same six options from any tab. You can read and organize here before deciding what belongs in your knowledge map.

| Start with | What to try |
| --- | --- |
| An article | Choose **+ → Link or text**, paste a public HTTPS link and preview it. **Add to inbox** keeps the bookmark locally. Open it and choose **Read article** to contact the publisher. **Keep offline** saves the extracted text. If the article advertises a same-site RSS or Atom feed, you can review the address and follow the publication. |
| A feed | Choose **+ → Feeds**. Use a public HTTPS feed address or a topic. Topics go to Google News. **+ → Feeds → Feed lists · OPML** lets you paste a list and approve feeds one at a time. Review the addresses before sharing an OPML export. Search feeds and private-looking addresses are omitted. |
| A newsletter | Tap **+ → File** and select an EML or HTML file to preview it offline. Or select **+ → Mail** to read recent messages from your own mailbox. **Newsletters** collects EML files and messages identified by mailing-list headers. |
| A PDF | Use **+ → File** for a short preview. For page search, choose **Library → Files → Manage documents** and import a text-based PDF in Documents. Type at least three characters in inbox search. Open a result to read the matching page, then use **Next** or **Previous**. The inbox remembers your last page. Project-linked documents stay outside the inbox. |
| An image | Use Android Share from the gallery, tap **Read text on device**, correct the words and add them to the reading inbox. The picker can keep a reference to a picture without copying its pixels. |

**Read and connect.** Tap a headline or cover. Adjust the type size, find a phrase, or tap a passage to see **Clip to knot**. A selected downloaded voice can read a passage aloud. Inspect the source, trim the quote, choose a thread and confirm. Try opening that thread on Home. An incoming story that matches an existing topic can show its tag before you open it.

**Read one passage at a time.** In an item with several passages, choose **Focus reading**, or tap a passage and choose **Focus here**. Step through the text with **Previous passage** and **Next passage**. Use **Wide line spacing** or the size controls for comfort. Choose **Exit focus** to return to the article. Layout preferences stay on this device.

**Try your brief.** Add three unread items outside your mailbox. Open **Your reading brief** to see up to three picks, with priority for thread matches and starred or deferred reading. The list refills from your inbox as you read. Choose **Back to all reading** to leave it.

**Organize.** Open an item, choose **Reading options → Add to folder**, type a name and tap **Save folder**. Select **Folders** above the list to browse. To move or remove an item, open it and tap its folder name. Filed feed summaries stay available when a publisher updates the feed. Mail folders only last for the session.

**Check public feeds in the background.** Open **+ → Feeds → publisher** and switch on **Background** for up to four sources. Android checks approximately twice daily on unmetered networks with sufficient battery and storage. Reopen the inbox for saved updates. Unfollow a feed or turn off its switch to stop. **Stay on this device** clears all background feed permissions.

**Keep your place.** Star a piece, bookmark it for **Later**, or archive it. Tap **Undo** or use **Archive** to restore it. A star or Later pin retains a feed summary when the feed rolls over. Use **Keep offline** for the article text. **Remove local copy** removes the explicit import or offline copy. A feed entry or saved knot may still appear from its original source. Search covers local text and titles, recent mail previews and up to four matching personal document passages. Choose **Compact list** for smaller covers.

**Control images.** Artwork is drawn on the phone. Tap **Show image** for a publisher image. In **Inbox settings**, turn on **Load story images** to allow automatic previews for the first three entries of the current view. Image hosts can see the request. Public previews are cached in memory. Mail never loads remote images. **Stay on this device** blocks these external reads.

![Locally drawn inbox covers and compact thumbnails for articles, files and email](reading-covers.png)

*Examples of the large covers and compact thumbnails rendered from the app’s own vector artwork.*

### Connect mail on Android

1. Open **+ → Mail**. Enter your email address and check the provider hostname. For a custom domain, enter the public IMAP hostname shown by your mail provider.
2. Use a dedicated app password from that provider. Task Thread connects directly over TLS on port 993. A successful login goes into Android secure storage. This connects one mailbox independently of your Task Thread account. Providers requiring OAuth alone need a future sign-in option.
3. **Connect & check mail** reads previews of up to 25 recent Inbox messages. Refresh manually for new mail. Reading leaves server flags untouched. Some encrypted, oversized and attachment-only messages have no readable preview. Use **Write email** to compose a draft. **Review in mail app** hands it off. Check the sending account, subject and text before sending. Reply opens an external draft. Closing Task Thread can discard unsent text.
4. Mail previews and their flags last for this session. **Disconnect email** clears them and removes the local login. To revoke the app password itself, use the provider’s settings. A passage you deliberately saved remains in Notebook and follows your existing sync choices.

### Before using personal material

Try fictional mail and documents first. The reading queue and article text use the app’s local storage. They are outside Notebook sync and agent exports. Android stores local copies and pinned summaries in individual SQLite records. Keep original documents and messages. Only a confirmed knot enters Notebook from the reader. Read the whole preview, including any sender, URL or private query, before confirming.

## Find something related

Open **+ → Feeds** and follow a public feed. [Thread matches](connections.md#thread-matches) compares downloaded headlines and excerpts to your saved knowledge. If a story connects, open the match in Inbox → Ideas or on Home. Review the shared words and the original note. Edit the excerpt, connect a tag and choose **Save knot**, or skip it. Matches work with cached stories in airplane mode. In **+ → Feeds**, each feed has its own switch for matches and an optional daily check when Home opens.

## Share a selection with another agent

On Android, ask privately about birds and tap **Choose excerpts for an agent**. Start with an empty selection. Select passages you have permission to share. Mark uncertain observations **Needs verification**. Save the selection to a private location with the system picker.

The [local connector guide](../tools/thread-knowledge/README.md) includes a fictional example, MCP configuration and test instructions. A second agent can search and cite the selected material. It cannot edit your library through the connector. This is a snapshot. An agent or cloud folder can retain copies, and later phone edits do not reach them. Review the exact text for personal information before saving. The unencrypted export includes source kind, available date, document page and any verification flag. Search questions and model answers stay out.

## Find the original and follow through

1. On Home, enter “The cabin deposit is $320. Pay by January 12.” Tap **Review knot** and confirm the save. Save another note about the cabin and open the suggested connection. No manual tagging is required.
2. Ask “How much was the cabin deposit?” and tap **Ask privately**. Look for up to five original excerpts with dates and source controls. Open the note or a matching page in a personal document. A task includes its actual due date when set.
3. **Answer on device** appears when a local model is loaded. It receives the question and bounded excerpts only. The answer must reference a supplied excerpt, include a literal quote and pass a numeric consistency check. These checks cannot guarantee interpretation. Read the evidence before acting. When the model fails, the original matches remain.
4. Tap **Draft task** on a note or document passage. Edit the wording and date, then save or cancel. Nothing gets assigned, scheduled or sent by the lookup. A saved task follows the workspace sync setting.
5. Choose **Done** to clear the question. Open **Notebook** to edit or delete a note. At the bottom of the unfiltered Notebook, **Export Notebook** saves a readable text copy of notes and saved stories through Android’s file picker. It is an unencrypted export, with no automatic restore.
6. For a client handoff, use **Home → … → Start recap** or **Library → Projects → Agreements**. The written path works with recording permissions denied.

## Privacy and limits

- **Personal search** includes Notebook notes, saved story titles and excerpts, open unfiled tasks without an attached source, and searchable pages from unlinked documents. Project documents and tasks are filtered before retrieval. If project information cannot be verified, leave those categories out. Chat, assistant memories, private recaps, raw recordings, transcripts, Dots, unsaved news and external websites stay outside this search.
- **Processing** happens on the phone. Text retrieval needs no model. MiniLM is optional for notes, stories and tasks. Document passages use text search. Questions and generated answers stay in temporary UI state. The answer path cannot route to a remote model or use tools. Editing, leaving the screen or changing sources cancels pending work. Chat, external article links and exports are separate choices.
- **Storage** uses the existing local Notebook. On Android, [Living Threads](living-threads.md) stores per-item records in SQLite. The 4,000-character note limit and 32 subscriptions still apply. Search uses a short question up to 512 characters. Android backup rules exclude the AsyncStorage databases that also hold preferences, along with sync snapshots. Other data such as chats can remain eligible for system backup. A phone loss or uninstall can lose unsynced notes. This version makes no claim of an encrypted vault or secure erasure.
- **[Personal cloud sync](personal-cloud.md)** uses your own encrypted file. Notes, subscriptions and saved stories sync after consent. Private questions, pins and original files stay on the phone.
- **Firebase** remains optional in configured Android builds. **Settings → Data & privacy → Account & sync → Sync only Notebook and feed** asks for explicit consent on each phone. The existing interests channel carries notes, saved stories, links, feed URLs and topics together. Sources may be refreshed on linked devices. This option skips the full workspace categories and the two-minute poll. Sync checks run on activation, sign-in or connectivity-policy changes and **Sync now**. Pausing leaves existing copies. Edits and deletions propagate. Firestore access is account-scoped and data is not end-to-end encrypted. Firebase usage can incur charges. No new scheduled service is required.
- **Public builds** keep publisher Firebase and shared model credentials disabled. Sign-in, scheduled briefings and cloud AI are independent of this search. Permission from everyone being recorded is required for meeting capture.

## Next product decisions

Android already supports [reviewed collections, source history and encrypted exports](living-threads.md). The [roadmap](../ROADMAP.md) tracks additional work, including the access controls needed for live agent access.

1. **Make answers trustworthy in messy notebooks.** Test later corrections, contradictory notes, amounts, partial evidence and unanswered questions. Check that an earlier or uncertain source stays out of private answers until the user reverses a correction.
2. **Offer a project-specific question.** Explicitly select one project. Include only that project's linked sources, with page, timestamp or message links. Start with user-approved transcript passages. Never widen the scope silently.
3. **Protect and move the library.** Test the existing limited sync on two physical phones with synthetic data, airplane mode, simultaneous edits, wrong account, sign-out, deletion and interrupted restore. Separate notes from subscriptions, validate recovery and measure Firestore reads and bytes before wider access. Check encrypted backup and restore with a wrong passphrase and an interrupted migration.
4. **Make follow-through helpful.** Link an approved task back to its note or specific page and surface it at the right time. Ask whether the suggestion helped. Keep feedback and dismissal local unless the user chooses to share.

## Phone checks before release

1. On a clean install in airplane mode, paste a link, cancel once and confirm that the draft survives. Save it to a new topic, restart and reopen the exact address in Notebook. Check TalkBack, large text and the keyboard on a small screen.
2. Use both the picker and Android Share with local TXT, DOCX and text-based PDF files. Review a later part, edit the excerpt and verify the saved filename and text. Check canceled selection, a scanned PDF, revoked access, a file over 10 MiB and temporary file cleanup.
3. On an existing installation, confirm older notes and optional connections remain usable. Verify no unexpected network requests during local intake. Check sync disclosures in an independently configured test build.

### Inbox checks on a phone

- Try the full inbox with large text, TalkBack, light and dark themes and reduced motion. Toggle compact view, archive and restore an entry, then return through the Inbox tab.
- Read a story, keep the text and reopen it after restarting in airplane mode. Try a duplicate tracked URL, an unreadable page, a list containing a private feed, and a failed refresh. Check that a blocked image never contacts a host.
- Use a test mailbox with an app password. Verify TLS failures, manual refresh, unchanged unread state, an image-only email and a newsletter. Cancel a reply in the mail app and verify nothing was sent. Disconnect and restart. Only an explicitly saved passage should remain.
- Import a multi-page PDF. Search for a phrase on page two and clip it. Link the document to a project and verify its pages disappear from inbox search.

## Release evidence to collect

Give five people a small fictional library and ask each to find a price, locate the source, identify an unresolved change and draft a follow-up in airplane mode. Record whether they found the right passage without help, time to first useful result, wrong numbers, mistaken approvals and unexpected connections. A cross-project disclosure, unapproved network request or silently created task blocks release. Then repeat with a small on-device model, an active remote provider, large text, TalkBack, a background interruption and a low-memory phone. Test export cancellation, inspect the resulting file, and verify the backup rules on Android 11 and Android 12 or later.

## Where this came from

- The [November 16 design review](https://github.com/ramihollings/TaskThread/blob/72f3065b37d0b50de0808686bf952bc95c22e644/docs/superpowers/specs/2026-11-16-local-workspace-premium.md) described a private workspace with local models, cited document answers, scoped memory and projects connecting tasks, meetings and conversations.
- The [December 13 walkthrough](https://github.com/ramihollings/TaskThread/blob/e04ec60a752bf28a5c54c69d302402f5c5f00c51/README.md#6-build-a-personal-notebook) described the second brain in practice. Android share intake, editable notes, saved stories, automatic groups, related items, optional MiniLM search and a single older note worth revisiting were already present.
- The [December 14 specification](https://github.com/ramihollings/TaskThread/blob/af5f2652caa1332154be4a454d62f1adb4667d88/spec.md) explored a specific job. Remember what people agreed on, distinguish suggestions from requirements and check a delivery. Preserve this workflow, including consent, revisions and human review.

The walkthrough above covers the [Android test build](../README.md#get-task-thread). The browser examples still demonstrate the earlier agreement workflow.
