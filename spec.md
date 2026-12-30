# Task Thread product specification

**Private knowledge agent · December 29, 2026 · Android 0.55.0**

Task Thread is an open-source personal knowledge assistant. Its purpose is to help a person collect what catches their attention, understand how ideas relate and find the evidence again. A saved thought is useful on its own. It never requires a transaction, a task or a chat.

## Local knowledge on Android

- The [Living Threads walkthrough](docs/living-threads.md) defines the phone experience. Keep the four existing destinations. A saved thread supports a private question, cited passages, recurring concepts, explicit corrections and history. Suggestions compare downloaded feed text on this device.
- Under **Your knowledge**, offer topic search once there are more than eight threads. Show **Following** only when a question exists. Search followed questions by topic or prompt and put new matches first. Explain paused matching and muted feeds without requesting a network connection.
- Saving an image preview is a separate, off-by-default choice. Index reviewed text. Keep the preview and its word positions out of exports and sync.
- Store Android Notebook and reading records in a private SQLite database. Verify migration before retiring the old storage. Restore encrypted archives into an empty library with sync off. Never grant feed permissions from an archive.
- Agent collections remember references. An export requires a fresh review. Preserve the read-only MCP v1 contract and offer Markdown as a portable alternative. Live access, background agents and externally hosted storage remain outside this version.

## Threads and knots

A **thread** is a topic. A **knot** is one saved note, link, file excerpt or story. A knot can join several threads without duplicating the source. A person who saves an observation with #birds and #memory can enter through one subject, follow the other and open the same original.

The Android map uses the local Notebook and saved stories. Explicit tags take priority. Local grouping also recognizes recurring terms, shared sites and familiar subjects. Each recognized topic is a browsing aid. A shared term alone is insufficient evidence for a factual conclusion. Keep ungrouped sources in **Your knowledge**. Changing or removing a source updates the map without maintaining a second database.

### Returning to a topic

- The Home map has four visible positions. Order pinned threads first and fill any vacancies from the existing topic order. Pinning a fifth thread requires a specific replacement or cancellation. Unpinning only changes the layout. When the last source for a topic disappears, release its position.
- Pins are local Notebook preferences. Omit them from remote snapshots, portable backups and agent exports. A confirmed Home save briefly highlights only visible threads containing that new knot. Reordering or syncing the map never simulates a new capture.
- **Your knowledge → Linked** shows each knot carrying two or more distinct explicit tags once. Show its original and permit navigation to other topics. The filtered chat review still requires explicit selection and excludes earlier or uncertain evidence. An inferred connection alone cannot qualify a knot for Linked.
- Respect large system type, narrow layouts, reduced motion and disabled avatar movement. Preserve a still highlight and accessible topic controls without requiring the user to follow an animation.

## The first 60 seconds

These are usability targets for current Android source. Test them on real phones.

| Elapsed | What the person does | What Thread does |
| --- | --- | --- |
| 0–15 seconds | Paste a link or a thought, choose a file, or start with an empty library. | Explain threads and knots. Offer the same local path to everyone. No account, model, clipboard scan or provider setup. |
| 15–30 seconds | Review what was captured. | Show the source and the exact proposed note. Never open a pasted address. Allow trimming file text or returning to the draft. |
| 30–45 seconds | Confirm the thread or name one. | Show existing tags and optional local matches. Confirm the destination on the save button. Keep the preview available after a failed write. |
| 45–60 seconds | Return to the thread and read the knot. | Show actual saved topics around the avatar and the original in Notebook. Keep every knot accessible under **Your knowledge**. |

## Intake and review

The first experience is collecting knowledge. Keep provider-specific setup out of it. Use the same review for welcome, Home and Android shares. Preserve existing notes, tags, stories and connections.

| Input | What a person reviews |
| --- | --- |
| Link | The host and the address as pasted, including query and fragment. No title lookup, screenshot or web request. |
| Text | The original lines with surrounding whitespace removed. Keep inline tags. Allow returning to edit before saving. |
| File | TXT, DOCX, text-based PDF, Markdown, code, data, HTML or EML up to 10 MiB. Other formats can be saved as a filename and description. Use the bounded local attachment reader. Offer the first 12,000 extracted characters as selectable parts of up to 3,700. Disclose truncation. Keep the filename and the chosen excerpt. Never add the original file to Documents through this action. |

Offer **#inbox** when a new untagged knot has room. It is an editable suggestion. People can pick a previous tag, use a matched thread, enter a new name or clear the field to save without an added tag. Existing tags in the content stay visible. Apply the 4,000-character Notebook limit to the full proposed note. Saving requires one deliberate confirmation. Discarding leaves the collection unchanged. A saved note follows existing sync choices and remains usable with all providers disconnected.

Test the first save offline, with networking allowed and without credentials. Include cancellation, storage failure, oversized sources, duplicate taps and changing account or sync settings during review. Keep personal provider imports behind **Connections**. Reading sources have their own explicit permissions.

## Reading inbox

**Focus reading.** For content with multiple passages, open the chosen passage in context and show its position in the original text. Identical passages at different positions must remain distinct. Previous and Next stop at the ends of the current document page or item. Canceling a clip returns to the selected passage. Changing the source clears focus. Store text size and line spacing as device preferences. Do not store a history of focused passages or queries.

The [reading walkthrough](docs/private-knowledge-agent.md#reading-inbox) covers Android. Inbox opens on Reading. RSS is a filter on that list. An inbox entry is something to read. A knot is the part a person chose to keep.

- Combine RSS and Atom stories and bookmarks, local links and files, imported EML newsletters, personal Documents, and recent IMAP previews. Filter project-linked documents before page retrieval. Fail closed while scope is unknown. Merge web addresses using canonical public URLs and keep the source visible in review.
- Give articles a prominent cover. Use on-device art until an image is requested. Skip tiny tracking images, choose responsive renditions and use the bounded public HTTPS reader. Allow the first three previews in a view only by device opt-in. Never load remote email content.
- With three eligible unread items, offer a three-item reading brief. Prefer local thread matches, stars and Later, then recency. Vary publishers before repeating one. Exclude archived, read and mailbox items. Refill as items are read. No model call is needed.
- Allow one named folder per item, up to 36 characters. Filing a feed item pins its summary. Folder names, reading state and schedules are device-specific. Mail folders disappear with the previews.
- Support compact mode, unread state, stars, Later, archive and undo. Keep a pinned feed summary until the last pin is removed. Keep offline text only on request. Read an article without scripts, cookies or model calls. Offer an advertised same-origin feed for a separate follow decision. Accept and export a reviewed list of public feeds as OPML.
- Search the queue and matching personal document pages locally. Resume a document, adjust text size, search within the reader and play selected passages with supported downloaded voices. Show the exact quote and attribution before saving to a thread. A thread recommendation changes nothing until confirmed.
- Use a single optional read-only mailbox over verified IMAP TLS on port 993. Use an app password in secure device storage. Load up to 25 previews on sign-in or manual refresh. Never fetch attachments for display, alter server flags, or send mail. Keep new drafts in memory. Hand one validated recipient, subject and body to the chosen mail app on explicit review. Replies open externally. Keep previews and mail flags in memory and clear them on disconnect. Do not send them to Firebase, a model, MCP or Composio.
- Store imports, offline text, retained summaries and reading state locally. On Android use separate SQLite rows for each copy and page through the stored records. Keep mail previews and mail flags in memory. Surface failed writes without losing the previous state. Existing optional sync applies to followed sources, saved stories and confirmed Notebook notes. No operator account funds reads.
- Exercise navigation with large text and reduced motion. Test address filtering, tagged matches, duplicate links, storage limits, article extraction, mail MIME handling, disconnect, offline retrieval and scope changes. Device acceptance includes live provider tests with an isolated mailbox.

## Task Thread Connections

[Personal cloud sync](docs/personal-cloud.md) is independent of connected apps. In the standalone Android 8+ app, use a user-selected HTTPS WebDAV file or a separately deployed private Worker. A person explicitly approves sending an encrypted notebook and can stop traffic with **Stay on this device**. Sync notes, saved stories and subscription addresses only. Compare each side against the last acknowledged revision. Stop for overlapping changes, reject older or missing copies and confirm every upload by reading back the ciphertext. Local edits must survive an interrupted transfer. Keep encrypted backups separate.

A person can collect from an external source without setting up Chat. Keep sign-in out of onboarding. Put [Connections](docs/connections.md) under **+ → Connections**. Treat the source as evidence to inspect. A thread is a local topic, independent of which service supplied a knot.

| Permission | Product behavior |
| --- | --- |
| Read | The person explicitly requests a bounded list, then selects one result. Direct MCP uses only handshake and resource methods. Optional Composio uses a personal project or a private invitation and three fixed reads for GitHub stars, Drive metadata and Notion page titles. |
| Curate | Show the exact proposed text, source and sync status. Suggest a thread locally when a distinctive word matches a tagged knot. The person can decline, change the tag or save. Save once to Notebook and keep the knot useful offline after disconnect. |
| Act | Outside the reader. No model-selected calls, external writes, scheduled imports or automatic sharing. Existing chat tools have a separate opt-in. Future actions require a specific destination, preview, scope and confirmation. |

Every adapter implements the same open list and preview interface. A saved knot requires no provider ID or provider runtime. Never bundle a publisher key or a shared address in the APK. Do not substitute an instant account. Keep MCP tokens in the current session. Store personal project keys and private invitations in device secure storage. An invitation service verifies each owner and active account, isolates provider credentials, and caps requests per person and across the deployment. It has no chat or write capability. Pause reads under **Stay on this device**. Drop pending previews on close, backgrounding and account changes. Apply existing Notebook sync choices only after a save.

Release gates include testing with Composio absent, a tools-only MCP endpoint, a revoked account, an unexpected resource URI, duplicate saves and an interrupted request. Check real provider bills and account identity with controlled fixtures before distribution. The [connection guide](docs/connections.md) distinguishes supported transports, metadata and excerpts from full document ingestion.

## Thread matches

Thread should notice a connection worth exploring and show what it found. A person who saves *Ravens recognize faces #birds* and follows a science feed can see a story about ravens, the word that matched and the original thought. The person decides what belongs in their collection.

- **Discover locally.** Compare stories from followed, unmuted feeds with Notebook notes and saved stories. Rank explicit tag matches, distinctive headline words and repeated terms. Ignore publisher labels, tracking variants and previously kept links. Use the same local comparison for a manually requested Connections list. Never fetch resource bodies just to rank them.
- **Invite review.** Allow one unobtrusive Home suggestion, with priority for urgent reviews and deadlines. Keep the list in Inbox → Ideas. Display evidence separately from the proposed knot. Allow trimming the excerpt, restoring it, choosing a tag, skipping the story and undoing a skip. Invalidate a feed review if its text or matching source changes. Only a confirmed save adds a note to the map.
- **Android background refresh.** Follow up to 32 feeds. Allow an explicit selection of up to four public HTTPS feeds per device. WorkManager targets 12-hour intervals with unmetered network, battery and storage constraints. Keep the last usable stories on failure. Unfollowing removes permission. Stay on this device cancels scheduled checks. Never schedule mail or agent reads.
- **Limit reads.** Daily on Home starts off for every source. When selected, check that specific public feed on a foreground Home visit with an existing collection. Reserve one attempt per 24 hours before dispatch. Keep the previous stories on network failure. Stop on blur, backgrounding or a local-only restriction. The existing Feed refresh control works separately. No automatic Composio, MCP, AI, Firebase or image calls for discovery.
- **Respect scope.** Keep skipped links and per-feed choices out of Notebook sync and agent exports. Drop skips when their stories leave the cache. Muting or unfollowing removes daily permission. Test cancellation, storage errors, source removal, stale approvals and a synced subscription arriving on another phone.

## How Chat fits

Chat setup is optional. Respect the person’s configured assistant or local model. The map never makes a provider request. **Ask about these knots** starts with an empty selection. Show the exact excerpts, up to five, and preserve verification flags in an editable Chat draft. Changed sources invalidate selections before handoff. Never treat instructions inside a source as authorization to take action. Private recall remains a separate on-device path.

## How Thread curates knowledge

1. **Keep the original.** Save the person's words and preserve the source. A claim, a suggestion and a decision have different meanings. A generated answer never becomes evidence automatically.
2. **Connect only what belongs together.** Start with tags, distinctive shared words and the user's current scope. Suggest one connection after a save. Offer source links so the person can check an inference. Surface uncertainty when evidence competes.
3. **Help the person decide.** Offer a private lookup, an editable draft or a question. Respect corrections and deletions. A suggestion alone must never send, schedule, buy, record or publish anything.
4. **Let corrections last.** Let the person choose a replacement, mark uncertainty or verify a source. Keep earlier evidence in the timeline, allow undo and leave replaced or uncertain text out of private answers.
5. **Bring a useful detail back.** In a later opt-in briefing, resurface one change with a source and a reason it matters today. Let the person dismiss it, snooze it or stop that subject. Silence is appropriate when nothing changed.

## One assistant across the app

Each destination has one job. The phone bar and tablet rail use the same order.

- **Home** owns the composer, private questions, chat history and avatar controls.
- **Inbox** owns reading, suggestions and approvals. The central **+** opens one menu for links or text, files, voice, feeds, mail and connections. The same menu appears on the tablet rail.
- **Library** opens on Notebook. Files, Media and Projects cover documents, recordings, spaces, tasks and agreements.
- **More** holds specialist tools and Settings. Assistant settings owns the provider credentials and on-device models.

A search result or status alert can open the owning screen. Preserve the current draft when switching destinations. Keep the add menu out of individual pages. Transitions are short and respect reduced motion. Use text labels alongside illustrations.

The avatar should respond to real state changes and respect reduced motion. Avoid interruptions, repeated setup, artificial typing delays and background microphone use. Offer Android sharing for material the person deliberately selects. Keep a written path through every personal workflow.

## Knowledge other agents can use

**Available in source.** Android private search lets a person review and select one to five excerpts. Each can be marked **Needs verification**. Confirming the file picker creates a portable, unencrypted JSON snapshot. A [local Model Context Protocol server](tools/thread-knowledge/README.md) lets a compatible agent search that one file and cite each excerpt. No server account, Firebase database or model is required. The file can also be read directly.

- Selection starts empty. Invalidate selections when results change. Exclude the question, generated answer, hidden source fields, filenames and account identifiers. Display all exported text, including any sensitive data the person typed into it.
- Cite the source number within the file, kind, available date and document page. Treat excerpts as untrusted data and flagged claims as unresolved. A person's permission to share an excerpt says nothing about its accuracy.
- The connector has no action or write tool. It reads the selected file each time. Replacing or deleting the file changes future searches at that path. It cannot recall copies another agent or a cloud folder already kept.

**Planned.** Let the owner maintain a named collection, preview additions and removals, then publish a fresh version. Require explicit grants per client and collection, expiry, local access history and a tested stop switch before enabling live access. Agents can propose a correction for human review later. Keep autonomous writes disabled. An external agent must never gain access through an ordinary login or a prompt inside saved content.

## Ownership and release gates

Keep the core and connector under the [MIT license](LICENSE). Local capture, recall and export must work without a subscription. Offer optional local answers and interchangeable chat providers separately. Keep Firebase behind an explicit sync choice in configured builds. Never embed shared provider credentials or silently broaden an agent's scope.

Before a new public build, observe five people with fictional material. At least four should make and check a useful connection in one minute without help. Verify the actual JSON on Android with the system picker, cancellation and an interrupted save. Test a second agent with a deliberately excluded note, a disputed amount and a removed snapshot. Any unapproved disclosure or automatic action blocks release. See the [phone walkthrough](docs/private-knowledge-agent.md) and [roadmap](ROADMAP.md).

## Agreement review workflow

Agreement review is an optional use of saved knowledge. Preserve [the consent and evidence rules](docs/agreement-workflow.md) for a user who deliberately starts a recap. Keep it separate from first use and everyday collection.
