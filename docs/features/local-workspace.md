# A more connected local workspace

> Historical design and test notes for an earlier workspace. For current Android behavior, see [Living Threads](../living-threads.md), [Connections](../connections.md) and the [model catalog](../models/catalog.md).

Version 1.19.0 connects projects, documents, meetings, memories, skills and saved
Spaces while retaining the existing assistants, Patterns, tools and edition gates.
The core workflows do not require a Task Thread backend or account.

## What connects

- Projects group existing source records; tasks keep their original source links.
  Removing a project preserves source content and moves its tasks to Inbox.
- PDF/TXT/DOCX documents support local text extraction, search and page-level
  source inspection. Explicit overview requests sample excerpts and disclose
  partial coverage. Scanned PDFs need OCR; embeddings and OCR are future work.
- Chat includes relevant, scoped memories and selected workspace context. The
  actual local tokenizer counts the formatted prompt, tool schemas and media,
  reserves reply space and reduces automatic excerpts when needed. The inspector
  records the exact excerpts supplied, without claiming the answer is verified.
- User-selected `/skills` add reusable instructions for a turn. Imports are
  reviewed text; they cannot execute scripts or grant tool permissions.
- Meetings support four verified Whisper packs, approximate timestamp segments,
  retained-audio playback/seeking, bookmarks, exports and reviewed task proposals.
  A foreground local voice conversation supports up to six temporary turns.
- Spaces retain bounded revisions with restore and local HTML/text export.
- Android Share-to-Thread reviews temporary text/document/audio copies before
  opening an unsent draft or importing a local record. Shared audio is not
  automatically transcribed.

## Data and interruption behavior

Stay on this device pauses content transports. Explicit model/voice downloads,
catalog checks, sign-in, purchases, exports and OS backups remain separate. See
the [privacy policy draft](../legal/privacy-policy.md) for the precise boundary.

Memory scope is stored with its content through additive database migration v10.
Deleting or moving a project does not broaden a saved memory's scope. Global
consolidation excludes project notes and logs. Project notes remain editable.
Context snapshots in chat are independent copies and survive source deletion.

Drafts and selected images remain until a send is accepted. Edits and retries
replace the original message and later responses in one database batch only after
consent and validation. Failure preserves the original history. Navigation and
model/provider binding checks prevent delayed work from targeting another chat
or showing consent for a different provider. Microphone/playback work stops when
its capture/voice screen loses focus.

## Models and optional services

The bundled catalog has 20 Android and 19 iOS primary recommendations, with pinned
upstream revisions, file sizes and SHA-256 identities. Recommendations estimate
device fit; native support and actual phone performance still matter. Existing
downloads and general Hugging Face discovery/import remain available.

The old update feed was unavailable. A user-configured HTTPS source can refresh a
validated cached catalog; no public Task Thread feed is deployed. A weekly GitHub
workflow prepares metadata proposals for review, rather than silently promoting
models. See [catalog maintenance](../models/catalog.md).

Accounts, multi-device sync, semantic embeddings/OCR and an optional remote
computer companion remain separate future work. No Firebase or Rakazo server
deployment is required by this release. Rakazo's workflow ideas informed the
review; the mobile app remains React Native with its existing local runtime.

## Validation and device acceptance

The integrated source passed 421 Jest suites, 5,391 tests and 310 snapshots, with
no skipped tests or worker teardown warning. The test cleanup settles browser
requests and corrects timer ownership without forcing the runner to exit.
TypeScript, locale structure and bundled-font checks passed. CI ESLint reported
zero errors and zero warnings (the existing CI command excludes repository-wide
Prettier formatting). Native Android PDF/import/share modules compiled,
and the Kotlin bounded-stream harness covered overflow, cancellation and failed
writes. APK inspection and download evidence belong in the versioned
[testing handoff](../testing-handoff.md).

On a physical test device, verify upgrade from the previous APK, preserved chats
and memory migration, large/scanned/encrypted PDF handling, source-page navigation,
cloud-consent cancellation, project-memory isolation after project deletion,
editing/retrying while cancelling, cold/warm Android shares, and audio recording,
seeking, interruptions and multilingual speech. Task dates do not schedule
notifications. iOS compilation, device performance and Google Play acceptance are
not certified by these cloud checks.
