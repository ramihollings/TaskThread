/**
 * Knowledge base content — Help & knowledge base screen.
 *
 * All help strings live here, in one module, NOT in src/locales/
 * (the rename worker owns the locale files). English only for now;
 * the module is the single source the screen renders and searches.
 *
 * Every fact below is grounded in the code at HEAD e019c87:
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
 *   BrowserEngines.ts, SpacesEngine.ts); 7-day free trial
 *   (src/services/billing/products.ts: PRO_TRIAL_DESCRIPTION).
 * - Startup diagnostic: src/services/startupDiagnostic.ts — shown on
 *   the loading screen and in Settings → About (AboutScreen.tsx).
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
    id: 'getting-started',
    category: 'Start here',
    title: 'Getting started with Task Thread',
    body: [
      'Task Thread is a pocket AI that turns words into finished work. You type a message, and the app answers it — most of the time right on your phone, without sending anything anywhere.',
      'To start, pick a Thread (or choose No Thread) and type your first message in the chat box. That is the whole setup. If the app asks you to download a model first, pick the recommended one — it is the balance of speed and quality for your phone — and wait for the download to finish.',
      'A Thread is a personality with a job: Pip for everyday questions, Codie for code, Mentor for learning, Echo for roleplay, and Muse for writing. Each chat remembers its own Thread, so you can have a coding chat with Codie and a writing chat with Muse at the same time.',
      'You can also ask Task Thread to do things, not just answer questions: run one of the 100 Patterns (ready-made prompts for common jobs), record a Routine that repeats taps for you, or describe a tracker and get a pinned Space. Those are covered in their own articles below.',
    ].join('\n\n'),
  },
  {
    id: 'threads',
    category: 'Threads',
    title: 'Threads: Pip, Codie, Mentor, Echo, and Muse',
    body: [
      'A Thread is the personality answering in a chat. The five built-in Threads are:',
      'Pip — everyday. A friendly general-purpose Thread that runs entirely on your phone. Use it for questions, planning, and anything that does not fit the others.\nCodie — coding. A pocket pair-programmer who writes, debugs, and explains code with you. It answers with code first, then a short explanation.\nMentor — learning. A patient tutor who breaks big ideas into small, clear steps, one idea at a time, and checks your understanding with a question.\nEcho — roleplay. A roleplay companion who stays in character and brings every scene to life.\nMuse — writing. A creative writing partner for drafting, polishing, and finding the right words.',
      'No Thread means the chat has no personality attached — just the model, answering plainly. Pick it from the same place you pick a Thread: tap the Thread name in the chat header and choose "No Thread".',
      'Switching is per chat, not global. Tap the Thread name in the chat header to change the Thread for that chat only; your other chats keep theirs. The Thread you pick also decides which model the chat starts with, but you can change the model separately from the same menu.',
      'You can make your own Threads too. On the Threads screen, tap the + button to create one with your own name, description, and instructions. Custom Threads work the same way as the built-in five.',
    ].join('\n\n'),
  },
  {
    id: 'models',
    category: 'Models',
    title: 'Models: on-device, cloud, and Auto mode',
    body: [
      'Task Thread can answer in two places. On-device means a small model (usually 1–4 billion parameters) downloaded to your phone answers without the internet. Cloud means a bigger model from a provider you connect answers over the internet.',
      'Auto mode is the default. For each message, the app decides: light messages stay on-device, and harder ones go to the cloud. If no cloud provider is connected, everything stays on-device — the app never fails silently, it just answers locally.',
      'You can also pick a model yourself. Turn Auto off in the chat header menu and choose a model directly. The Models screen is where you download, remove, and manage on-device models.',
      'Cloud models need a provider key (BYOK — bring your own key). In Settings, under Connected accounts, add a key for OpenAI, Anthropic, xAI, Google Gemini, OpenRouter, or a custom server. Your key stays on your device; it is only sent to that provider when you ask it something. Sign-in with ChatGPT and Grok plan sign-in are not available yet — an API key is the way to use those providers today.',
      'After each reply, a small line under the answer tells you where it came from. "Answered on-device" means the phone answered it. "Answered by cloud" means a cloud model answered it, and it names the provider and model. "No cloud connected — answered on-device" means the message wanted the cloud, but no provider is connected, so the phone answered it instead.',
    ].join('\n\n'),
  },
  {
    id: 'privacy',
    category: 'Privacy',
    title: 'Privacy: what stays on your phone',
    body: [
      'Task Thread is local-first. Your chats, your Threads, and your memories live on your device. On-device answers never leave the phone at all.',
      'Something leaves the device only when you ask for it. A cloud reply sends that message to the provider you connected (for example OpenAI or Anthropic). A web search sends your query to your chosen search provider. Everything else stays put.',
      'Composio connects your other apps — Calendar, GitHub, Slack, Notion, and more — so the app can act in them for you. Here is how your data flows: you paste your own Composio API key in Settings, and the app sends it only to Composio itself, as a header on requests to Composio\u2019s servers, where Composio runs the tool against the app you connected. There is no Task Thread server in the middle, and the app stores nothing about those tool calls on any server. Remove the key in Settings and the connection is gone.',
      'MCP connects the app to MCP servers — tools hosted elsewhere that the app can call, such as GitHub, Notion, or Cloudflare. Here is how your data flows: when a reply needs an MCP tool, the app sends that tool call straight from your phone to the MCP server over an encrypted (HTTPS) connection. No Task Thread server sees it. Only servers you add yourself are ever contacted, and only over HTTPS — plain HTTP servers are not allowed.',
      'Memory is on-device by default. The app quietly turns recent chats into durable notes (consolidation), and that runs on your phone unless you turn on cloud consolidation in Settings — an opt-in you have to switch on yourself. Turning memory off stops new notes from being made; notes already saved stay until you delete them from the Memories screen.',
    ].join('\n\n'),
  },
  {
    id: 'pro',
    category: 'Pro',
    title: 'Pro: what is free and what is Pro',
    body: [
      'The free version includes chatting with Threads, on-device models, cloud models through your own provider keys, memory, and 15 of the 100 Patterns.',
      'Task Thread Pro unlocks the rest: all 100 Patterns, Routines, browser tools, and Spaces. Pro is a subscription — monthly or yearly — and the price shown in the app is the price that applies (see pricing in the app). New subscriptions start with a 7-day free trial, and you can cancel anytime in Google Play.',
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
      'App will not start or crashes: First, try closing the app fully and opening it again. If it crashes during startup, the loading screen shows a line like "Last launch reached: chat-mounted" — that is the startup diagnostic, and it tells you (and anyone helping you) how far the app got before it stopped. The same information is in Settings → About, which shows both this launch and the previous launch. If you report a crash, send those two lines plus your app version from the About screen — that is what turns a crash into something fixable.',
      'Memory is not working: Check Settings → Memory. Memory consolidation needs to be on for the app to turn chats into durable notes. If it is on and nothing is being remembered, check the Memories screen to see what was saved, and make sure you are not expecting cloud consolidation — that is a separate switch, off by default, and it only helps if a cloud provider is connected.',
      'Model download is stuck: Downloads need Wi-Fi (or mobile data you allow) and free storage — models are roughly 1–3 GB each. Open the Models screen to see the download\u2019s progress; you can stop it there and start it again. If a download keeps failing, check you have enough free space, then try again on a stable connection. The download banner at the top of the screen takes you straight to the Models screen.',
      'Cloud replies are failing: If replies say "No cloud connected", no provider is connected — add a key in Settings under Connected accounts. If a provider is connected but replies fail, open Settings and check the key is still valid (providers reject expired or revoked keys), and check your internet connection. The error message shown with the failed reply is the provider\u2019s own message — it usually says what is wrong. While the cloud is unavailable, the app keeps answering on-device, so you are never left without replies.',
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
