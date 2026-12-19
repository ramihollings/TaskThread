# Task Thread feature guide

[Walkthrough and Android download](../README.md)

## Remember something on the development branch

A thread is a topic. Each knot holds one note, link, excerpt or saved story. Start on the welcome screen or Home. Type “A lunar eclipse happens at full moon”, paste a link or choose a file. Tap **Review knot** for text or links. The file picker opens a preview when you choose a readable document.

Check the source and pick a thread such as **#astronomy**. Confirm **Save to #astronomy**, then open that topic near the avatar. To try private search, type “When can a lunar eclipse happen?” on Home and tap **Ask privately**. Open the source or tap **Answer on device** with a local model loaded. **Notebook** lets you edit, delete or export your saved material. The [private knowledge walkthrough](private-knowledge-agent.md) explains what is searched and what syncs.

Want another agent to use a detail? On Android tap **Choose excerpts for an agent** under the private results. Review each passage, mark unresolved information **Needs verification** and save the selection privately. The [connector guide](../tools/thread-knowledge/README.md) explains how to use this plain JSON copy.

On this branch, use the **…** menu on Home for recaps and agreements. The following walkthrough describes the 0.51.0 test APK.

## One project from start to sign-off

1. **Capture the request.** From Home, paste a brief or tap the microphone to record with everyone’s consent. The + button offers quick access across the app. Use Projects to link a conversation, its documents and the tasks you accept.
2. **Check what arrived.** Tap Home → Try a sample review. The three client clips use the same words. Compare each gesture with the proof, then open a saved Astra finding and replay its timestamp. Hear Thread plays a recorded summary. No account is needed.
3. **Try your own work.** Paste one requirement per line and choose Start recap → Check privately. Save your findings and return through My agreements → Open device drafts. Optional [personal OpenAI reviews](agreement-evidence.md#use-your-own-openai-key-on-android) require an eligible, separately billed project.
4. **Follow through.** Draft a response and decide what to share. Review deadlines in Activity → Today. Keep notes and useful links in Projects → Notebook. Activity → Feed and Ideas help you find material for the next project.
5. **Find any tool.** Search Explore for Capture, Skills, Memories, voice, local models or help. Open the gear on any main tab for Settings. Assistant settings puts the ChatGPT status and OpenAI API option first. Other options remain in AI providers.

[See the Android tour and download requirements](https://task-thread.subdued-ellipse.workers.dev/android/) · [Compare the web example](https://task-thread.subdued-ellipse.workers.dev/demo/)

## Ask before treating an idea as a requirement

Play Take C and inspect the **Unclear** design choice. In the separate logo example, use **Simulate client confirmation** to see a suggestion become a request. When reviewing your own recording on Android, use **Client confirmed this** only for an agreed change. **Treat as a suggestion** puts it back on hold. In private checklists the labels are English wording hints. Read and edit the draft before sharing it.

After any web review, **Give feedback** opens an email draft containing only the example name and what you type. After a public sample, **Share result** creates a challenge link. A friend answers first and can then compare their choice with yours. Edited replies and private checklists stay out of the link.

## The field work demo

[Compare the contractor’s invoice](https://task-thread.subdued-ellipse.workers.dev/demo/field/) or use **Home → Try a sample review → Try the fence invoice** on Android. Eight panels at $75 each plus $60 haul-away come to $660. The invoice has two more. Check the $150 difference, then add the signed change and compare the reply. No live API, payment or message is involved.

**Coming soon** · ChatGPT sign-in, account sync, shared reviews and the cloud Hub. The 0.51.0 APK uses local storage and optional personal provider keys. Back up cloud-only data before switching from earlier Firebase builds.

## Feature tour

### 🧠 Pick your model. Find your pace.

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

### 💬 Keep the conversation moving

Brainstorm, write, explain, debug—or take an answer in a completely different direction.

- **Streaming replies** and a stop button for when you've seen enough.
- Edit a prompt, regenerate an answer, or try the answer with another model.
- Read Markdown, tables and syntax-highlighted code, with handy copy controls.
- Expand reasoning and adjust thinking/effort controls on supported models.
- See generation speed, latency and other inference statistics alongside your replies.
- Rename, pin, duplicate or delete conversations; manage multiple chats from the drawer, including bulk export and deletion.
- Export the current chat as Markdown or JSON, export chat collections, and import JSON conversations.

### 🎭 Build your own cast of Threads

Create a focused assistant for work, a roleplay character for a story, or a Video Thread for looking at the world around you. Give each one a job and a personality of its own.

- Give each Thread a name, description, model and system prompt.
- Write its instructions yourself or use AI-assisted prompt generation.
- Customize roleplay parameters, greetings, suggested prompts and colors.
- Choose its talents and generation settings so it has the tools its job needs.
- Search and filter your collection, share individual Threads, or import/export a collection.

_A patient study partner, a picky editor, a curious camera companion—your cast, your call._

### 🧩 Skip the blank page with Patterns

Patterns give recurring tasks a useful starting point. Browse **100 bundled Patterns** across **Writing, Creativity, Analysis, Research, Study, Summarize and Productivity**.

- Search by name, explore a category, and favorite the ones you reach for most.
- Run a Pattern on pasted text or a **PDF, TXT or DOCX attachment**. Scanned PDFs need selectable text; attachments retain the 10 MiB and 12,000-character limits.
- Open the result in its own chat, ask follow-up questions, and stop a run when you need to change direction. Patterns use the selected model and their suggested tools rather than the Thread staged for another chat.
- Start with **15 free Patterns**; the full library is part of **Task Thread Pro**.

_Try turning rough notes into an action plan, simplifying a tricky passage, or giving a draft a fresh angle._

### Find something you saved

**Projects → Notebook** brings together notes, links and saved stories. Save a thought from Home or the Android share sheet. Repeated topics, websites and your own tags become filters automatically. Tap one to narrow the list, then tap it again to clear it.

Open a note or story to see related items. A short label explains the connection. Follow a task to its editor, review a general memory or go back to the previous note. Search also checks document passages and workspace titles. With the optional MiniLM pack installed, it recognizes similar wording on this device. Review the [illustrated Notebook guide](../README.md#6-build-a-personal-notebook) for examples.

**Activity → Ideas** can resurface one older note per day. Tap it to review, or choose **Hide for two weeks**. Opening the note also pauses reminders about it on this device. This does not edit the original or turn it into an assistant memory.

### 🧠 Keep the details that matter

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

### 📚 Ask your own documents

Give your Thread something real to work with. Import **PDF, TXT or DOCX** files into a local document library, search their text, and open a conversation about the files you select.

- Extract PDF text on your device, with page boundaries preserved.
- Bring matching excerpts into chat and open their original source pages from **Context used**.
- Link documents to a project so its conversations can find relevant passages.
- Remove a document and its owned copy from the library when you are finished.

Search uses local text matching. Scanned PDFs need OCR, which is not included yet. Excerpts cover only part of a document; check citations and ask specific questions when you need detail. Deleting a source does not remove excerpts already saved in chat history.

### 🗂️ Give every idea a next step

Create a **Project** for a trip, a course, a client brief or your next big thing. Keep its conversations, documents, meetings, memories and Spaces together without copying them into separate silos.

- Write a project brief, choose it for a conversation and include its open tasks as context.
- Create and edit tasks, move them between **To do**, **Doing** and **Done**, and organize them by date or project.
- Review meeting action proposals before turning them into tasks, with a link back to their source.
- Use an Inbox for unassigned tasks and open a task’s original conversation or meeting.
- Remove a project without deleting the linked conversations, documents or saved work.

Type “Call Sam tomorrow at 3 pm” on Home or in the task editor. Review the suggested date and time before saving. Normal saves organize your list. On Android you can also open Calendar, set an alert and save the proposed event. Calendar events and tasks are separate copies.

Enable **Daily briefings on this phone** in Settings for a local morning plan and evening recap. Home also follows up on unfinished work. Dismiss a single suggestion for today with **×**.

### ✨ Bottle your best instructions

Create reusable **Skills** for the way you like to write, plan or review. A thoughtful brief becomes a little shortcut you can use again.

- Create a skill from scratch or start from a template.
- Preview and import an instruction-only `SKILL.md`, edit it, or export your own.
- Choose a skill in chat to prepend its `/command` while keeping your existing draft.
- Invoke it explicitly for a turn and inspect the instructions used afterward.

Skills supply text instructions. They cannot install tools, execute scripts or grant extra access. Patterns remain available for ready-made workflows.

### 📌 Give your ideas a Space · Pro

Describe a tracker, planner or board, then pin the resulting **Space** where you can come back to it.

- Build a home for a workout tracker, project board or daily plan.
- Pin, rename and remove Spaces; add local items manually.
- Bring in data through supported connected apps.
- Refresh on demand or choose a refresh cadence while the Spaces screen is open.
- Review up to ten saved revisions and restore an earlier version while preserving the version you replaced.
- Export a Space as local HTML or text, and link it to a project.

_“Build a tracker for my workouts” is a good place to start._

### 🎙️ Talk it through

Speak a thought while it's fresh, review the transcript, and send it when you're ready.

- Transcribe on-device with **Whisper**, or explicitly choose a connected cloud transcription provider.
- Edit the transcript in the composer before sending.
- Hear replies with downloaded **Kitten, Kokoro or Supertonic** neural voices.
- Download, preview, select and remove voices from the app.
- Use automatic reading or per-message playback, with a stop control when you need quiet.
- Choose fast or larger **English and multilingual Whisper packs**, with pinned, verified downloads and language controls.
- In **Talk to Thread**, review each turn or opt into hands-free conversation. The latter requires a local model, a speech pack and a neural voice. Pausing ends your turn and the microphone waits until playback finishes. Keep up to six turns, then export them or continue from an editable chat draft.

Voice and vision features depend on the chosen models and device resources. Cloud transcription asks for a provider/server choice before uploading a recording.

### 📝 Turn meetings into next steps

Open **Capture** to record a meeting or import WAV, MP3, M4A or AAC audio. Your chosen **Whisper speech pack** turns it into editable text on your device. Review the words, save the transcript to your workspace, then ask your selected model for a summary and proposed action items.

- Keep the app open while recording: Capture stops when the app leaves the foreground. Recordings and imports are limited to **60 minutes**; imported files must be no larger than **256 MiB**.
- Audio is written in small WAV pieces. Retained recordings can be retried after a transcription failure; completed pieces from an interrupted recording can be recovered. An unfinished piece may be lost.
- Audio stays on your device. A cloud summary requires an explicit text-sharing choice naming the selected model/provider. Local transcription needs a one-time model download of about **78 MB**.
- Save to **Memory** or open the text in a new chat only when you choose. Delete a capture to remove its owned audio and saved text; separately saved Memory/chat copies have their own delete controls.
- Review timestamped transcript segments, play the retained audio, jump to a segment and bookmark a useful moment.
- Export reviewed text and turn selected, editable actions into project tasks. Correct names and dates before saving; a model suggestion is not an agreed commitment.

Capture keeps up to 100 records. Import codecs, transcription quality, speed and resource use depend on your device. Speaker identification and background/locked-screen recording are not available. Review summaries before relying on names, decisions or deadlines.

### 📥 Bring a thought into Thread

The **Quick capture** Android widget opens Home, a task draft, Voice or Chat. Use Android’s **Share** sheet for text, images, documents and audio. For a screenshot, tap **Read text on device** and correct the words. Use them in an editable draft or task, or save them locally as a TXT document. Documents go to your local library and audio goes to Capture for transcription when you choose.

**Coming soon for standalone users.** On a separate Firebase-enabled build, use **Home → … → Draft on other devices** to save or retrieve one text draft. The app checks for more recent changes before saving. No draft is sent automatically.

### 🔒 Make room for offline focus

Turn on **Settings → On-device workspace → Stay on this device** to pause content connections, including cloud chat and transcription, web tools and connected apps. A readiness panel helps you check your downloaded model and speech packs before you go offline.

Model and voice downloads, catalog checks, sign-in, purchases and exports you explicitly choose remain separate internet or sharing actions. This setting does not control Android backups or other apps. Downloaded neural voices work locally; system voices pause because their offline eligibility cannot be verified.

### 📷 Give your Thread a view

Bring a photo into the conversation from your camera or gallery, preview your selected images, and use a compatible vision model to help understand them.

**Video Threads** add a live camera view: set the prompt, choose the capture interval, and read streaming observations over the camera image. Start and stop the camera as needed. Video Threads use a loaded local multimodal model with vision enabled.

### 🛠️ Give your assistant a toolbelt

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

### 🔁 Put familiar steps into a Routine · Pro

Create, record, edit and run **user-authored Android Routines** for repeatable sequences. A Thread with the routine talents can list and run the routines you've defined.

Routines use Android Accessibility with system consent.

### 🧪 A workbench for model explorers

If you enjoy finding just the right model setup, there are plenty of knobs to turn.

- Adjust context, device/GPU layers, CPU threads and batching.
- Configure model chat templates, system prompts, special tokens, stop words and reasoning overrides.
- Tune temperature, token limits, top-k/top-p/min-p sampling, repetition penalties, Mirostat, seed and other supported generation settings.
- Explore compatible Flash Attention, KV-cache settings, speculative draft models, mmap/mlock, auto-offload and Android repacking options.
- Run **local-model benchmarks** with Fast, Default or custom settings; compare speed, duration, memory and device details.
- Keep or delete benchmark history and open the linked community leaderboard.

Advanced controls vary by model and device. Start with the defaults, then experiment.

## Customize your assistant

Tap the avatar on Home. Choose a Loop & Knot variation or tap **Shuffle**. Open **Advanced** for individual controls. See the [animated avatar preview](../README.md#meet-your-thread).

## Purchases

Task Thread Pro uses Google Play Billing for monthly and yearly plans. The MCP add-on is separate. Availability and prices depend on Google Play and your account. Test builds may have limited billing access.

## Technical references

- [Agent and talent engines](../src/services/talents/) · [Completion engines](../src/api/completionEngines.ts) · [Routing](../src/services/router/)
- [MCP](../src/services/mcp/README.md) · [Composio](../src/services/composio/README.md) · [Browser](../src/services/browser/README.md) · [JavaScript sandbox](../src/services/sandbox/README.md) · [Billing](../src/services/billing/README.md)
- [Versioned Thread artwork](../assets/brand/README.md) · [Avatar renderer studies](../assets/brand/versions/thread-avatar-v3/) · [Visual reference archive](../doc/screenshots/README.md) · [Design language](../DESIGN_LANGUAGE.md)
- [Testing guide](testing-handoff.md) · [Release requirements](play-submission-requirements.md) · [Cloud setup](cloud-environment-handoff.md)
