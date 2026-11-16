# Task Thread: premium on-device review and Rakazo comparison

Reviewed 2026-11-16. Task Thread source: `80e2a8d3711075b364c217ffe2659e73fc655a1f` (1.18.0). Rakazo source: `572755b4179c88f0303a3026023331b1c3ed5f87`. This is a source/documentation review with live model-feed checks, not a new device performance test. No application source, dependencies, APKs or deployments were changed. Recommendations preserve existing capabilities and data.

## Recommendation

Build a private personal workspace that is useful after downloads even without an account: trustworthy model selection, a document library with cited answers, and projects connecting conversations, recordings, memories and tasks. These additions make existing capabilities easier to use together. Keep cloud integrations available as optional choices. Evaluate a remote Rakazo companion only after these local workflows are dependable.

Task Thread already has local GGUF inference, model discovery/import, memory, Patterns, generated Spaces, a bounded JavaScript sandbox, browser tools, MCP/Composio, local Whisper meeting capture, neural speech, camera analysis, Android Routines, a sideload Phone Agent and the personal avatar. Adding those names to a roadmap would misrepresent existing work. The opportunity is better completeness, continuity and trustworthy results.

## What Rakazo contributes

Rakazo is a self-hosted agent workspace. Its mobile app signs into a hosted or custom server; its model and computer services run through that server. Running Rakazo locally usually means a desktop/server with Docker and a database, rather than executing the entire stack inside a phone. Its source has an API, worker, PostgreSQL/Prisma storage and sandbox adapters.

| Rakazo capability | Task Thread equivalent today | Useful additive adaptation |
| --- | --- | --- |
| Skills library and instruction-only SKILL.md imports | Bundled Patterns and assistant instructions | User-created reusable skills; save a successful workflow; slash commands; preview/version imported instructions. Preserve Patterns as easy starting points. |
| Ticket board and open work | Generated board Spaces, plain-text meeting actions | Durable native tasks with status, due dates, source links and project membership. Rakazo's ticket board is documented as a Labs feature; treat it as reference, not proven production acceptance. |
| Scoped memory with revisions | Editable, pinned local memories and consolidation | Project/assistant scopes, source provenance, relevant retrieval, memory history and undo. |
| Pages edited in place, versioned and optionally shared | Generated HTML and pinned Spaces | Stable document identity, revision history, revision comparison, export, and follow-up edits to the same artifact. Local export requires no server; public share links need hosting. |
| Model roles and ordered fallbacks | Local/cloud Auto routing and per-assistant model choices | User-selected local quick/writing/vision roles and compatible local fallback order, with explicit cloud permission. |
| Mobile share intake and task notifications | Attachments/pickers and app deep links | Android Share to Thread for text/files/photos/audio; local reminders; activity cards showing actual work and retained results. |
| Remote computers, terminals, scheduled agents, group delegation | Bounded local sandbox, tools, Routines and sideload Phone Agent | Optional authenticated companion on a user-owned computer or managed server. This is a separate execution product. |

Specific reuse candidates are Rakazo's `packages/core/src/agent-skill.ts` parser/format, model role/fallback contracts, memory revision/scoping contracts, page version concepts, share intake patterns and durable run lifecycle ideas. Inspect dependencies and adapt small pieces. Its `packages/memory` implementation directly uses Prisma/database services; it is not a drop-in on-device memory engine. The inspected built-in Markdown memory search uses substring matching, not an on-device semantic index.

Rakazo uses Apache-2.0 and includes a NOTICE with upstream attributions. Commercial adaptation is possible subject to its license and any copied third-party notices; modified copies need appropriate attribution/change notices. Reusing its entire Expo mobile dependency stack would introduce a substantial migration from Task Thread's current React Native setup. Selective adaptation is the recommended approach.

## Concrete findings in Task Thread

### 1. Model recommendations already update online, but the configured feeds are broken

Both configured URLs returned HTTP 404 during this review:

- https://cdn.jsdelivr.net/gh/a-ghorbani/botmind-device-rules@main/rules.android.json
- https://cdn.jsdelivr.net/gh/a-ghorbani/botmind-device-rules@main/rules.ios.json

The app falls back to bundled recommendations. This is a freshness failure, not evidence that existing downloaded models fail. The Android bundled rules are version `2026-06-16.1`, containing 17 unique primary GGUF entries; the iOS rules are `2026-06-11.1`, containing 16. Catalog declarations alone do not establish hardware testing.

Evidence: `src/services/deviceRules/rulesUrls.ts:3`, `rules.ts:17`, `src/store/ModelStore.ts:953`, `:1003`, `:1028`. Onboarding has separate hardcoded topic lists and Balanced preselection in `src/store/onboarding/onboardingPals.ts`, rather than using one shared recommendation source.

The app already offers broad Hugging Face GGUF search/import, model fit estimates, context tuning, vision projector associations, speculative draft support and local benchmarks. Candidate `min_ram_gb` is parsed but not used by the recommendation resolver; memory checks occur elsewhere. Current catalog URLs resolve mutable `main` revisions, and computing a local hash later is not equivalent to checking an expected publisher digest.

### 2. Document knowledge is shallow

`src/services/documentIngestion.ts:4` explicitly supports TXT/DOCX only, without chunking or retrieval; line 27 caps text injected into Patterns at 12,000 characters. PDFs receive a coming-soon error. A large document cannot become reliably searchable simply by raising this limit.

Add a local document collection with native PDF text extraction, chunk/page metadata, full-text retrieval, source links and explicit insufficient-evidence answers. Add OCR for scanned pages and compact embeddings after the basic pipeline works. Index incrementally, support cancellation/deletion/reindexing, and measure storage/memory on devices. Grounded retrieval should include meeting transcripts as another source type.

### 3. Workspace needs durable relationships

`src/screens/WorkspaceHome/WorkspaceHomeScreen.tsx:17` connects separate feature areas. Spaces hold generated tracker/planner/board views with bounded title/detail/status rows (`src/services/spaces/types.ts:19`, `:72`), rather than native project/task relationships.

Add projects linking chats, documents, captures, scoped memories, tasks and artifacts by stable IDs. Keep existing Spaces and let them display project/task records. A meeting action can retain its source transcript segment rather than becoming a disconnected copied note. Local reminders, completion and exports do not require accounts.

### 4. Meeting capture needs a richer review layer

Capture already records/imports audio, saves edited text, summarizes and explicitly copies text to Memory/chat. `src/services/stt/whisperEngine.ts:423` reduces file transcription to flat text; `src/store/MeetingStore.ts:634` joins those strings. Summary/actions are Markdown (`src/services/meetings/summary.ts:104`), not native tasks.

Retain timestamp segments, add audio playback and tap-to-seek, bookmarks, transcript corrections and export. Extract structured proposed actions with source references, then let the user review titles, owners and dates before saving tasks. Missing owners/dates should remain unspecified. Speaker identification is a separate model/capability and should not be inferred from timestamps.

### 5. Memory should be relevant and inspectable

`src/services/memory/memoryIndex.ts:4` selects pinned then recent items within 200 lines/25KB. Add query- and project-relevant retrieval, source attribution, exclusions, correction and undo. Show which memories contributed to an answer. Retain existing editable memories, pins and default-off cloud-memory permissions. Start with local full-text retrieval; embeddings need a tested model/runtime and storage budget.

### 6. Local inference is not an app-wide offline guarantee

Auto can select a configured cloud answer model (`src/services/router/resolveRoute.ts:33`); its classifier itself is deterministic/local. Network tools such as search, browser, MCP and Composio are independent of the selected local LLM.

Add an enforceable Stay on this device mode across model routing and outgoing content/tool paths, plus an offline-readiness page showing downloaded language/model/voice packs and network-only actions. Explicit model/catalog downloads are separate from uploading personal content. Do not equate normal OS app sandboxing with an encrypted private vault; encrypted portable backup and recovery would be separate additions.

### 7. Voice capability is substantial but not a complete local conversation experience

Whisper is pinned to English `tiny.en` (`src/services/stt/constants.ts:15`, `:42`) and uses record-then-transcribe; local neural/streaming TTS already exists. Add downloaded Fast/Accurate/Multilingual speech packs with verified compatibility, voice activity detection, stop/interruption and measured turn latency. Keep microphone/LLM/TTS ownership coordinated. Larger speech models compete with the LLM for RAM and thermal budget. Background/locked-screen recording requires additional native lifecycle work and platform-specific acceptance.

## A wider, trustworthy model library

1. Own a versioned catalog on a static HTTPS host or GitHub Releases. An always-on app backend is unnecessary. Ship a bundled floor and cache the last known good catalog.
2. Publish purpose/language/device-class metadata, model license, quantization, exact file/revision, expected digest/size, runtime minimum, vision projector requirements and last-reviewed date. Label verified device evidence separately from estimated compatibility.
3. Use one catalog for onboarding, Library and recommendations. Separate Recommended/Tested choices from broad Explore discovery.
4. Add a scheduled CI job to check availability, changed files, licenses and metadata. Publish reviewed entries; do not auto-promote trending models as compatible. Hardware smoke tests are separate from metadata checks.
5. Add schema validation, authenticity checks, version ordering, TTL/ETag, manual refresh/status, rollback and offline fallback. Never replace downloaded multi-gigabyte weights silently; show available updates and let users retain or remove old copies.
6. Turn existing fit estimates and benchmarks into Find my best model: short opt-in checks for loading, first response and sustained generation, with task-specific quality samples. Add battery/thermal-aware modes after measurements. Keep expert controls available.
7. Distinguish catalog updates from runtime support. A new metadata entry does not add a missing model architecture, tokenizer, quantization or native accelerator to the pinned llama.rn runtime. Those changes require implementation, testing and a new APK.

Useful model-size categories to evaluate are lightweight roughly 1–3B, balanced roughly 3–4B and optional larger 7–8B models on suitable phones. These are evaluation bands, not RAM-fit guarantees. Context/KV cache, vision/speech assets, quantization and OS headroom matter. Existing catalog families already include Gemma, Qwen, LFM, SmolLM, Phi and Ministral variants; prioritize quality, languages and device evidence over raw counts. Generic NPU acceleration is not available just because a phone advertises an NPU.

## What needs a backend?

| Capability | Phone-only possible? | Remote requirement |
| --- | --- | --- |
| Local chat, supported vision, Whisper, TTS | Yes, after compatible assets are downloaded | Downloads/updates require internet; device limits apply |
| Projects, tasks, scoped memory, document search/citations | Yes, with the additions above | None for personal local use |
| Skills, sequential local workflows, artifact editing/export | Yes, bounded to available tools/models | Online tools require their services |
| Model catalog updates | Computation stays local | Static metadata hosting; no persistent app service |
| Local reminders and resume-on-open work | Yes, with OS scheduling limits | None; heavy always-on inference is not guaranteed |
| Cross-device sync, shared projects, public links | Not fully phone-only | Managed or self-hosted service |
| Dependable jobs while phone is off, webhooks, remote Python/bash/browser computers | No | Always-available host, which may be the user's computer |
| Subscription validation/report intake | Backend recommended for the product | Small service; separate from local AI features |

Firebase could later supply account, sync, notification and diagnostic services. It is not required for the proposed first local upgrades, and it does not by itself replace Rakazo's persistent computer containers/worker execution. Direct public web/API calls need internet but not necessarily a Task Thread-owned backend.

## Recommended delivery order

**Foundation:** repair and own model updates; unify onboarding recommendations; make offline readiness and local-only behavior explicit; guided local model fitting. Mostly builds on existing mechanisms.

**First premium feature package:** document library with PDF/citations, native projects/tasks, project-scoped memory and meeting-to-task handoff. This is the highest-value connected local workflow and substantial feature work, not a cosmetic patch.

**Second package:** timestamped audio review, speech/language packs, complete voice turn-taking, user-created skills, artifact revisions/export and Android share intake. Use the avatar as a doorway to real activity, selected project and listening/working/waiting states, with actions/status grounded in actual stores.

**Optional connected package:** encrypted sync and a user-owned/hosted companion for remote computer jobs. Keep local personal use useful without mandatory accounts. Group agents should begin as bounded sequential roles sharing one resident model on phones; parallel large models increase memory and heat and do not guarantee better answers.

Premium acceptance should include real-device offline start-to-finish flows, warm/cold response latency, cancellation, large-text accessibility, document citation correctness, restore after interruption, storage-pressure behavior and long-session thermal/battery testing. Current automated verification and source reviews cannot supply those measurements.

## Source references

- [Task Thread reviewed revision](https://github.com/ramihollings/TaskThread/tree/80e2a8d3711075b364c217ffe2659e73fc655a1f)
- [Rakazo reviewed revision and README](https://github.com/elie222/rakazo/tree/572755b4179c88f0303a3026023331b1c3ed5f87)
- [Rakazo mobile architecture/behavior](https://github.com/elie222/rakazo/blob/572755b4179c88f0303a3026023331b1c3ed5f87/docs/mobile-app.md)
- [Rakazo skills](https://github.com/elie222/rakazo/blob/572755b4179c88f0303a3026023331b1c3ed5f87/docs/skills.md)
- [Rakazo memory](https://github.com/elie222/rakazo/blob/572755b4179c88f0303a3026023331b1c3ed5f87/docs/memory.md)
- [Rakazo pages](https://github.com/elie222/rakazo/blob/572755b4179c88f0303a3026023331b1c3ed5f87/docs/pages.md)
- [Rakazo run execution](https://github.com/elie222/rakazo/blob/572755b4179c88f0303a3026023331b1c3ed5f87/docs/run-execution.md)
- [Rakazo license](https://github.com/elie222/rakazo/blob/572755b4179c88f0303a3026023331b1c3ed5f87/LICENSE) and [NOTICE](https://github.com/elie222/rakazo/blob/572755b4179c88f0303a3026023331b1c3ed5f87/NOTICE)
