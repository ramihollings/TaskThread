# Task Thread feature guide

[Install the Android test APK](../README.md#get-task-thread) · [First save](getting_started.md) · [Documentation](README.md)

## Android 0.55.0

- [Sync notes and saved stories](personal-cloud.md) with your own storage. Search for *sync* under **More**.
- [Connect an app](connections.md) with a personal project or invitation. Choose what to keep before saving a knot.

- Save one thought with two tags. Open **Home → Your knowledge → Linked** to see knots that belong to multiple tagged topics.
- Open a thread in **Your knowledge** and tap **Pin** to keep it beside the avatar. You can choose up to four. [How pins work](living-threads.md#pin-a-topic-to-home)
- In **Inbox → Reading**, open a longer item and choose **Focus reading**. See an estimated reading time, adjust spacing and move through passages before deciding what to save. [Reading and clipping](private-knowledge-agent.md#reading-inbox)
- Look for the two-color knot symbol on Home, in the review sheet and along the line of sources inside each thread. Try saving one thought under two topics to see which visible threads it touches.


[Living Threads](living-threads.md) explains followed questions, private source reviews, saved image previews, agent collections and encrypted Notebook backups. Open **Your knowledge → Following** after saving a question to search your questions and review matches.

## Remember something

A thread is a topic. Each knot holds one note, link, excerpt or saved story. Start on the welcome screen or Home. Type “A lunar eclipse happens at full moon”, paste a link or choose **+ → File**. Tap **Review knot** for text or links. The file picker opens a preview when you choose a readable document.

Check the source and pick a thread such as **#astronomy**. Confirm **Save to #astronomy**, then open that topic near the avatar. To try private search, type “When can a lunar eclipse happen?” on Home and tap **Ask privately**. Open the source or tap **Answer on device** with a local model loaded. **Notebook** lets you edit, delete or export your saved material. The [private knowledge walkthrough](private-knowledge-agent.md) explains what is searched and what syncs.

Want another agent to use a detail? On Android tap **Choose excerpts for an agent** under the private results. Review each passage, mark unresolved information **Needs verification** and save the selection privately. The [connector guide](../tools/thread-knowledge/README.md) explains how to use this plain JSON copy.

## One flow across the app

1. **Home** holds your composer. Type a thought or choose **+ → Voice** to record with everyone’s consent. Tap the avatar to personalize it. The history icon opens your conversations.
2. **Inbox** opens on Reading. Use **+** to bring in a link, file, feed, mailbox or connection. Choose **RSS** to see only feed stories. Save a passage to a thread, then look in **Ideas** for connections. **Today** lists tasks and recordings.
3. **Library** starts in Notebook. Search your knots, browse **Files** or **Media**, or open **Projects** for tasks and agreements. To check written terms, start a recap from Home’s **…** menu.
4. **More** holds tools and settings. Open **Settings → Assistant settings** for local models and API keys. Search More to locate a feature. Tap an active tab to scroll back to its controls without discarding a draft.

**Standalone build.** This test APK uses local storage and optional personal connections. ChatGPT account sign-in, Firebase sync, shared reviews and the cloud Hub are unavailable here. Cloud providers may charge your own account.

## Feature tour

[Notebook](#find-something-you-saved) · [Models](#local-models-and-personal-providers) · [Memories](#assistant-memories) · [Documents](#document-questions) · [Projects](#projects-tasks-and-reminders) · [Voice](#voice-and-transcription) · [Privacy](#offline-mode) · [Tools](#tools-and-connections)

### Local models and personal providers

Run compatible **GGUF models on your device**, connect a cloud provider, or point Task Thread at an OpenAI-compatible server on your own network.

- Search Hugging Face, browse model repositories and download GGUF files with progress, transfer speeds, cancellation and retry. Use your Hugging Face token for authenticated downloads.
- Import local models, organize your collection, and load, offload, rename or remove models as you go.
- Use local inference offline after downloading the required model files.
- Connect your own provider credentials or a compatible self-hosted endpoint.
- Let **Auto routing** choose between your configured local and cloud models.
- Use compatible vision models and manage their projector files for image-based conversations.
- Get device-aware recommendations during onboarding and in **Assistant settings → Device picks**, with RAM requirements, intended uses and language hints. Recommendations are guidance; actual performance depends on your phone.
- Download curated models from pinned upstream revisions with expected SHA-256 verification. The catalog includes small everyday, multilingual, reasoning and coding candidates alongside larger choices for capable devices.
- Opt into the Task Thread catalog on GitHub under **Device picks → Enable catalog updates**. On startup the app checks for new recommendations when the daily cache expires. **Check catalog** requests a refresh. If a check fails, Task Thread can use its last validated copy or bundled list. Downloads are unchanged. **Update source** accepts a trusted custom HTTPS feed.

CPU inference and optional GPU/Hexagon backends support different devices and models. The available acceleration depends on your hardware and build.

### Chat and history

- **Streaming replies** and a stop button for when you've seen enough.
- Edit a prompt, regenerate an answer, or try the answer with another model.
- Read Markdown, tables and syntax-highlighted code, with handy copy controls.
- Expand reasoning and adjust thinking/effort controls on supported models.
- See generation speed, latency and other inference statistics alongside your replies.
- Rename, pin, duplicate or delete conversations; manage multiple chats from the drawer, including bulk export and deletion.
- Export the current chat as Markdown or JSON, export chat collections, and import JSON conversations.

### Assistant styles

Assistant styles change how chat responds. Some older screens also call these “Threads.” On the knowledge map, a thread always means a topic.

- Give each style a name, description, model and system prompt.
- Write its instructions yourself or use AI-assisted prompt generation.
- Customize roleplay parameters, greetings, suggested prompts and colors.
- Choose its talents and generation settings so it has the tools its job needs.
- Search, filter, share or export your styles.

### Patterns

Patterns give recurring tasks a useful starting point. Browse **100 bundled Patterns** across **Writing, Creativity, Analysis, Research, Study, Summarize and Productivity**.

- Search by name, explore a category, and favorite the ones you reach for most.
- Run a Pattern on pasted text or a **PDF, TXT or DOCX attachment**. Scanned PDFs need selectable text; attachments retain the 10 MiB and 12,000-character limits.
- Open the result in its own chat, ask follow-up questions, and stop a run when you need to change direction. Patterns use the selected model and their suggested tools rather than the Thread staged for another chat.
- Start with **15 free Patterns**; the full library is part of **Task Thread Pro**.

_Try turning rough notes into an action plan, simplifying a tricky passage, or giving a draft a fresh angle._

### Find something you saved

**Library → Notebook** brings together notes, links and saved stories. Save a thought from Home or the Android share sheet. Repeated topics, websites and your own tags become filters automatically. Tap one to narrow the list, then tap it again to clear it.

Open a note or story to see related items. A short label explains the connection. Follow a task to its editor, review a general memory or go back to the previous note. Search also checks document passages and workspace titles. With the optional MiniLM pack installed, it recognizes similar wording on this device. Review the [private knowledge walkthrough](private-knowledge-agent.md#find-the-original-and-follow-through) for examples.

**Inbox → Ideas** can resurface one older note per day. Tap it to review, or choose **Hide for two weeks**. Opening the note also pauses reminders about it on this device. This does not edit the original or turn it into an assistant memory.

### Assistant memories

Give useful facts, preferences and decisions a place to live between conversations.

- Add, edit and delete saved memories yourself.
- Type `[[` to link a note. Open **Connections** for incoming and outgoing links and ranked suggestions within the same project or global memory collection.
- Pin important memories within their scope. Other notes are selected by relevance to your question, rather than filling every reply with unrelated history.
- Assign a memory to a project; notes saved from a project conversation keep that scope until you explicitly change it, even if the project is later removed.
- Inspect the exact memory excerpt supplied to a reply in **Context used**.
- Let idle consolidation tidy global memories, or run **Tidy now** when you want a clean-up. Project notes stay out of this global pass and remain directly editable.
- Control whether saved memories can be included in cloud chat.
- Choose cloud consolidation separately—both cloud-memory permissions start off.

Saved memories are local records you can manage; deleting a conversation and deleting its memories are separate actions.

### Document questions

Give your Thread something real to work with. Import **PDF, TXT or DOCX** files into a local document library, search their text, and open a conversation about the files you select.

- Extract PDF text on your device, with page boundaries preserved.
- Bring matching excerpts into chat and open their original source pages from **Context used**.
- Link documents to a project so its conversations can find relevant passages.
- Remove a document and its owned copy from the library when you are finished.

Search uses local text matching. Scanned PDFs need OCR, which is not included yet. Excerpts cover only part of a document; check citations and ask specific questions when you need detail. Deleting a source does not remove excerpts already saved in chat history.

### Projects, tasks and reminders

Create a **Project** for a trip, a course, a client brief or your next big thing. Keep its conversations, documents, meetings, memories and Spaces together without copying them into separate silos.

- Write a project brief, choose it for a conversation and include its open tasks as context.
- Create and edit tasks, move them between **To do**, **Doing** and **Done**, and organize them by date or project.
- Review meeting action proposals before turning them into tasks, with a link back to their source.
- Use an Inbox for unassigned tasks and open a task’s original conversation or meeting.
- Remove a project without deleting the linked conversations, documents or saved work.

Type “Call Sam tomorrow at 3 pm” on Home or in the task editor. Review the suggested date and time before saving. Normal saves organize your list. On Android you can also open Calendar, set an alert and save the proposed event. Calendar events and tasks are separate copies.

Enable **Daily briefings on this phone** in Settings for a local morning plan and evening recap. Home also follows up on unfinished work. Dismiss a single suggestion for today with **×**.

### Reusable skills

Create reusable **Skills** for the way you like to write, plan or review. A thoughtful brief becomes a little shortcut you can use again.

- Create a skill from scratch or start from a template.
- Preview and import an instruction-only `SKILL.md`, edit it, or export your own.
- Choose a skill in chat to prepend its `/command` while keeping your existing draft.
- Invoke it explicitly for a turn and inspect the instructions used afterward.

Skills supply text instructions. They cannot install tools, execute scripts or grant extra access. Patterns remain available for ready-made workflows.

### Spaces · Pro

Describe a tracker, planner or board, then pin the resulting **Space** where you can come back to it.

- Build a home for a workout tracker, project board or daily plan.
- Pin, rename and remove Spaces; add local items manually.
- Bring in data through supported connected apps.
- Refresh on demand or choose a refresh cadence while the Spaces screen is open.
- Review up to ten saved revisions and restore an earlier version while preserving the version you replaced.
- Export a Space as local HTML or text, and link it to a project.

_“Build a tracker for my workouts” is a good place to start._

### Voice and transcription

Speak a thought while it's fresh, review the transcript, and send it when you're ready.

- Transcribe on-device with **Whisper**, or explicitly choose a connected cloud transcription provider.
- Edit the transcript in the composer before sending.
- Hear replies with downloaded **Kitten, Kokoro or Supertonic** neural voices.
- Download, preview, select and remove voices from the app.
- Use automatic reading or per-message playback, with a stop control when you need quiet.
- Choose fast or larger **English and multilingual Whisper packs**, with pinned, verified downloads and language controls.
- In **Talk to Thread**, review each turn or opt into hands-free conversation. The latter requires a local model, a speech pack and a neural voice. Pausing ends your turn and the microphone waits until playback finishes. Keep up to six turns, then export them or continue from an editable chat draft.

Voice and vision features depend on the chosen models and device resources. Cloud transcription asks for a provider/server choice before uploading a recording.

### Meeting capture

With everyone’s permission, open **+ → Voice** to record a meeting or import WAV, MP3, M4A or AAC audio. Your chosen **Whisper speech pack** turns it into editable text on your device. Review the words, save the transcript to your workspace, then ask your selected model for a summary and proposed action items.

- Keep the app open while recording: Capture stops when the app leaves the foreground. Recordings and imports are limited to **60 minutes**; imported files must be no larger than **256 MiB**.
- Audio is written in small WAV pieces. Retained recordings can be retried after a transcription failure; completed pieces from an interrupted recording can be recovered. An unfinished piece may be lost.
- Audio stays on your device. A cloud summary requires an explicit text-sharing choice naming the selected model/provider. Local transcription needs a one-time model download of about **78 MB**.
- Save to **Memory** or open the text in a new chat only when you choose. Delete a capture to remove its owned audio and saved text; separately saved Memory/chat copies have their own delete controls.
- Review timestamped transcript segments, play the retained audio, jump to a segment and bookmark a useful moment.
- Export reviewed text and turn selected, editable actions into project tasks. Correct names and dates before saving; a model suggestion is not an agreed commitment.

Capture keeps up to 100 records. Import codecs, transcription quality, speed and resource use depend on your device. Speaker identification and background/locked-screen recording are not available. Review summaries before relying on names, decisions or deadlines.

### Android widget and sharing

The **Quick capture** Android widget opens Home, a task draft, Voice or Chat. Use Android’s **Share** sheet for text, images, documents and audio. For a screenshot, tap **Read text on device** and correct the words. Use them in an editable draft or task, or save them locally as a TXT document. Documents go to your local library and audio goes to Capture for transcription when you choose.

**On independently configured Firebase builds**, use **Home → … → Draft on other devices** to save or retrieve one text draft. The app checks for more recent changes before saving. No draft is sent automatically.

### Offline mode

Turn on **Settings → Data & privacy → Stay on this device** to pause content connections, including cloud chat and transcription, web tools and connected apps. A readiness panel helps you check your downloaded model and speech packs before you go offline.

Model and voice downloads, catalog checks, sign-in, purchases and exports you explicitly choose remain separate internet or sharing actions. This setting does not control Android backups or other apps. Downloaded neural voices work locally; system voices pause because their offline eligibility cannot be verified.

### Images and the camera

Bring a photo into the conversation from your camera or gallery, preview your selected images, and use a compatible vision model to help understand them.

**Video Threads** add a live camera view: set the prompt, choose the capture interval, and read streaming observations over the camera image. Start and stop the camera as needed. Video Threads use a loaded local multimodal model with vision enabled.

### Tools and connections

Enable the talents a Thread needs, then put them to work in conversation.

| Talent                        | What you can do                                                                                                                                |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Web search & page reading** | Find sources and bring page content into chat. Search supports configured Tavily, Brave, Exa and Parallel providers.                           |
| **Calculator & date/time**    | Evaluate expressions and look up date/time information without relying on a guessed answer.                                                    |
| **JavaScript sandbox**        | Run on-device calculations, sort data, parse results and transform text in an isolated computation environment.                                |
| **HTML previews**             | Create self-contained visual previews, interactive widgets and small games inline, then inspect their code.                                    |
| **Browser tools · Pro**       | Navigate pages, click, type and extract content through the built-in browser.                                                                  |
| **Composio**                  | Connect supported apps such as Gmail, Google Calendar, GitHub, Slack and Notion through your own Composio project.                             |
| **MCP**                       | Add compatible remote Model Context Protocol servers and expose their tools to your Threads. OAuth and bearer-token connections are supported. |

Connected services use your configuration, credentials and permissions. Available tools depend on the model, enabled talents, edition and active entitlement.

### Android routines · Pro

Create, record, edit and run **user-authored Android Routines** for repeatable sequences. A Thread with the routine talents can list and run the routines you've defined.

Routines use Android Accessibility with system consent.

### Model settings and benchmarks

- Adjust context, device/GPU layers, CPU threads and batching.
- Configure model chat templates, system prompts, special tokens, stop words and reasoning overrides.
- Tune temperature, token limits, top-k/top-p/min-p sampling, repetition penalties, Mirostat, seed and other supported generation settings.
- Explore compatible Flash Attention, KV-cache settings, speculative draft models, mmap/mlock, auto-offload and Android repacking options.
- Run **local-model benchmarks** with Fast, Default or custom settings; compare speed, duration, memory and device details.
- Keep or delete benchmark history and open the linked community leaderboard.

Advanced controls vary by model and device. Start with the defaults, then experiment.

## Customize your assistant

Tap the avatar on Home or in Chat. Try a look and tap the preview to cycle expressions. Use **Motion** to pause it. Open **Customize → Colors → Shuffle look** to vary the colors. See the [design guide](../DESIGN_LANGUAGE.md).

## Purchases

Some tools in the source tree have entitlement checks for Google Play Billing. Do not assume that subscriptions or the MCP add-on can be purchased from a GitHub test build. You can save and search your own material without a purchase. The [read-only MCP companion](../tools/thread-knowledge/README.md) uses an approved export and works independently of in-app tool entitlements.

## Technical references

- [Agent and talent engines](../src/services/talents/) · [Completion engines](../src/api/completionEngines.ts) · [Routing](../src/services/router/)
- [MCP](../src/services/mcp/README.md) · [Composio](../src/services/composio/README.md) · [Browser](../src/services/browser/README.md) · [JavaScript sandbox](../src/services/sandbox/README.md) · [Billing](../src/services/billing/README.md)
- [Versioned Thread artwork](../assets/brand/README.md) · [Avatar renderer studies](../assets/brand/versions/thread-avatar-v3/) · [Visual reference archive](../doc/screenshots/README.md) · [Design language](../DESIGN_LANGUAGE.md)
- [Testing guide](testing-handoff.md) · [Release requirements](play-submission-requirements.md) · [Build from source](../BUILD_ON_YOUR_MACHINE.md)
