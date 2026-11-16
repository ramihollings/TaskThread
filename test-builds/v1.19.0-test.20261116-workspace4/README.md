# Task Thread 1.19.0 — your local workspace

Android test build 4. Application source: [c0dbbda](https://github.com/ramihollings/TaskThread/commit/c0dbbda54424958b9e456272e010ab09483919e9).

Download the normal APK attachments from the [release page](https://github.com/ramihollings/TaskThread/releases/tag/v1.19.0-test.20261116-workspace4) while signed into GitHub. Repository APK files use Git LFS; use release attachments if your connection rejects media.githubusercontent.com.

- **Play edition:** `com.taskthread.app`, without autonomous Phone Agent.
- **Sideload edition:** `com.taskthread.app.sideload`, with Phone Agent.
- Both: Android 7+/API 24, arm64-v8a and x86_64, existing debug signing retained, version 1.19.0/code 4.

Build 4 connects projects and tasks, local PDF/TXT/DOCX sources, reviewed meeting actions, multilingual Whisper packs, short local voice conversations, project-scoped memories, reusable Skills, Space revisions and Android Share intake. The verified model catalog and Stay on this device setting support an optional-backend workspace. Existing features and the shared Thread visual design remain.

All 421 Jest suites, 5,391 tests and 310 snapshots passed without skipped tests or worker teardown warnings. TypeScript and CI lint passed with zero errors/warnings; the CI lint command excludes repository-wide Prettier formatting, and changed source files pass their formatting check.

See `SHA256SUMS.txt`, `provenance.json`, `verification.json`, `audio-verification.json`, `workspace-verification.json` and `automated-checks.json` for artifact identity, signing, native/bundle/backup gates and test evidence. The [testing guide](https://github.com/ramihollings/TaskThread/blob/main/docs/testing-handoff.md) covers device acceptance and remaining release prerequisites.

These are debug test builds, not Google Play submission artifacts. Device visuals, audio/codecs, performance, iOS and 16 KB runtime execution remain unverified. Preserve existing app data and signing compatibility when upgrading.
