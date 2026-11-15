# Personal Thread workspace implementation

**Goal:** Deliver the owner's complete avatar-centered redesign with reliable motion, richer personalization, Whisper dictation and usable meeting recording/import.

**Spec:** [Personal Thread workspace](../specs/2026-11-14-avatar-workspace-redesign.md).

**Architecture:** Retain React Native, Reanimated/SVG, navigation route compatibility and existing stores. Replace presentations in independently owned screen families. Add a bounded local meetings pipeline and platform audio normalizer. Keep one shared avatar preference source and animate only active hero surfaces.

## Workstreams

- [x] Foundation: shared Thread page/section composition, updated design language, coherent sheets/dialogs and chat/onboarding presentation.
- [x] Avatar: reproduce state jumps/clipping/config drift, replace expensive frame geometry, add curated appearance controls and shared persistence, update consumers' API contract.
- [x] Navigation: five destinations, personal Thread home, workspace/library hubs, complete route reachability and retained chat history actions.
- [x] Library: rebuild assistant directory and editing/pickers without legacy thumbnail precedence; rebuild model/Pattern discovery and tuning surfaces.
- [x] Workspace/settings: recompose Spaces/Memories/Routines/Phone Agent/Settings/About/Help/Benchmark and detail states.
- [x] Native audio: real Android/iOS audio normalization, segmented bounded PCM WAV output, cancellation and platform registration.
- [x] Capture: exclusive audio ownership, robust Whisper model lifecycle, disk-backed recording/import/transcription, transcript persistence/editing, model summaries/actions and explicit sharing.
- [x] Integrate: reconcile shared interfaces, remove obsolete visuals, refresh help/copy/README, inspect all screen families and flavor boundaries.
- [ ] Verify: targeted regressions, full Jest/TypeScript/lint/locale/fonts, native builds, actual bundle/native/artwork inspection and independent review.
- [ ] Deliver: commit/push reviewable source and a new uniquely labeled debug prerelease with normal release APK attachments and verified hashes.

## Constraints

- No loss of existing app features or user records; retain edition/entitlement boundaries.
- No invented transcription/background/diarization/performance claims.
- No cloud audio/text upload without the appropriate explicit user choice.
- No merge/push of the temporary build-2 publication workflow into the application branch.
- No destructive cache cleanup or replacement of the owner's production signing identity.
