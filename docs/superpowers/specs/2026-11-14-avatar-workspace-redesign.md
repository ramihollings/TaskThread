# The personal Thread workspace

## Owner direction

Reimagine every reachable application screen and its layout around the owner's flowing champagne-filament avatar. A palette change is insufficient. Remove old Pal image-based identity from existing installs as well as new ones. Preserve Task Thread's purpose and existing capabilities, combining them where this improves the experience. Whisper must serve both dictation and meetings. The owner explicitly chose both meeting recording and imported audio.

This supersedes the earlier design-language restrictions against a whole-app redesign. It does not authorize deleting user data or treating a debug build as a production store release.

## Product structure

Use five persistent destinations: **Thread**, **Capture**, **Workspace**, **Library**, and **Settings**. Keep existing route names and backing stores behind the new presentation so existing deep links, onboarding finish, chats and detail actions keep working. Chat is a focused task beneath Thread; history remains accessible. Workspace explicitly exposes Patterns, Spaces, Memories, user-authored Routines and the sideload Phone Agent. Library exposes assistants and models. Connections, detailed tuning, benchmarks, Help and App Info remain reachable.

The Thread home is a personal starting place: a substantial avatar, honest local/cloud readiness, new chat and voice/meeting entry points, recent conversations and useful workspace shortcuts. Build actual new compositions for each screen: clear page headings, generous negative space, grouped task surfaces, compact contextual actions, and a consistent navigation shell. Do not put a new header above an otherwise untouched old screen.

## Identity and motion

Make the knot the unconditional assistant identity on cards and pickers, including records with old thumbnail URLs. Preserve stored images and import/export compatibility rather than deleting files. One shared hydrated avatar configuration updates every mounted consumer. Curated appearances and richer controls cover palette, filament/ribbon material, weave, density, shape/depth, glow, movement speed and movement energy. Preserve existing stored settings through normalization.

Replace per-frame regeneration of every SVG path with reference-aligned precomputed geometry and inexpensive UI-thread transforms/continuous flow. Ease state transitions and preserve motion phase. Keep high-energy geometry inside stroke-inclusive bounds. Animate the hero/active preview; static thumbnails must not start independent loops. Respect reduced motion, navigation focus and backgrounding. Performance improvements must be described as implementation evidence, not invented device FPS.

## Whisper and meetings

Retain editable dictation in the composer. Add foreground meeting recording and audio-file import, saved transcripts, transcript editing, explicit summary/action-item generation, and explicit save-to-Memory/open-in-chat actions. Recording/transcription must be cancellable, exclusive with dictation, and clear about local Whisper use. Never silently upload audio or meeting text to cloud services.

Use bounded disk-backed PCM/WAV segments rather than holding a meeting in JS memory. Stop/finalize recording when backgrounded; do not claim locked-screen/background recording. Use platform audio decoding for common imported audio formats, with real normalization to PCM WAV rather than renaming files. Enforce duration/file/backlog bounds and preserve recoverable recordings on transcription failure. Summary generation uses a selected model, bounded input and explicit cloud disclosure where applicable. Save transcripts as app-owned files plus a bounded index; audio stays in app storage. Deletion and persistence errors must be visible.

## Shared implementation contracts

`src/components/ThreadScaffold/index.ts` exports `ThreadPage` with props `{title, eyebrow?, description?, action?, children, scroll?, style?, testID?}` and `ThreadSection` with `{title?, description?, trailing?, children, style?}`. Use `scroll={false}` for list/camera surfaces that own their scrolling. This is the shared layout building block, not a replacement for feature-specific composition.

`ThreadAvatar` retains its existing public props. The avatar workstream also exports `useThreadAvatarConfig()` returning `{config, updateConfig(patch), resetConfig(), saving, error}`. All avatar preference writes must be serialized and all consumers must receive live updates. New config fields have defaults so existing call sites and persisted settings remain valid.

Capture exports `src/screens/CaptureScreen/index.ts` with `CaptureScreen`. Navigation work may register it before the feature implementation arrives. Meetings services may call a platform normalizer contract in `src/services/meetings/audioNormalizer.ts`: `normalizeAudio(inputPath, outputDirectory, operationId): Promise<{segments: string[]; durationMs: number}>` and `cancelAudioNormalization(operationId): Promise<void>`. Native implementation owns its TurboModule spec/registration and must bound work and produce real PCM16 mono 16kHz WAV segments.

## Coverage and acceptance

Cover home/navigation, chat/composer/messages/video, agent directory/editing/pickers, Patterns, model inventory/search/settings/downloads, Capture/meeting detail, Spaces, Memories, Routines/edit/record/disclosure, Phone Agent, Settings/connections, Benchmark, onboarding/tutorial, About/Help, and shared sheets/dialogs/download/voice overlays. Preserve flavor and Pro/MCP boundaries and actual controls.

Verify new interactions, audio/permission/cancellation/storage races, safe geometry and synchronized preferences with meaningful tests. Validate narrow/large-text/light/dark layouts, TypeScript, lint, locale structure, full tests, native compilation and actual APK edition/artwork checks. Device audio/motion acceptance must remain explicitly unverified until observed. Publish a distinctly versioned test build through normal GitHub release attachments after verification.
