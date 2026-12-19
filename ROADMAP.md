# Task Thread roadmap

*Updated December 19, 2026 · [Product specification](spec.md) · [Phone walkthrough](docs/private-knowledge-agent.md)*

Task Thread helps people collect ideas and follow connections. A thread is a topic. Each knot holds one saved source and can connect several topics.

## In the development branch

- Save a first note directly from the welcome screen or start with an empty library. The avatar anchors a map of real topics from notes and saved stories. Open any knot, follow another thread or browse **Your knowledge**.
- Ask privately across personal sources on the device. To explore a thread in Chat, pick up to five excerpts and review a draft. OpenAI is the first cloud setup option. Local and other configured models remain available.
- Give another agent a reviewed file through the [MIT-licensed MCP connector](tools/thread-knowledge/README.md). It searches a chosen snapshot and has no live access to the library.

## What we will build next

| Order | Deliverable | How we will know it works |
| --- | --- | --- |
| 1 | **Make the first minute useful on real phones.** Check small screens, TalkBack, large text and returning users. Test an untagged capture and a knot that joins two threads. | Four of five new testers find and verify a meaningful connection in 60 seconds in airplane mode. No unexpected network request, permission, task or model setup. |
| 2 | **Improve curation.** Let people rename or dismiss an inferred topic, merge related threads, mark a statement superseded and undo corrections. Keep source links on approved tasks. | A corrected fact replaces the earlier claim in future answers. Conflicting sources stay visible and a private note never enters another project. |
| 3 | **Curate for reuse.** Name a collection, preview changes and refresh the agent copy. Add a review inbox for proposed corrections. | A second client can cite the correct version, preserve uncertainty and find no excluded text. A proposed update needs a person's approval. |
| 4 | **Earn repeat visits.** Offer one optional briefing from chosen interests, saved material and actions. Include a source, a reason to care today and a way to dismiss or snooze it. | Repeated or dismissed suggestions stay quiet. A meaningful change can reopen a question with evidence. |
| 5 | **Offer bounded live access.** Grant one agent read access to one collection for a limited time, with an access log and a stop switch. | Test expiry, revocation, account changes and hostile saved text against two clients before any live library connection. Existing copies remain outside our control. |

**Optional Firebase work runs alongside these milestones.** Test two-device sync, conflicting offline edits, sign-out, deletion, account separation and backup recovery with fictional data. Separate notes from feed subscriptions. Measure reads, storage and costs before enabling any hosted service. Keep local capture, search, export and agent access independent of a paid account.

## Available now

The published [Android 0.51.0 test build](README.md#get-task-thread) predates the private knowledge map and first-knot flow. It supports notes, projects, files, local models, feed subscriptions and agreement review. GitHub distributes the source. The standalone app has no shared provider credentials or publisher Firebase connection.

## Other workflows

Keep tasks, reminders, chat, agreements, media and recording tools available when requested. Preserve consent before recording and keep a written path for people who decline. A suggestion is never a confirmed decision. Test revisions, disputed evidence and account boundaries before expanding shared work.

## Release checks

Test Android distribution with a private signing key and a registered release fingerprint. Exercise TalkBack, reduced motion, sign-out, airplane mode and an interrupted save on real devices. Inspect every field in a selected export. Verify that an unselected source cannot enter Chat or another agent's search. Keep App Check enabled for any configured Firebase build. Verify cost and recovery before offering hosted sync.
