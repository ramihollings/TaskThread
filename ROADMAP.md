# Task Thread roadmap

*Updated December 29, 2026 · [Product specification](spec.md) · [Phone walkthrough](docs/private-knowledge-agent.md)*

Task Thread helps people collect ideas and follow connections. A thread is a topic. Each knot holds one saved source and can connect several topics.

## Android 0.55.0 · Private connections and sync

Open **More** for Settings, Memories or Tools. The same search finds cloud sync, backups and assistant preferences. Try the [phone checklist](docs/testing-handoff.md#first-device-check-for-0550) before trusting the prerelease with real material.

| Available | Next evidence |
| --- | --- |
| [Personal encrypted sync](docs/personal-cloud.md) | Check a hosted Nextcloud account and a private Cloudflare deployment on two physical phones. Measure battery and transfer size. Check conflict recovery and airplane mode. |
| [Connect Link](docs/connections.md#connect-link-invitation) and personal Composio projects | Validate real OAuth scopes, returned metadata, cancellation and revocation on GitHub, Drive and Notion with disposable accounts. Compare request counts with service limits before inviting others. |
| Separate encrypted backups and an optional Firebase build | Check recovery after a phone change. Keep Firebase opt-in for independently configured builds and validate App Check on hardware. |

Keep the public APK free of publisher credentials and default cloud endpoints. Any wider sync scope or automatic import needs separate consent and a clear cost owner.

## Android 0.54.0 · Pinned threads and focused reading

The [test APK](README.md#get-task-thread) pairs the avatar map with a focused reader. Open the [walkthrough](README.md#walkthrough) to try both with sample data.

| Available in 0.54.0 | What to check next |
| --- | --- |
| Four pinned threads on Home, with a choice of which pin to replace | Reopen offline, change or delete a source and confirm no empty topics linger. Check that large text moves topics below the avatar. |
| Linked view for knots with several tags | Find the same source through two threads, edit it once and verify both references. Review the exact selections offered to Chat. |
| One-passage Focus reading, progress and local line spacing | Test article search, repeated text, a long PDF page, clipping and cancellation with TalkBack. |
| Light and dark glass controls, offline MIT notices and an illustrated guide | Check both themes, keyboard overlap, reduced motion and a cold start without a model or account. |

## Living Threads and local storage

The [Living Threads guide](docs/living-threads.md) covers the knowledge features introduced in 0.53 and carried forward into 0.54.

| In the test APK | Next release check |
| --- | --- |
| SQLite migration, local search and encrypted text backup | Upgrade a populated 0.52.1 test installation. Restore on a second phone. Check the 10,000-item search target on hardware. |
| Optional screenshot previews and OCR highlights | Check rotation, legibility, deletion and privacy with TalkBack on two screen sizes. |
| Followed questions and personal reference pages | Ask five readers to test for seven days. Check whether matches improve an existing thread. Confirm earlier evidence stays out of private answers. |
| Reusable agent collections and Markdown or JSON exports | Compare two clients, edit and delete originals, and re-review changes before export. |

**Next decisions.** Evaluate semantic image retrieval, manual thread merges, longer archives and separately approved live agent access after these checks. No publisher-funded inference, sync or relay is required. Keep optional Firebase experiments isolated. Evaluate user-owned storage only if people need cross-device sync.

## Core Android experience

- **Four destinations.** Write on Home, read in Inbox, find saved material in Library and manage tools under More. The glass dock keeps one illustrated + menu across all four destinations and honors reduced motion. Search opens the same destinations. One approval queue lives above Reading, Ideas and Today.
- **One provider setup.** Open More → Settings → Assistant settings to manage on-device models and cloud keys. The Chat menu only controls the conversation.
- **Android verification.** Check the ARM64 inference libraries and Hexagon backend symbols before uploading a test artifact. Test acceleration on a supported phone, and validate mail with a disposable account before relying on either in production.

- [Reading inbox](docs/private-knowledge-agent.md#reading-inbox) brings RSS and Atom, web pages, newsletters, personal documents and one optional IMAP mailbox into one reading list. Use illustrated or publisher covers, compact mode, local search, page resume, read later, stars, archive with undo and offline article text. Clip a passage into a thread with its source. Existing Feed subscriptions support OPML review and export.
- Paste text or a link, or choose a text-based PDF, DOCX, plain text, Markdown, data, code, HTML or EML file without signing in. Other formats can become file references. Review the source, select a thread and confirm the exact knot. Welcome, Home, Notebook and Android Share use the same review. The avatar anchors a map of real topics from notes and saved stories. Open any knot, follow another thread or browse **Your knowledge**.
- Ask privately across personal sources on the device. To explore a thread in Chat, pick up to five excerpts and review a draft. Chat can use a local model or an optional provider.
- Give another agent a reviewed file through the [MIT-licensed MCP connector](tools/thread-knowledge/README.md). It searches a chosen snapshot and has no live access to the library.
- [Connections](docs/connections.md) offers optional external readers using your own account or server. Review one knot, see a local thread suggestion and save it in Notebook. The desktop MCP companion also offers the approved file as a resource.
- **Thread matches** compare downloaded feed stories and manually requested Connections results with notes and bookmarks on the phone. See the evidence, edit the excerpt and approve a knot, or skip a story. Public feeds each have an optional daily check on Home. Connected accounts stay manual.
- **Reading brief and folders.** Three local picks balance thread matches, stars, Later and different publishers. File items into named folders and retain filed story previews across refreshes. Mail stays in memory. Write a draft and hand it to a mail app for review.
- **Personal curation.** Review suggested topics and similar knots before saving. The avatar has a brighter pearl, subtler reflections and more distinct expressions.
- **Background feeds.** Follow up to 32 sources. Enable Android background checks for up to four public feeds individually. The schedule is device-specific.

## Reading milestones

1. **Validate on Android.** Test the 12-hour schedule on unmetered networks, battery restrictions, unfollow and local-only revocation. Check that the brief surfaces useful reading and avoids repeating one publisher. Check scrolling, typography, reduced motion, TalkBack, picture loading, noisy HTML, scanned documents, large collections and Android Share on two phone sizes. Verify saved articles and bookmarks after a cold start offline.
2. **Verify real mail providers.** Use a test account with revocable app credentials. Check TLS, unchanged read state, message privacy, cancellation, offline access and disconnect. Validate provider-specific OAuth separately for accounts that disallow app passwords. Keep sending in the user’s mail app until outbound permissions are designed and tested.
3. **Scale local storage.** Measure the 32-feed limit and bounded offline queue. Measure the SQLite store and evaluate retention controls, larger archives and richer attachment support. Keep imports portable and remote tracking images blocked.

## Connections milestones

1. **Validate the first three apps and direct MCP on Android.** Use test accounts to verify sign-in, narrow scopes, request counts, cancellation and revocation. With Composio removed, confirm that MCP imports and old knots still work. Block release on any publisher-funded fallback.
2. **Validate matches and handle changes.** Measure how often people recognize the connection and keep a suggestion. Test daily opt-in, failed reads, local-only mode and revocation across devices. Add manual pagination, stable source references and side-by-side review for revised material. Preserve local corrections.
3. **Expand by demand.** Add independent readers through the open interface. Prioritize providers people actually collect from and test switching adapters without losing saved knowledge. Require explicit scope, a cost ceiling and a stop switch before offering scheduled checks of connected accounts.
4. **Keep actions separate.** Evaluate per-action approvals only after read access and revocation work reliably. Review what would leave the device, where it would go and whose account would pay.

## What we will build next

| Order | Deliverable | How we will know it works |
| --- | --- | --- |
| 1 | **Make the first minute useful on real phones.** Try a pasted link, multiline text and a local file with no account. Check Android picker and Share permissions, small screens, TalkBack, large text and returning users. | Four of five new testers can preview, save and reopen a knot in their chosen thread within 60 seconds in airplane mode. Canceling creates no note. No unexpected network request, permission, task or model setup. |
| 2 | **Improve curation.** Test replacement and undo on phones. Let people rename or dismiss an inferred topic and merge related threads. Keep source links on approved tasks. | A corrected fact replaces the earlier claim in future answers. Conflicting sources stay visible and a private note never enters another project. |
| 3 | **Curate for reuse.** Test refreshing an approved collection across two agent clients. Add a review inbox for proposed corrections. | A second client can cite the correct version, preserve uncertainty and find no excluded text. A proposed update needs a person's approval. |
| 4 | **Earn repeat visits.** Offer one optional briefing from chosen interests, saved material and actions. Include a source, a reason to care today and a way to dismiss or snooze it. | Repeated or dismissed suggestions stay quiet. A meaningful change can reopen a question with evidence. |
| 5 | **Offer bounded live access.** Grant one agent read access to one collection for a limited time, with an access log and a stop switch. | Test expiry, revocation, account changes and hostile saved text against two clients before any live library connection. Existing copies remain outside our control. |

**Optional Firebase work runs alongside these milestones.** Test two-device sync, conflicting offline edits, sign-out, deletion, account separation and backup recovery with fictional data. Separate notes from feed subscriptions. Measure reads, storage and costs before enabling any hosted service. Keep local capture, search, export and agent access independent of a paid account.

## Available now

The [Android 0.55.0 test build](README.md#get-task-thread) includes the reading inbox, mail, private knowledge map and first-knot flow. See [verification and remaining phone checks](docs/testing-handoff.md). The standalone app has no shared provider credentials or publisher Firebase connection.

## Other workflows

Keep tasks, reminders, chat, agreements, media and recording tools available when requested. Preserve consent before recording and keep a written path for people who decline. A suggestion is never a confirmed decision. Test revisions, disputed evidence and account boundaries before expanding shared work.

## Release checks

Test Android distribution with a private signing key and a registered release fingerprint. Exercise TalkBack, reduced motion, sign-out, airplane mode and an interrupted save on real devices. Inspect every field in a selected export. Verify that an unselected source cannot enter Chat or another agent's search. Keep App Check enabled for any configured Firebase build. Verify cost and recovery before offering hosted sync.
