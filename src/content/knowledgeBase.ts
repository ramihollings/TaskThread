import {standalone, syncComingSoon} from '../config/distribution';
/**
 * Knowledge base content — Help & knowledge base screen.
 *
 * All help strings live here, in one module, NOT in src/locales/
 * (the rename worker owns the locale files). English only for now;
 * the module is the single source the screen renders and searches.
 *
 * Facts below are grounded in these implementations:
 * - Capture: src/services/meetings/ and src/store/MeetingStore.ts.
 * - Threads + descriptions: src/store/onboarding/onboardingPals.ts
 *   ("No Thread" option: src/components/ChatPalModelPickerSheet/).
 * - Patterns: src/assets/patterns.json — 100 patterns, 15 free.
 * - Router / Auto mode: src/services/router/ (local 1–4B model first,
 *   cloud when the message needs more).
 * - Providers: src/api/providerConnect/presets.ts — OpenAI, Anthropic,
 *   xAI, Google Gemini, OpenRouter, Custom server.
 * - "Answered on-device / Answered by cloud" labels:
 *   src/components/AssistantTurnFooter/ (unit-tested strings).
 * - Memory: src/store/MemoryStore.ts — consolidation on by default,
 *   cloud consolidation off by default (opt-in).
 * - Composio: src/services/composio/README.md — your own API key,
 *   sent as the x-api-key header to backend.composio.dev; no
 *   Task Thread server, 25-tool cap.
 * - MCP: src/services/mcp/ — Streamable HTTP, HTTPS-only endpoints,
 *   own 25-tool cap (MAX_MCP_TOOLS), one-time add-on
 *   (src/services/billing/products.ts: MCP_ADDON_SKU).
 * - Pro gates: Routines / browser tools / Spaces refuse for free
 *   users (src/services/talents/RoutinesEngine.ts,
 *   BrowserEngines.ts, SpacesEngine.ts); prices and eligible trials
 *   come from Google Play's configured offers.
 * - Startup diagnostic: src/services/startupDiagnostic.ts — shown on
 *   the loading screen and in App Info (AboutScreen.tsx).
 *
 * Prices are deliberately NOT stated here: the app shows the price
 * from Google Play, and the suggested $9.99/mo / $79.99/yr figures
 * are not final. Articles say "pricing in the app" instead.
 */

export interface KnowledgeArticle {
  /** Stable id — also usable as a deep-link anchor by the tutorial. */
  id: string;
  /** Short section grouping shown above the title. */
  category: string;
  title: string;
  /** Plain-language body. Paragraphs are separated by blank lines. */
  body: string;
}

export const KNOWLEDGE_BASE_ARTICLES: readonly KnowledgeArticle[] = [
  {
    id: 'projects-tasks',
    category: 'Workspace',
    title: 'Projects: keep the idea and its next steps together',
    body: [
      'Open Library → Projects to organize tasks as To do, Doing or Done. Unassigned tasks stay in your Inbox. On Home, try “Call Sam tomorrow at 3 pm” and tap Review reminder. Check the title and local time before saving. Automatic date detection understands English and skips recurring requests.',
      'For a notification on Android, use Save and open Calendar, set an alert and save the event. The task and event are separate. Editing one leaves the other unchanged.',
      'In Settings → Appearance & voice, enable Daily briefings on this phone. Home can suggest a first task at 8 am and show completed work and tomorrow’s deadlines at 6 pm. Dismiss a suggestion for the day with ×.',
      'In Memories, type [[ at the end of a note to link another memory. Open Connections to see linked notes and related topics from the same project or global collection.',
      'Use the project picker in chat, Documents, Capture, Memories and Spaces to connect your work. A project conversation can use its open tasks and matching document excerpts. Moving a conversation does not remove text already in its history.',
      'Review meeting action proposals before saving tasks. A source link takes you back to the original meeting or conversation. Removing a project keeps the original content and moves its tasks to Inbox. Saved project memories retain their restricted scope until you explicitly change it.',
    ].join('\n\n'),
  },
  {
    id: 'local-documents',
    category: 'Library',
    title: 'Documents: ask a question and check its sources',
    body: [
      'Open Library → Files → Manage documents to import PDF, TXT or DOCX files. Text extraction and search run locally. PDFs retain page numbers; TXT and DOCX use a text section. For a scanned page without selectable text, share a screenshot on Android and choose Read text on device.',
      'Ask a specific question about a selected document, or request a partial overview of sampled excerpts. Search uses text matching, not semantic embeddings. No match means there is no supporting excerpt. Open Context used beneath a reply to inspect exactly what was supplied and return to its source page; a citation does not guarantee a correct answer.',
      'The library allows 100 documents, 20 MiB per file, 500 MiB of originals, 500 PDF pages and one million extracted characters per document. The loaded model has a separate context limit, so it receives only selected excerpts. Removing a source does not erase excerpts already saved in conversation history.',
    ].join('\n\n'),
  },
  {
    id: 'instruction-skills',
    category: 'Library',
    title: 'Skills: reuse a brief with a /command',
    body: [
      'Open More → Skills to create reusable instructions, choose a starting template, or preview an imported SKILL.md. Give the skill a unique command. In chat, the Skills button inserts /command at the start of your draft while retaining your text.',
      'A skill is used only when you explicitly invoke its command for a turn. It cannot install tools, execute scripts or grant permissions. Context used shows the instructions supplied. A long skill may need a larger model context window; shorten it if the app cannot fit the complete instructions.',
    ].join('\n\n'),
  },
  {
    id: 'offline-workspace',
    category: 'Privacy',
    title: 'Stay on this device and check offline readiness',
    body: [
      'Save a backup on Android 8 or later in More → Settings → Data & privacy → Back up & restore. Choose a phone folder or a cloud provider in the file picker. Keep the passphrase separately. Check & restore lets you verify a backup before changing anything. A cloud file is a snapshot. It does not keep two devices in sync.',
      'Settings → Data & privacy → Offline availability shows downloaded chat, Whisper and spoken-reply readiness. Turn on Stay on this device to pause content connections, including cloud chat/transcription, web tools, connected apps and remote message images. Auto routing cannot select cloud replies in this mode.',
      'Download a compatible model and any speech packs before going offline. Downloaded Kitten, Kokoro and Supertonic voices run locally. System voices pause because their network eligibility cannot be verified. Model and voice downloads, catalog checks, sign-in, purchases and explicit exports are separate network/sharing actions. This control is not airplane mode and does not control device backups.',
      'Settings → Assistant settings → On this device → Device picks suggests models for your phone. Enable catalog updates to check GitHub for new recommendations. Check catalog refreshes the list on demand. Your downloads stay in place. Use Browse Hugging Face to search for other GGUF files. Check memory and compatibility before downloading.',
    ].join('\n\n'),
  },
  {
    id: 'voice-and-sharing',
    category: 'Capture',
    title: 'Talk to your Thread and share into your workspace',
    body: [
      'Open Capture → Talk to Thread for a local voice conversation. Review each turn, or choose Start hands-free with a loaded local model, a speech pack and a neural voice. Pause to get a reply. Listening resumes after playback. Stop at any time or leave the screen. Export up to six turns or open an editable chat draft to keep them.',
      'Add the Android Quick capture widget to open Home, Task, Voice or Chat. You can also share text, images, documents or audio into Task Thread. For a PNG, JPEG or WebP screenshot, choose Read text on device. Correct the words before opening a draft, creating a task or saving a TXT document.',
      'Shared files go to a temporary inbox that holds five items and up to 512 MiB of files. Copies are removed after use or dismissal. The inbox clears expired items on the next check after 24 hours. You choose when to transcribe shared audio.',
      standalone
        ? syncComingSoon
        : 'To sync only notes, links, saved stories and subscriptions, sign in to the same account on both Android phones. Under Settings → Data & privacy → Account & sync, choose Sync only Notebook and feed on each. Tap Sync now after edits. Enable workspace sync is a broader option that includes chats and document text. Firebase sync also propagates deletions and does not offer end-to-end encryption. To share only a draft, sign in with the same Firebase account and tap Home → … → Draft on other devices. Save up to 4,000 characters. Load the text on another phone and append it to any existing Home draft. If a newer copy is available, reload it before saving again.',
    ].join('\n\n'),
  },
  {
    id: 'meeting-capture',
    category: 'Capture',
    title: 'Meetings: record, import, and find next steps',
    body: [
      'Open Capture to record a meeting or import WAV, MP3, M4A or AAC audio. Choose a fast or larger English/multilingual Whisper pack, about 78 or 148 MB, for on-device transcription. Imported audio is decoded with your device codecs, so support depends on the device.',
      'Keep Task Thread open while recording. Leaving the foreground stops recording and retains its audio for later transcription; background and locked-screen recording are not available. Recording and import are limited to 60 minutes, with a 256 MiB import limit. Audio is written in three-minute WAV pieces rather than held for an entire meeting in memory.',
      'Review the transcript, correct any mistakes, and choose Save to workspace. Capture history holds up to 100 records. Retained audio can be transcribed again after an error. Completed pieces from an interrupted recording can be recovered, but an unfinished piece may be lost. Unsaved text edits can be lost when the app closes.',
      'Summary & action items uses your assistant connection. Audio stays on your phone. If the model is remote, you must explicitly share the transcript text with the named model/provider. The app processes bounded sections and combines their notes; review names, decisions and deadlines before relying on the result. Speakers are not automatically identified.',
      'Save to Memory and Open text in chat are separate choices and use the summary when present, otherwise the transcript. Opening chat saves a local text copy without sending a request. Delete a capture to remove its owned audio and text; delete separate Memory notes or chats through their own controls. Storage and deletion errors are shown so you can retry.',
      'Review timed transcript segments, play retained audio, seek to a moment, save bookmarks and export the text. Timing is approximate; edited words are not automatically realigned. Select and edit proposed actions before saving them as source-linked project tasks.',
    ].join('\n\n'),
  },
  {
    id: 'getting-started',
    category: 'Start here',
    title: 'Getting started with Task Thread',
    body: [
      'Save a thought or link as your first knot. A thread is a topic. Task Thread finds recurring subjects in saved notes and stories. You can also add #topics to connect a knot to several threads.',
      'Tap a topic near the avatar to browse its knots. Follow another topic under a knot to see what connects them. Tap Your knowledge to browse everything you saved. Tap a knot to open its original in Notebook.',
      'Choose Ask about these knots to select up to five excerpts. Mark anything uncertain Needs verification. Review in Chat creates an editable question. Check the model before sending. Cloud providers receive the text you send and may charge for usage.',
      'On Home, paste a link or text and tap Review knot. Use + → File to choose a local file. Text, Markdown, HTML, EML, DOCX and text-based PDFs support previews up to 10 MiB. Other files can be kept as a reference. Check the preview, choose a thread and confirm the save. Links stay unopened. If Thread asks for a missing detail, tap to start a second note. Check it before you save. Ask privately looks for evidence on your phone in notes, saved stories, personal document pages and open Inbox tasks without an attached source. It skips project material, recordings and chat history. Tap a result to open the source. Draft task lets you edit before saving.',
      'Answer on device uses a loaded local model and shows a quote you can check. It never uses a connected provider. If the answer is unclear, read the original. Done clears your question. For a plain text copy of saved notes and stories, open Notebook on Android and choose Export Notebook at the bottom. Use a private destination. Uninstalling can lose local notes.',
      'On Android, tap Choose excerpts for an agent under private results. Select only the text you want to share. Mark uncertain details Needs verification. Save selected creates an unencrypted JSON copy for a trusted agent. Changing your notes afterward leaves the copy unchanged.',
      'On Home, write one term per line and tap … → Start recap. Check privately lets you record a finding for each term. Use Library → Projects → Agreements → Open device drafts to return.',
      standalone
        ? syncComingSoon
        : 'To get feedback, sign in under Settings → Data & privacy → Account & sync. Open a recap and tap Invite a reviewer. Check the preview before sharing. Private drafts stay in the profile that saved them.',
      'For questions, tap Chat and review your text before sending. Task Thread prepares an installed assistant or restores a connection. Use Settings → Assistant settings to set up replies or Manage models for downloads and connections.',
      'Thread matches compare downloaded stories with notes and saved stories on your device. Open a match on Home or in Inbox → Ideas to see the shared words, trim the excerpt and choose a tag. Save knot adds the displayed note. You can skip it instead. In + → Feeds, select a publisher and turn Matches off for any feed or opt into Daily on Home to check a public feed when you open Home, at most once every 24 hours. This sends the feed address to the publisher or the topic to Google News. Connections to Composio and MCP stay manual.',
      'Inbox → Reading brings feeds, files, email and web articles together. Tap + in the dock or use Android Share for text and links. Open a story and tap Read article to contact its site. Keep offline retains the text. Tap a passage and choose Clip to knot, check the source and pick a thread. Import a full document through Documents to search its pages.',
      'Open + → Mail to connect a mailbox using your email address and a provider app password. Only public IMAP servers over TLS on port 993 are supported. The latest 25 messages load at sign-in and on manual refresh. Previews and mail flags stay in memory. Reply and Compose open your installed mail app. Disconnect removes the saved login. Any knots you confirmed remain in Notebook.',
      'In + → Feeds follow a topic or publisher. Tap Show image to request a preview, or turn on Load story images in Inbox settings. Reading and Ideas can request images from publishers for the first three stories. Stay on this device pauses these requests.',
      'Open More and search for a feature by name, including Patterns, Spaces, Memories and Routines. Tap the Home avatar to try six Loop & Knot styles.',
    ].join('\n\n'),
  },
  {
    id: 'threads',
    category: 'Threads',
    title: 'Threads: Pip, Codie, Mentor, Echo, and Writer',
    body: [
      'A Thread is the personality answering in a chat. The five built-in Threads are:',
      'Pip — everyday. A friendly Thread for questions, planning, and finding a place to start.\nCodie — coding. A coding partner for writing, debugging, and explaining code.\nMentor — learning. A patient tutor for exploring ideas and learning step by step.\nEcho — roleplay. A creative companion for characters, scenes, and stories.\nWriter — writing. A writing partner for drafting, polishing, and finding the right words.',
      'The default Task Thread style answers without an added personality.',
      'Changing your style in chat keeps your current connection. Choose Task Thread in Styles to return to the default.',
      'You can make your own Threads too. On the Threads screen, tap the + button to create one with your own name, description, and instructions. Custom Threads work the same way as the built-in five.',
    ].join('\n\n'),
  },
  {
    id: 'models',
    category: 'Models',
    title: 'Models: on-device, cloud, and Auto mode',
    body: [
      'Task Thread can answer in two places. On-device means a small model (usually 1–4 billion parameters) downloaded to your phone answers without the internet. Cloud means a bigger model from a provider you connect answers over the internet.',
      'Auto mode is initially on for new chats. An explicit choice turns it off. It can choose a connected cloud provider for a demanding request and use an on-device model for lighter messages. Without a cloud provider, it uses an available on-device model. A compatible model must be downloaded and loaded for local replies.',
      'Open More → Settings → Assistant settings to manage downloads and providers. In the composer, use the arrow to change your style or open Advanced for Auto and individual models.',
      'Cloud models need a provider key (BYOK — bring your own key). In More → Settings → Assistant settings, under OpenAI & other providers, add a key for OpenAI, Anthropic, xAI, Google Gemini, OpenRouter, or a custom server. Your key is stored on your device and sent to that provider to connect and make requests. Coming soon · ChatGPT and Grok plan sign-in. OpenAI API charges are separate from ChatGPT subscriptions.',
      'After each reply, a small line under the answer tells you where it came from. "Answered on-device" means the phone answered it. "Answered by cloud" means a cloud model answered it, and it names the provider and model. "No cloud connected — answered on-device" means the message wanted the cloud, but no provider is connected, so the phone answered it instead.',
    ].join('\n\n'),
  },
  {
    id: 'privacy',
    category: 'Privacy',
    title: 'Privacy: what stays on your phone',
    body: [
      'Your chats, Threads, and memories are saved on your device. An on-device model processes its replies there. Cloud models and connected tools can send content over the internet when you use them.',
      'A cloud reply sends conversation content to the provider you connected, such as OpenAI or Anthropic. Web search sends your query to the selected search provider. Reading a page may send its URL and content to that provider or the default reader service, r.jina.ai. Model downloads and other connected features also make network requests. Each external service has its own data policies.',
      '+ → Connections is optional. It lets you review a text resource from an MCP server or collect details from an app using your own Composio project. Reading resources needs no MCP add-on. Providers may bill you. A saved knot follows your Notebook sync settings. Composio chat tools require a separate opt-in in Settings.',
      'Composio connects your other apps — Calendar, GitHub, Slack, Notion, and more — so the app can act in them for you. You paste your own Composio API key in Settings. The app sends it to Composio as a request header, along with the tool request, and Composio runs the tool against the app you connected. There is no Task Thread server in the middle. Remove the key in Settings to stop new Composio requests from the app.',
      'MCP connects the app to tools hosted on servers such as GitHub, Notion, or Cloudflare. When a reply needs an MCP tool, the app sends the tool call from your phone to a server you added over an encrypted (HTTPS) connection. There is no Task Thread server in the middle. Plain HTTP MCP servers are not allowed.',
      'Memory notes are stored on your device. Using them in cloud chat and letting the cloud tidy them are separate settings, both off by default. Turn off "Tidy up memories when idle" to stop automatic consolidation. Saved notes remain until you delete them from the Memories screen.',
    ].join('\n\n'),
  },
  {
    id: 'pro',
    category: 'Pro',
    title: 'Pro: what is free and what is Pro',
    body: [
      'The free version includes chatting with Threads, on-device models, cloud models through your own provider keys, memory, and 15 of the 100 Patterns.',
      'Task Thread Pro unlocks the rest: all 100 Patterns, Routines, browser tools, and Spaces. Pro is a monthly or yearly subscription in the Play edition. See pricing in the app: Google Play supplies the price and any eligible trial offer before purchase. You can manage or cancel your subscription in Google Play.',
      'The MCP add-on is separate from Pro. It is a one-time purchase, not a subscription, and any user — free or Pro — can buy it once and keep it. See the MCP article for what it does.',
      'You can check whether you are Pro in Settings, at the top of the screen. If a feature says it needs Pro, tapping it will show you the upgrade screen.',
    ].join('\n\n'),
  },
  {
    id: 'routines',
    category: 'Pro features',
    title: 'Routines: record once, replay anytime',
    body: [
      'A Routine is a short macro you record and replay: you do the taps once, and Task Thread can repeat them for you later. It is a Pro feature.',
      'To make one, open the Routines screen and record a Routine: do the steps in the app you want repeated, then save it with a name. To run it, open Routines and tap it, or ask in chat and the app will run the Routine you name.',
      'Routines are deterministic — they replay exactly the steps you recorded, nothing more. The app cannot invent new steps or create a Routine by itself; if you ask for a brand-new automation in chat, it will tell you to create it on the Routines screen.',
      'Running a Routine needs the accessibility service turned on, because replaying taps uses it. The app will ask you to turn it on the first time you run one. Routines never run on their own in the background — you start each run.',
    ].join('\n\n'),
  },
  {
    id: 'spaces',
    category: 'Pro features',
    title: 'Spaces: trackers and planners you describe',
    body: [
      'A Space is a pinned screen you describe in words — a workout tracker, a moving checklist, a project board — and Task Thread builds it for you. It is a Pro feature.',
      'To make one, describe what you want in chat, for example "track my workouts". The app builds the Space and pins it on the Spaces screen, where you can open it anytime. Each Space shows what kind it is and which app its data comes from, if any.',
      'Spaces can refresh their data from apps you connected with Composio — for example, a Space that shows your calendar or your tasks. Refreshing happens when you open the app; Spaces do not refresh while the app is closed.',
      'Spaces are just screens — they do not run code on your phone beyond showing their content, and they cannot reach the internet on their own.',
    ].join('\n\n'),
  },
  {
    id: 'mcp',
    category: 'Add-ons',
    title: 'MCP add-on: connect tools from other servers',
    body: [
      'MCP (Model Context Protocol) lets Task Thread use tools hosted on other companies\u2019 servers — GitHub, Notion, Cloudflare, and others. The MCP client is a one-time purchase, not a subscription, and it is not part of Pro: free users can buy it too.',
      'Once you buy it, add an MCP server in Settings. The app ships with a few well-known servers ready to add, and you can add your own by pasting its address. Some servers need you to sign in; the app will walk you through that.',
      'MCP tools have their own cap of 25 tools, separate from Composio\u2019s 25. If you connect more than that, only the first 25 are available — remove a server or disconnect tools you do not use to make room.',
      'Only HTTPS servers are allowed, so every MCP connection is encrypted. If the add-on says "not published yet" in Settings, the product is not live in Google Play yet — check back after it is published.',
    ].join('\n\n'),
  },
  {
    id: 'troubleshooting',
    category: 'Troubleshooting',
    title: 'Troubleshooting: crashes, memory, downloads, cloud replies',
    body: [
      'App will not start or crashes: First, try closing the app fully and opening it again. If it crashes during startup, the loading screen shows a line like "Last launch reached: chat-mounted" — that is the startup diagnostic, and it tells you how far the app got before it stopped. App Info in the menu shows both this launch and the previous launch. If you report a crash, include those two lines and the app version shown there.',
      'Memory is not working: Check Settings → Data & privacy → Assistant memory. Memory consolidation needs to be on for the app to turn chats into durable notes. If it is on and nothing is being remembered, check the Memories screen to see what was saved, and make sure you are not expecting cloud consolidation — that is a separate switch, off by default, and it only helps if a cloud provider is connected.',
      'Model download is stuck: Downloads need Wi-Fi (or mobile data you allow) and free storage — models are roughly 1–3 GB each. Open the Models screen to see the download\u2019s progress; you can stop it there and start it again. If a download keeps failing, check you have enough free space, then try again on a stable connection. The download banner at the top of the screen takes you straight to the Models screen.',
      'Cloud replies are failing: If replies say "No cloud connected", add a provider key in More → Settings → Assistant settings. If a provider is connected but replies fail, check that the key is still valid and that your internet connection works. The error message may explain the cause. To continue on-device, select a compatible local model that is downloaded and loaded.',
      'Something else looks wrong: Note exactly what you tapped and what you saw, then check this help screen\u2019s article for that feature. If the app shows an error message, the message itself is the most useful thing to keep — it usually names the cause.',
    ].join('\n\n'),
  },
];

/**
 * Search the knowledge base. Matches the query (case-insensitive,
 * split on whitespace — every word must appear) against article
 * titles and body text. An empty query returns every article.
 */
export function searchKnowledgeBase(query: string): KnowledgeArticle[] {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .map(word => word.trim())
    .filter(Boolean);
  if (words.length === 0) {
    return [...KNOWLEDGE_BASE_ARTICLES];
  }
  return KNOWLEDGE_BASE_ARTICLES.filter(article => {
    const haystack = `${article.title}\n${article.body}`.toLowerCase();
    return words.every(word => haystack.includes(word));
  });
}

/** Look an article up by id (for deep links / tutorial anchors). */
export function getKnowledgeArticle(id: string): KnowledgeArticle | undefined {
  return KNOWLEDGE_BASE_ARTICLES.find(article => article.id === id);
}
