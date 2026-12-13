# Task Thread Privacy Policy

**Draft—not yet effective**

This is a review draft. The release behavior and final publisher identity must be confirmed, and this policy approved before publication. No effective date has been assigned.

- **Operator/publisher:** Mr.Technology
- **Website:** `https://mr.technology`
- **Privacy, support, and content-report contact:** editor@mr.technology
- **Proposed publication location:** `https://mr.technology/privacy/task-thread` — proposed, not live or verified.

## 1. What this policy covers

Task Thread is a mobile AI workspace for conversations, downloaded models, a local document library, projects and tasks, saved memories, reusable instruction skills, meeting capture, voice and image input, and optional connections to external AI providers and tools. This policy describes the Android app, including its intended Google Play edition and separate sideload edition. Features available in an installed edition determine which data flows apply.

“We” means the operator identified above. Task Thread does not require a Task Thread account. Accounts, API keys, and subscriptions you use with Google or other external services are separate from Task Thread.

Local model inference runs on your device. Other features can contact external services, and Android can back up eligible app data. Using a local model does not by itself prevent network requests from downloads, connected tools, browsing, or other enabled features. Local workspace features can run without Firebase. Enabling workspace sync sends content to Firebase.

**Stay on this device** is an optional content-local setting. While enabled, the app blocks new cloud chat and cloud dictation requests, web search and page reading, MCP and Composio requests, browser tools, remote conversation images and link previews, opening conversation/source links, built-in report submission, and Routines or phone actions that can transmit through another app. It also pauses system speech because the app cannot establish that an operating-system voice works offline; downloaded neural voice packs remain available. Enabling it stops active content requests where possible and closes the embedded tool browser. Requests already sent cannot be recalled. Content connections remain paused while the saved preference is loading or cannot be read.

This setting is not an operating-system network firewall or airplane mode. Explicit model and speech-pack downloads, catalog/model metadata checks, provider sign-in and purchases can still connect. Files or text you deliberately export or share pass to the chosen system app, which has its own network behavior. Android backup settings remain separate.

## 2. Information stored or processed on your device

The app stores information needed to provide and remember your workspace, including:

- Conversation text, generated responses, titles, timestamps, tool activity and results, and related conversation settings or metadata.
- Saved memories about facts, preferences, and decisions, including notes derived from conversations, their source references, and their saved global or project scope. Memories are stored separately from the source conversation.
- Personas or Threads, instructions, model selections, routing and generation preferences, and other app settings.
- Downloaded AI, speech-recognition, and speech-output model files; model metadata; and download progress, URLs, and error information.
- Images you select or capture, document text you import, audio recordings or transcripts used for voice input, and associated working files or references.
- Temporary text or file copies and review metadata when you share a supported item into Task Thread from another Android app.
- Meeting recordings, app-owned copies of imported audio, temporary normalized audio pieces, editable and saved transcripts, timestamped transcript segments, bookmarks, summaries, and capture titles, timestamps, durations and file references.
- Imported PDF, TXT and DOCX files, extracted document text, search chunks and page/source references in the local document library.
- Project names and descriptions, links to chats/documents/meetings/memories/Spaces, task titles, status, due dates, source references, and workspace activity. A due date is a saved task field; it does not itself schedule an operating-system reminder.
- Personal skills: names, slash commands, descriptions, instruction text and creation/update times; saved Spaces and a bounded history of their names, descriptions and rows.
- Context excerpts used for a chat response, including document or memory text and source labels/identifiers, and the project/skill selection associated with that conversation.
- Configured provider and tool connections, account labels, authorization state, and credentials needed to use those services.
- Saved Android Routines, their steps and configured inputs, and local diagnostic information.

These data support conversations, personalization, memory management, model operation, automation, and troubleshooting. The app uses its local database, settings storage, and files. Several provider, search, MCP, and Composio credentials use the operating system's credential storage. Authenticated model-download tokens are encrypted with a device Keystore-backed key before persistence. This does not mean that all chats, files, or other workspace data are encrypted by that credential mechanism.

## 3. External AI providers, routing, and saved memories

If you configure or connect an external AI provider or remote server, the app sends requests to that service to perform the selected task. Requests can include your prompt, relevant conversation history, system or persona instructions, explicitly invoked skill instructions, project/task context, saved-memory context, tool descriptions, tool arguments and results, and images or retrieved document excerpts included in the conversation. They also include technical request details such as the requested model and generation settings. Authentication uses the credentials for that connection.

When Stay on this device is off, automatic routing can select an available cloud model according to the app's routing configuration and your settings. A remote server may be on your own network or operated by another organization. Its operator receives the information sent to it.

**Saved memories are not added to ordinary remote chat unless you enable “Use saved memories in cloud chat.”** This choice is off by default and also applies when Auto routing selects a cloud model. Local models can continue using saved memories on the device. Cloud consolidation is a separate optional setting: when enabled and used, it can send eligible recent conversation text and existing global memories to the active remote model to create, correct, or organize memories. The current consolidation pass operates on global memories; it excludes project memories, conversations currently linked to projects, and conversations with retained project-context markers. Turning either option off does not remove information already sent to a provider or information you include manually in a prompt.

Project membership scopes document retrieval. Each saved memory has a durable global or project scope: global memories can be used across chats, while project memories are eligible for that project's context. A memory's saved scope is separate from its workspace links; removing a link or deleting its project does not turn it into a global memory. Notes saved before scopes were introduced keep their existing global behavior. You can review and change a memory's scope explicitly.

The app can retain the excerpts actually used, their source references, and project-context markers with the conversation so you can inspect context. These are separate copies: later edits to or deletion of a source document, memory, project, meeting or skill do not automatically rewrite or remove existing chat context. A remote-context disclosure identifies when selected project/document context will be used with an external model; Stay on this device blocks the remote request.

Personal skills are instruction text invoked through a slash command. Importing a skill does not execute scripts, install dependencies or grant new tool permissions. Its instructions are supplied to the model when invoked and follow that model's local or remote data flow.

The external provider's terms, privacy policy, account settings, and agreement with you govern its handling of requests. Those rules may address retention, human review, model improvement or training, security, and processing locations. This policy does not promise that a provider offers zero retention or excludes training. Review the service's policies and controls before sending sensitive information.

**Optional related-memory search.** Downloading MiniLM contacts Hugging Face for a model and vocabulary. Local chat can compare a question with recent eligible memories using vectors held in app memory. This comparison does not send questions, notes or vectors to Hugging Face or Firebase. Remove the model under Assistant memory. The separate cloud-chat memory preference still governs keyword-based memory context for remote chats.

**Opt-in schedules on Firebase.** Signed-in users can save a schedule ID, on/off setting, time zone and timing information in their private Firebase account. The morning and evening briefings use timing signals to summarize tasks on the device. The separate on-device briefing setting works without Firebase. Overnight review sends up to 50 existing Firebase daily log entries from the last complete UTC day to Gemini. The latest result is stored in the account for review and does not replace edited memory. Turning off a schedule stops future runs after the change reaches Firebase. It does not erase existing results or recall work already sent. Confirm that schedules are off before signing out, uninstalling or enabling device-only mode if you want cloud processing to stop.

**Optional Android workspace sync.** Enabling sync in Library → Account sends existing and future projects, tasks, links, activity, Dots, memories, saved skills, Spaces, visible chat text, extracted document pages, meeting transcripts, bookmarks and summaries to your account in Cloud Firestore. This text may contain sensitive information. Firebase access rules restrict client access to your account. Content is not end-to-end encrypted. Sync excludes source files, recordings, connection credentials and tool execution history. Edits and deletions propagate between linked phones. The app keeps a local copy of the last synchronized data to identify changes. Pausing sync or signing out leaves local and cloud copies in place. To remove individual synced items, delete them while sync is enabled and confirm synchronization on each phone.

**Sharing a draft across phones.** Opening the draft control checks your signed-in Firebase account for one draft. Saving sends the chosen Home text (up to 4,000 characters), revision number and timestamp to a private Firestore document. This feature uses Firebase account access controls. The text is not end-to-end encrypted. Clear the cloud draft to replace the text with an empty value and retain the revision and timestamp. Copies already added to a phone, device caches and provider backups may remain. Stay on this device blocks new transfers.

**Personal reminders and connections.** Task dates, local briefing counts, daily dismissals and suggested memory connections are computed locally. If you choose to open Calendar on Android, the calendar app receives the event title and time and can sync a saved event according to its own account settings. The launcher widget displays shortcuts without task or message contents.

## 4. Microphone, camera, documents, and speech

The app requests microphone access for voice input and camera access for image or camera features. It reads documents and images you select through the device's file or media interfaces. Imported document text can become part of a prompt; selected or captured images can be supplied to a compatible model. Information included in a remote-model request leaves the device.

The document library makes an app-private copy of a selected PDF, TXT or DOCX file and extracts searchable text on the device. PDF text includes page references; a scanned image-only document may need OCR that is not supplied by this feature. Importing or searching does not send the document to an AI provider. Asking a model about selected documents or a linked project retrieves bounded excerpts, and those excerpts can be sent to a remote model under the controls described above. Deleting a library entry does not delete the original file in the location from which you imported it.

**Sharing into Task Thread on Android creates a temporary local review copy.** The app accepts one supported text item, image, document or audio file per share. It copies the shared content and limited metadata into its private cache before displaying the review screen, so it can continue after the source app's temporary file permission expires. It does not automatically send shared text to a model, import a document into the library, or transcribe shared audio. You choose whether to open text as an editable chat draft, import a document, retain audio in Capture for later processing, or dismiss the item. Importing audio keeps an additional app-owned copy. The source app may have its own network or file-provider behavior; Task Thread does not delete its original item.

For a shared PNG, JPEG or WebP image (up to 20 MiB and 32 megapixels), **Read text on device** runs the bundled Google ML Kit Latin-script reader locally. The image is not sent for recognition. ML Kit can send [diagnostics and usage information](https://developers.google.com/ml-kit/terms). You can edit recognized text or shared words before opening a draft, creating a task or saving a TXT document. Those actions use the reviewed words and do not import the image.

The share inbox allows up to five pending items and five scheduled intake operations, with a 512 MiB limit on copied share-file storage. A shared document is limited to 20 MiB, audio to 256 MiB, and plain text to 100,000 characters; small review-metadata files also use cache space. A full or unavailable inbox can require you to review items and share again. Temporary-copy cleanup is described below. This intake is an Android feature; the app does not include an iOS share extension.

Voice input can use an on-device Whisper model or a configured provider’s transcription endpoint. Before a cloud recording, the app identifies the provider and server and asks you to choose whether to use cloud voice. Choosing cloud voice records audio to a working file and uploads it to that selected provider, which returns a transcript. A local-model download failure does not itself authorize cloud recording or upload. You can cancel, retry the local path, or use typed input instead. A transcript sent as chat input follows the conversation data flows described above.

**Meeting Capture uses local Whisper transcription and does not upload meeting audio.** It records through the microphone or copies an audio file you select into the app's private storage, then processes bounded PCM/WAV pieces. You can choose pinned Whisper tiny, base or quantized small packs for English or multilingual transcription; each requires a separate model download. Language choice, recording quality, model size and device resources affect transcription quality. Recording requires the app to remain in the foreground; recording/import duration is limited to sixty minutes and imported files to 256 MiB. Device codec support and available resources affect what can be processed. The feature does not identify speakers or provide background or locked-screen recording.

Meeting text is saved to the workspace when you choose Save. Timestamped segments support audio review, seeking and bookmarks; editing transcript text can make earlier timing references no longer match the edited wording. Text exports can include the transcript, summary, timestamps and bookmarks. Reviewed meeting actions can become separate project tasks with a source link; the app does not infer a binding owner, commitment or due date without your review. Generating a summary or action items uses your selected model. If that model is remote, a separate choice identifies the selected model/provider before sending transcript sections and intermediate summary text; audio is not included. There is no automatic cloud fallback for meeting transcription or summarization. Save to Memory creates a separate memory note under its existing sharing/consolidation settings. Open text in chat creates a local conversation copy without starting a model request; later chat requests follow that conversation's model, routing and tool settings.

The conversational voice screen records and transcribes locally and uses an on-device chat model. By default, you review each turn. Opting into hands-free mode lets a pause end a turn and submits the transcript to that local model without manual review. The microphone restarts after neural voice playback. You can stop at any time. The session stops listening when you leave the screen, put the app in the background or reach the six-turn limit.

Downloaded neural speech-output engines process reply text on the device. The system speech option passes text to the device's configured speech engine; that engine's processing and network behavior depend on the engine and device settings.

You can revoke camera and microphone permissions in Android settings. Features that need those permissions will then be unavailable. Revoking permission does not erase information already recorded, saved, or sent.

## 5. Model browsing, downloads, and technical requests

Browsing or downloading models contacts the model host or download service, such as Hugging Face, and may involve its delivery network. The recipient receives the search terms or requested model/file URL, your IP address, request timing and ordinary connection metadata, and any authentication token required for that request. Hugging Face requests identify the app and its version in a user-agent header.

The app also downloads speech model assets. Model recommendations ship in the app; there is currently no deployed publisher-owned public update feed. If you configure an optional HTTPS catalog feed, refreshes contact that endpoint and can cache a validated version locally. Model metadata can also be requested from the model host. Catalog refreshes do not contain conversation or document content. These requests disclose ordinary network metadata to their recipients. Downloading a local model does not itself require sending your conversations to the model host.

## 6. Connected tools, MCP, Composio, search, and browsing

Enabled tools extend what a model can read and do. A model may call an enabled tool during a conversation or task. Do not assume that every tool request or action has a separate confirmation screen.

- **MCP servers:** The app sends the called tool's name and arguments, plus connection and authentication information needed for the request, to the server you connect. Tool arguments can include information from your task. Server results return to the conversation and may be sent to its AI provider.
- **Composio and connected apps:** The app sends your Composio API key and requests to Composio. Requests can include tool arguments and a persistent identifier generated for this app installation. Connected services may read or change information within the permissions you grant, for example retrieving records or sending content. Their results can become AI model context. Composio and the connected service each have their own data handling practices.
- **Web search and page reading:** Search providers receive search queries and the credentials required for their service. Page-reading requests can send the requested URL to an extraction service; the current default reader uses Jina AI's `r.jina.ai`. Search results and extracted page text can be included in subsequent model requests.
- **Browser tools:** An embedded browser loads real websites, runs their JavaScript, and supports cookies, third-party cookies, and website storage. Sites and their embedded services can receive normal browser requests, entered information, and actions. Browser page text and action results can return to the model. The browser can navigate, enter text, and click controls as part of a task, including when its page is not visible in the chat interface.

Saved Spaces can contain manually entered rows or records retrieved from connected apps. Refreshing a connected Space follows the same connected-tool data flows and is paused by Stay on this device. Bounded local revisions can preserve earlier versions of rows and descriptions, including information since changed or removed from the current view. Restoring a revision changes the local Space; it does not undo an external service action or change an external record. Local HTML/text exports create additional copies; there is no automatic public publishing service for Spaces.

External services can retain information or perform actions outside the app. Their policies and the permissions you grant control that processing. Choose trusted connections and review the access you grant. Removing a local connection does not reverse a message sent, a record changed, or another completed external action.

## 7. Android Accessibility and the two editions

Both Android editions support user-defined Routines through an optional Accessibility service. When you enable that service in Android settings, the app can inspect accessible screen elements, including text, labels, layout, and the foreground app, and can perform taps, text entry, scrolling, and navigation to record or replay a Routine. Routine steps and configuration are stored locally. Recording masks captured typed input and omits password-field text, but other visible screen content can still contain personal information. Routine names and execution summaries or errors can appear in chat and can reach a remote model when that conversation uses one.

The **separate sideload edition** additionally supports the autonomous Phone Agent. It uses your goal, the foreground app identifier, readable screen information, and recent actions or results to ask the selected model what to do next, then performs device gestures or navigation. If that selected model is remote, this screen and task information is sent to its provider. This can expose information visible in other apps. The reviewed Phone Agent uses screen descriptions in its model requests.

The autonomous Phone Agent is intended to be excluded from the Google Play edition. Routines remain available in that edition. You can disable the Accessibility service through Android settings to stop its access; this does not erase saved Routines or information already sent elsewhere.

## 8. Google Play purchases

Where the installed edition offers Google Play purchases, Google processes payment details through its purchase interface. The app's billing integration receives purchase information such as product identifiers, purchase status, purchase tokens, transaction identifiers or times, and entitlement information to unlock and restore features. It does not provide Task Thread with your full payment-card details.

Google's terms and privacy policy govern its payment processing and store records. Removing app data or uninstalling Task Thread does not cancel a subscription or delete Google's purchase records. Manage subscriptions through Google Play.

## 9. Diagnostics, feedback, and contact

A local marker records the model identifier during a load to detect interrupted starts. On configured Android builds, Firebase Crashlytics can save pending reports locally. Reports may contain device data, stack traces and error messages. Automatic sharing is off by default. When a pending report is available, On-device workspace offers one-time sending to Firebase or deletion. Device-only mode blocks sending.

The app records local startup stages and timestamps and writes diagnostic messages and errors to device or system logs. Logs can include feature activity, model/download details, and errors. The reporting adapter does not log form content, and download diagnostics exclude authentication tokens and private configuration. Review logs before sharing them and avoid including secrets in report text. Android, a device manufacturer, or Google Play may separately process diagnostics under their own settings and policies.

**The built-in feedback, content-report, and model-error forms currently have no configured receiver and do not deliver reports to the operator.** They show an unavailable error and retain the form instead of claiming success. Once an owner-approved HTTPS receiver is configured, feedback sends the entered feedback fields; content reports send the selected category and description, with model identifiers only if selected; model-error reports send the displayed error and additional text, plus model, context, and device details according to the visible choices. No chat transcript is automatically attached. Only an explicit accepted server receipt confirms submission. Network errors and timeouts leave delivery unconfirmed. Receiver identity, retention, deletion, and service-provider disclosures must be completed before enabling delivery. Do not rely on unavailable forms to send a privacy request or obtain support.

For privacy questions, support, or content reports, email editor@mr.technology. If you separately send the operator a message or diagnostic material through a working contact channel, the operator receives what you choose to send and the contact details supplied by that channel. Do not include conversations, files, credentials, or other people's information unless needed for your request.

## 10. Backups, retention, and deletion

Local conversations, memories, configuration, and files can remain on your device until you delete them, remove relevant app data, or uninstall the app. Working files, caches, and system logs have separate lifecycles; this policy does not promise immediate secure erasure or a fixed retention period for them.

Android backup and device transfer are enabled. Depending on your Android version, device settings, and backup provider, eligible app databases, preferences, and files can be copied to cloud backup or another device. App backup rules exclude its private meeting directory (audio, imported copies, normalized pieces, saved text and capture index), document-library and project/task workspace directories, speech working directory, authenticated-download database and its sidecars, as well as some large model files; they do not exclude all personal app data. Meeting, document-library and project/task workspace directories are also marked as excluded from iOS backups. Personal skills, Spaces and their revision histories use settings storage and may remain eligible for backup, as can chat data and context excerpts. These exclusions do not extend to text you separately copy into chats, Memory or exports. Manage backup copies with your device or backup provider. Restoring a backup can restore other previously saved app data.

Capture retains audio and imported copies so you can retry processing after an error. Saved transcripts and summaries remain until you delete the capture or app data. Unsaved edits are held in memory and can be lost when the app process ends. Completed recording pieces may be recovered after an interrupted session; an unfinished piece is not guaranteed to be recoverable. Temporary or unpublished files can remain after a crash, a failed write or failed cleanup. Deleting a capture removes its entire owned directory and updates its index; the app reports deletion/storage errors so you can retry. A separate Memory note or chat copy is not deleted with its source capture. This does not promise secure erasure of device storage or deletion of copies already sent to external services.

Removing a project removes its grouping and links without deleting its linked source chats, documents, meetings, memories or Spaces. Its tasks move to Inbox without that project association; review them and their sources separately. Deleting a document removes the library's owned copy and index, but not its original external file, exports or excerpts retained in chats. Deleting a skill removes that saved instruction record without rewriting prompts or responses already stored. Space history can retain old row text after an edit; deleting the Space removes its locally stored history, while exports and backups remain separate.

Project-scoped memories keep their saved scope after project deletion and remain outside global memory retrieval and global consolidation unless you explicitly change that scope. Retained project-context markers in conversations also continue to exclude those conversations from global consolidation. Deleting a project is not a deletion request for those separate records.

The Android share inbox removes its temporary review copy when you dismiss an item or after its selected import/draft action succeeds. Cleanup errors are shown so removal can be retried. It also attempts to remove pending entries whose saved review metadata is more than 24 hours old when the inbox is read or another share arrives; this is not a scheduled deletion exactly 24 hours later. Incomplete copies without saved review metadata are cleared during the same cleanup. Android may evict cached copies sooner, and failed cleanup can leave them longer. Copies already imported into Documents or Capture, or text opened in a chat draft, follow those features' separate lifecycles.

You can delete conversations in the app and view, edit, or delete saved memories. **Deleting a conversation does not automatically delete a memory derived from it; review memories separately.** Deleting a chat record does not necessarily remove selected source files, copied attachments, exports, working files, or backups. Conversation exports create additional files that you can save or share through other apps; manage those copies and their recipients separately.

Connection controls have different effects. Disconnecting a connected AI-provider account clears its locally stored authorization tokens. For an MCP server, **Disconnect keeps its saved configuration and credentials; Remove deletes those local entries.** Removing a Composio key clears local access state, while disconnecting a linked app requests disconnection through Composio. These actions do not guarantee revocation of every external authorization or deletion of third-party records. Use the provider's own controls to revoke access and request deletion where needed. Website cookies and browser storage may require clearing app data if no dedicated control is available.

Deleting app data or uninstalling normally removes the app's private local workspace, subject to Android behavior, credential storage, and backups. It does not erase shared/exported files, undo external actions, delete provider histories or Google purchase records, or cancel subscriptions. External recipients apply their own retention rules. For any information the operator actually receives through a contact channel, retention and applicable request handling must be confirmed with the operator; no support-record retention schedule has been established in this draft.

## 11. Your choices and privacy rights

You can enable Stay on this device, choose downloaded models and speech packs, review routing and used-context details, avoid or remove external connections, manage projects/documents/skills/saved memories, delete conversations, and revoke Android permissions. To avoid cloud voice transcription, decline the cloud-voice choice and use local transcription or typed input; you can also revoke microphone permission in Android settings. To keep task content off external services, also consider routing, tools, browsing, exports, and Android backups.

Depending on the law that applies to you and the processing involved, you may have rights to request access, correction, deletion, or a portable copy of personal information; to restrict or object to processing; or to withdraw consent where processing relies on it. You may also have a right to complain to a data protection authority. Send requests concerning information held by the operator to editor@mr.technology. We may need enough information to identify the request and verify your authority to make it.

The operator cannot retrieve a device-only conversation merely from a Task Thread account, because there is no Task Thread account. Use the app's local controls for local records, and contact external services directly about information they hold. Your request should identify the service or data involved without sending unnecessary sensitive material.

## 12. Changes and website scope

When this policy is approved and published, it must identify its effective date. Changes to the app's processing or the operator's practices may require an updated policy and, where required, additional notice or choices. This draft has no effective date.

This document addresses the app. The proposed `mr.technology` policy page has not been deployed or reviewed here. The website's hosting, access logs, cookies, analytics, and any other website processing must be assessed and disclosed for the actual hosting configuration before publication; this draft makes no claim about those unknown practices.
