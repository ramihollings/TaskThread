# Local Workspace Premium Implementation Plan

> **For agentic workers:** execute independent owned workstreams in parallel, with root integrating shared interfaces and an independent final review.

**Goal:** Deliver the approved on-device roadmap as additive working features: current model discovery, enforceable content-local mode, document knowledge, projects/tasks, meeting review/speech packs, relevant memory, reusable skills and artifact history.

**Architecture:** Preserve React Native, current stores/routes/edition gates and local inference. New personal records use bounded atomic app-private files with stable IDs; documents carry page/chunk provenance. Integrate context at the existing serialized chat preparation boundary. Remote computer hosting, sync, embeddings and OCR remain optional later extensions identified in the approved review.

**Tech Stack:** React Native 0.82.1, TypeScript/MobX, RNFS, SQLite existing chat/memory, llama.rn, whisper.rn, Android/iOS native document extraction as needed.

**Spec:** ../specs/2026-11-16-local-workspace-premium.md (approved by owner: “Good plan. Make it happen”).

## Global constraints

- Preserve all existing functionality, records, provider settings, Pro and edition gates. No automatic paid services or hosting.
- Warm native/dependency caches stay in /workspace/TaskThread; work on a feature branch, not main. No cleaning/reinstalling dependencies without need.
- Existing authorization covers source/APK publishing and later main integration after verification. Root owns all commits and publication.
- Product states reflect actual operations. No invented citations, model compatibility, speaker identities, background execution or device FPS.
- User content never leaves the device in content-local mode; explicit download/catalog operations remain possible and clearly separate.
- New persistent writes serialize, use temp/atomic publication, surface errors, and preserve previous saved state on failure.
- No downloading or executing instruction-pack scripts. Imported skills are bounded user-reviewed instructions only.

## Review focus

- Corrupt/untrusted file paths, archives, PDFs, catalogs and oversized inputs must fail safely without data loss.
- Cancellation, navigation, process interruption and partial writes must retain recoverable user work and release only owned resources.
- Context from documents/memories is quoted data, source-scoped and budgeted; chat preparation cannot cross session/project boundaries.
- Enabling local-only mode while work is running must prevent subsequent outgoing content; every model/tool/native browser/upload entry point must honor policy.
- New layouts must retain controls at narrow width/large text and preserve upgrade compatibility with existing records.

### Task 1: Model catalog and device-fit experience
Owner: catalog agent. Files: services/deviceRules/**, bundledDeviceRules/**, onboarding model choices, HF/Models recommendation presentation, catalog workflow/scripts.
- [ ] Reproduce failed feeds, candidate RAM filtering and split onboarding selection with focused regressions.
- [ ] Build owned versioned metadata with cached last-good fallback, freshness/status/manual refresh/version/runtime validation and pinned expected file identities; define publishing workflow that proposes/reviews metadata rather than blindly promoting models.
- [ ] Unify onboarding/library recommendations, add task/language/fit information and expose existing device benchmarks as guided fitting without claiming measured results where absent.
- [ ] Verify metadata/compatibility/download failures, existing device rules/onboarding/ModelStore tests; publish owned feed through authorized GitHub path during root delivery.

### Task 2: Content-local policy and offline readiness
Owner: privacy agent. Files: new services/privacy/contentPolicy.ts, store/PrivacyStore.ts, components/OfflineReadiness/**; network model/tool/browser/audio call sites (coordinate shared files).
Produces: privacyStore.localOnly:boolean; privacyStore.load():Promise<void>; privacyStore.setLocalOnly(value:boolean):Promise<void>; assertContentNetworkAllowed(operation:string):void (synchronous fail-closed before hydration), isContentNetworkAllowed():boolean.
- [ ] Test hydration/default persistence, enabling during in-flight prep, provider/tool/audio refusal before content transport.
- [ ] Enforce at actual transport/execution boundaries for cloud completions, cloud speech, network tools/browser/MCP/Composio; do not break explicit model/voice/catalog downloads or provider-independent local inference.
- [ ] Build OfflineReadinessPanel for Settings with visible hydration/error/download states. Root inserts panel and chat pre-routing logic.
- [ ] Verify realistic bypass paths and retain all online features when mode off.

### Task 3: Document library and source-grounded context
Owner: documents agent. Files: services/documents/**, store/DocumentStore.ts, screens/DocumentsScreen/**, native PDF module/spec/registration and required build dependencies.
Produces: documentStore.load/importDocument/remove/search; getContext(query,{documentIds?:string[],maxChars?:number,limit?:number}):Promise<{text:string,sources:DocumentSource[]}>; sources contain documentId,title,page,chunkId,text. DocumentsScreen route accepts optional documentId/page for source navigation. Root wires routes/chat.
- [ ] Test bounded extraction, PDF pages, DOCX/TXT, safe paths, atomic indexing, deletion, source metadata/relevance and insufficient evidence.
- [ ] Implement real on-device PDF text extraction, incremental chunking and local full-text ranked retrieval; indexed assets persist app-privately; text-only scans produce honest OCR-needed state.
- [ ] Build import/search/detail/source reader UI with open-in-chat context selection and optional project link via workspaceStore API.
- [ ] Verify native Android compilation/JS tests; iOS source implementation remains subject to macOS/device validation.

### Task 4: Projects, linked resources, native tasks and activity
Owner: projects agent. Files: services/workspace/** except openWorkspaceChat.ts/root integration, store/WorkspaceStore.ts, screens/ProjectsScreen/**, components/ProjectPicker/**.
Produces singleton workspaceStore with load(), projects, tasks, activeProjectId, setActiveProject(id|null), createProject({name,description?}), linkResource(projectId,{kind,id,title}), projectForResource(kind,id), getProjectResources(projectId), addTask({title,projectId?,source?:{kind,id,title},dueAt?}), updateTask(id,patch), removeTask(id). ResourceKind='chat'|'document'|'meeting'|'memory'|'space'. Methods mutating records return promises; derive membership without deleting source content. Root chat scopes by linked project then activeProjectId for fresh chat.
- [ ] Test atomic CRUD, membership/source preservation, duplicate handoff prevention, corrupt storage, delete only project linkage, process reload and mutation races.
- [ ] Build project/task UI with sources/status/due dates/filter and local reminders using a verified native mechanism if available; no fake scheduled status.
- [ ] Add clear activity/next-actions view within projects and a reusable project picker; retain existing Spaces semantics.
- [ ] Verify storage and screen workflows; publish exact signatures early to other owners.

### Task 5: Meeting review, action handoff and local speech packs
Owner: meeting/voice agent. Files: services/stt/**, store/STTStore.ts, services/meetings/**, store/MeetingStore.ts, screens/CaptureScreen/**, new VoiceConversationScreen/**.
Consumes workspaceStore.addTask/linkResource; contentPolicy for optional cloud speech. Coordinates native audio module if needed; documents owner owns MainApplication/PBX registration but not audio implementation.
- [ ] Test speech pack selection/download integrity, segment times across three-minute chunks, cancellation and microphone ownership.
- [ ] Persist timestamped transcript segments, bookmarks and actual playback/seek; preserve existing text/recording files and support export.
- [ ] Add reviewable task creation from meeting actions with explicit title/due/project confirmation and retained source links; no invented speakers/owners/dates.
- [ ] Add verified fast/accurate/multilingual Whisper pack choices with default compatibility, and a bounded local conversational voice flow (record/transcribe/review/reply/speak/interrupt) using existing exclusive resources.
- [ ] Verify dictation/Capture regressions, source identity, local-only gates and interrupted downloads.

### Task 6: Personal skills and artifact revisions
Owner: skills/artifacts agent. Files: services/skills/**, store/SkillStore.ts, screens/SkillsScreen/**; Spaces store/services/UI history and export (coordinate root route only).
Produces skillStore.load(), skills, resolveInvocation(text):{text:string,skillId?:string,prompt?:string}; explicit slash invocation only. Root integrates prompt into chat preparation. Preserve existing Patterns and tools/entitlements.
- [ ] Test bounded SKILL.md parsing, malformed metadata, duplicate/import edits, no script execution, persistent CRUD and invocation without tool escalation.
- [ ] Build create/edit/import/export/preview user skills UI and discoverable slash-command affordance through root ChatInput integration.
- [ ] Add stable artifact revision history/restore/export to existing Spaces; version only meaningful data changes with bounded retention and error-safe saves.
- [ ] Verify skills and existing Spaces tests plus revision restoration and malicious HTML handling.

### Task 7: Root integration, relevant memory and delivery
Owner: root. Files: navigation/App.tsx, shared chat hook/composer context, MemoryStore/retrieval UI, documentation/release files.
- [ ] Build query-relevant bounded memory retrieval with source IDs and visible used-context inspector, preserving pinning/cloud opt-ins; add source scope via project resource links.
- [ ] Integrate project/document/skill context into pinned chat preparation, quote external context, persist source metadata and open exact source from a Context sheet. Explicit cloud disclosure for chosen project/document context when remote.
- [ ] Add Workspace/Library routes, project entry points, offline panel, skill invocation affordance and shared avatar activity integration.
- [ ] Add Android share intake if feasible within current native imports, with explicit review/import routing, no auto-upload/send. If platform dependency needs a separate implementation, record accurate limitation rather than claiming support.
- [ ] Run full Jest, tsc, CI lint, locales/fonts, native builds and independent review. Fix actual failures; inspect artifacts, commit/push, publish normal release APK attachments, verify downloads, then integrate source into main.

## Execution ledger

Ruling: use a new feature branch in the existing warm cloud checkout. Creating a second native build tree would lose validated caches and consume disk; main remains untouched until review.
Ruling: full-text retrieval precedes optional embeddings/OCR, consistent with the approved staged recommendation. Remote companion/sync infrastructure remains a later optional project.
