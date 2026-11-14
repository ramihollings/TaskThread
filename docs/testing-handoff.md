# Task Thread testing handoff

This change preserves the full app and the separate Google Play / sideload editions. You will perform the hands-on testing after implementation. Automated results and remaining build prerequisites are recorded below so source changes are not mistaken for a verified store release.

## What changed

- Shared light/dark tokens now carry the Thread palette across navigation, screens and controls: obsidian/charcoal, champagne, alabaster and warm neutral light surfaces. Composer, menus, sheets and response panels use the same hierarchy. Semantic error/success colors remain distinct.
- Android legacy/round/adaptive/themed icons, the Play icon and shared in-app logo use the filament knot. The masters are reference-derived artwork under `assets/brand/`, packaged by `node scripts/generate-thread-icons.js` with ImageMagick. They are not claimed as the original uploaded files. Native iOS icons are outside this Google Play phase.
- Avatar animation uses UI-thread timing and stops for backgrounding, reduced motion and explicit pause. Fibers scale with artwork size; customization scrolls, preserves settings/reset, and exposes labeled sliders and 48dp actions. No device frame-rate measurement is claimed.
- Ordinary cloud chat uses saved memories only with a separate default-off permission, including Auto routing. Cloud consolidation keeps its separate permission. Cloud voice requires a per-recording provider/server choice; a failed local download cannot silently authorize upload.
- Reports cannot show sent without an accepted HTTPS receipt. No receiver is configured yet; an unavailable/error state retains the form. Support contact is `editor@mr.technology`. Privacy/terms buttons explain that the public pages are unpublished.
- Billing distinguishes lookup failures from confirmed ownership changes, excludes pending purchases, retries acknowledgements, reconciles completed purchases arriving during a refresh, displays actual offer/trial periods and opens Play subscription management.
- Download tokens are Keystore-encrypted before persistence, legacy plaintext requires reauthorization, private diagnostic logging is removed, and download databases/sidecars are excluded from backup. Retry observation follows the new work UUID rather than the old failed attempt.
- Releases require build-only signing inputs and an explicit version code. Variant flags are tied to the concrete bundle task and cached-task conflicts are rejected. Prod/sideload Java codegen is isolated without deleting shared generated sources. The manual release workflow produces a prod AAB/APK and sideload APK, checks artifacts, and does not publish them automatically.

## Automated evidence

The final integrated run passed **358 Jest suites, 4,988 tests and 310 snapshots**, with two tests skipped. TypeScript and CI ESLint passed (lint warnings remain); locale JSON and font checks passed. The test runner retains a worker-teardown warning. A video-screen test timed out while CPU-heavy bundle/bytecode builds ran concurrently; the isolated rerun and the final full run without that load passed. The separate artifact verifier's 13 tests and native harness also passed.

Actual production and sideload release-mode JavaScript bundles were built, compiled by Hermes, decoded and checked: all four edition-isolation gates passed. This caught and fixed a real prod dependency on the sideload-only OSS sign-in module. Terser's identifier-renaming step was profiled as the release-build bottleneck; Metro now skips that pass while retaining compression/dead-code elimination, with larger intermediate JavaScript as the tradeoff. These are actual bundle/bytecode checks, not a signed APK/AAB or device validation.

Native Gradle configuration (`help --offline`) succeeded. Direct release-input validation rejected missing explicit release inputs as intended. The standalone JVM cipher/attempt-tracker harness and actual migration-SQL/backup-rule checks passed; these are not Android Keystore/LiveData/WorkManager device tests. An offline Gradle regression reproduced and then verified the combined-flavor codegen fix and cached conflicting-flag rejection.

The existing native payload checker remains required. The new release checker inspects manifest/version/package/debug/signing identity, compiled JS/Hermes and DEX flavor boundaries, Android-loaded ELF alignment, and APK native ZIP offsets. DSP firmware is checked separately by the existing payload checker rather than subjected to Android-loader alignment. AAB verification generates inspection APKs with a disposable local inspection key; it does not replace or choose the publisher's upload key. Its binary fixtures and subprocess tests are not certification of actual signed release files.

## Build and launch prerequisites

1. Apply the pending environment network permission for `repo.reactnative.dev`; its React Native/Hermes artifact downloads still return proxy HTTP 403. No TLS or checksum verification was bypassed.
2. Supply the existing upload keystore path, alias, passwords, expected certificate SHA-256, and next Play version code through secure release settings. Never put signing passwords into app `.env` or chat. Use the same signing identity required for upgrades; do not generate a replacement blindly.
3. Follow `docs/android-release-validation.md` to prepare the pinned bundletool digest and run the manual workflow. A real prod AAB/APK and sideload APK must pass both verifiers before being called release-ready. Debug/E2E variants remain development paths and are not store submissions.
4. Before store submission, confirm the published legal URLs and configure a real report receiver using `docs/legal/reporting-receiver.md`. A working mailbox is not a report API. The policy HTML at `docs/legal/privacy-policy.html` is a draft for your future mr.technology page, not an already published policy.
5. Before store submission and purchase testing, configure the existing products/offers/test accounts in Play Console and validate current policy declarations and account-specific testing requirements. No Play upload, rollout or website publication has been performed.

## Your hands-on checklist

Record device model, Android version, edition/package, version code and install/upgrade path for each pass. Test a current device and, where supported, an older/lower-memory device. Keep production and sideload results separate.

- [ ] First install, existing-data upgrade and relaunch: no unexpected loss of conversations, memories, settings, credentials or avatar choices.
- [ ] Launcher normal/round/themed masks: knot legible and uncropped. Check the Play icon and all in-app logos for old artwork.
- [ ] Onboarding, chat/composer, model search/download/settings, personas, memories, Spaces, Routines, connections, Settings/About, paywalls, reports, menus and dialogs: consistent light and dark styling; readable empty/loading/error states.
- [ ] Small screen, large system text, TalkBack and RTL: labels and actions accessible, sheet controls scroll, keyboard does not hide required actions.
- [ ] Avatar: every pattern, dimension, density extreme and geometry; idle/listening/thinking/speaking; live preview, save/reset/relaunch; background/resume and reduced motion. Check responsiveness during inference and speech, without assuming 60 fps.
- [ ] Local model download and offline chat; interrupted/public/authenticated downloads; pause/resume/retry/cancel and process restart. Inspect Logcat for secret leakage. Exercise legacy-token reauthorization and invalidated keys with a disposable test account.
- [ ] Local versus cloud versus Auto: verify routing indicator. With cloud-chat memory off, saved notes are not included; enabling it permits context. Consolidation remains separately controlled. Delete memories separately from source chats.
- [ ] Voice: microphone denied/blocked, local model missing/download failure, cancel, local choice and explicit cloud choice. Confirm no cloud recording/upload occurs on refusal and the chosen provider stays the one shown for that recording.
- [ ] Images/documents, search, browser, MCP and Composio: existing functionality and consent choices; connect/disconnect/remove; remote results and errors shown truthfully.
- [ ] Play edition: deterministic Routines still work after disclosure/system consent; autonomous Phone Agent and loopback sign-in are absent. Sideload: phone agent/loopback available and MCP unlock retained.
- [ ] With license testers: paid-only offer and eligible trial, pending/complete/cancel, restore/reinstall, unavailable network, completed checkout during refresh, acknowledgement retry and subscription-management link. Do not use real charges merely for testing.
- [ ] Reports: unconfigured, offline, rejected, timeout and real acknowledged delivery. Verify optional model/device/context choices and no automatic transcript attachment. Confirm receipt in the actual approved receiver.
- [ ] Privacy policy/contact and final terms pages: public HTTPS, correct publisher/content, mobile-readable and reachable from the signed release and Play listing.
- [ ] Crash/ANR/low-memory behavior, back navigation, permissions and Play pre-launch results before considering a production rollout.

The website, report receiver, signing identity, real artifacts, device behavior and Play review remain external validation steps; this checklist does not claim they passed.
