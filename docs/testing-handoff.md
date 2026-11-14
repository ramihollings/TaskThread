# Task Thread testing handoff

This change preserves the full app and the separate Google Play / sideload editions. You will perform the hands-on testing after implementation. Automated results and remaining build prerequisites are recorded below so source changes are not mistaken for a verified store release.

## Current download: visual refresh build 2

Use the [build-2 release](https://github.com/ramihollings/TaskThread/releases/tag/v1.17.3-test.20261114-brand2), version **1.17.3 / Android code 2**, artwork **thread-ribbon-v2**. Open an APK file and choose **Download raw file**; sign into GitHub with repository access. On an existing installation, replay **App Info → Show intro again**. The source for these APKs is [`caadeb0`](https://github.com/ramihollings/TaskThread/commit/caadeb033ecb921fb6570b5f03e941fe92c61858).

| Edition                                                                                                                                                                               |       Bytes | SHA-256                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------: | ------------------------------------------------------------------ |
| [Play edition](https://github.com/ramihollings/TaskThread/blob/v1.17.3-test.20261114-brand2/test-builds/v1.17.3-test.20261114-brand2/TaskThread-1.17.3-build2-play-debug.apk)         | 386,673,449 | `02ed94ca3b6d2baff26b438c2625d2d73a6b031923c1617a17a4225aef34cc4f` |
| [Sideload edition](https://github.com/ramihollings/TaskThread/blob/v1.17.3-test.20261114-brand2/test-builds/v1.17.3-test.20261114-brand2/TaskThread-1.17.3-build2-sideload-debug.apk) | 367,105,437 | `ead046f18acc8adfd0e61910d8a700d7b5ea08b2f1e130c79d7b95478d8b36d4` |

The final source build passed in **4m 37s** with warm native caches. Both APKs passed signatures, identity, required native payload/exports, ZIP/ELF/RELRO checks, DEX/Hermes edition boundaries, all 20 current launcher PNGs and absence of retired onboarding images/SVG paths. Each has 81 Android native libraries. Packaged bytecode matches the current generated bundles. The same debug certificate is retained. Both APKs were downloaded back from GitHub into a fresh LFS cache; full byte counts and SHA-256 hashes matched these outputs. [Detailed reports and provenance](https://github.com/ramihollings/TaskThread/tree/v1.17.3-test.20261114-brand2/test-builds/v1.17.3-test.20261114-brand2) accompany the downloads.

The first refresh candidate was rejected because React Native retained removed PNGs in its incremental asset outputs. The final build fixes that cleanup and tracks asset/JSON/configuration changes as bundle inputs. Real-plugin regressions passed for all six variants, including isolated cleanup, sibling/native-cache preservation and unexpected-path rejection. No full native-cache purge was needed.

TypeScript, localization, formatter and scoped ESLint checks pass (existing lint warnings remain). The final About/onboarding/chat run passed 40 tests and four snapshots; related avatar/chat checks and the copy/help regression checks also passed. Independent reviews covered artwork, copy, layout and the packaging fix. These are debug artifacts, with no device execution, 16 KB runtime or store-acceptance claim.

To reproduce this test version, use the source-build command below with `APP_RELEASE_VERSION_CODE=2` exported before Gradle. The initial code-1 build and its earlier evidence remain recorded below for comparison.

## What changed

- Shared light/dark tokens now carry the Thread palette across navigation, screens and controls: obsidian/charcoal, champagne, alabaster and warm neutral light surfaces. Composer, menus, sheets and response panels use the same hierarchy. Semantic error/success colors remain distinct.
- Android legacy/round/adaptive/themed icons, the Play icon and shared in-app logo use the filament knot. The current `thread-ribbon-v2` masters are generated derivatives of the owner’s references under `assets/brand/`, packaged by `node scripts/generate-thread-icons.js` with ImageMagick. Filament v1 remains archived. iOS source icons use the same v2 artwork; an iOS build/device check remains separate.
- The welcome tour now uses theme-aware filament scenes and line icons instead of pastel characters or text baked into a comparison image. Topic/model cards and the body scroll/wrap on smaller screens. Chat greetings, video welcome and App Info use the same visual identity. Replay the tour through App Info → Show intro again on an existing installation. Old store screenshots are archived, not active upload assets.
- Avatar animation uses UI-thread timing and stops for backgrounding, reduced motion and explicit pause. Fibers scale with artwork size; customization scrolls, preserves settings/reset, and exposes labeled sliders and 48dp actions. No device frame-rate measurement is claimed.
- Ordinary cloud chat uses saved memories only with a separate default-off permission, including Auto routing. Cloud consolidation keeps its separate permission. Cloud voice requires a per-recording provider/server choice; a failed local download cannot silently authorize upload.
- Reports cannot show sent without an accepted HTTPS receipt. No receiver is configured yet; an unavailable/error state retains the form. Support contact is `editor@mr.technology`. Privacy/terms buttons explain that the public pages are unpublished.
- Billing distinguishes lookup failures from confirmed ownership changes, excludes pending purchases, retries acknowledgements, reconciles completed purchases arriving during a refresh, displays actual offer/trial periods and opens Play subscription management.
- Download tokens are Keystore-encrypted before persistence, legacy plaintext requires reauthorization, private diagnostic logging is removed, and download databases/sidecars are excluded from backup. Retry observation follows the new work UUID rather than the old failed attempt.
- Releases require build-only signing inputs and an explicit version code. Variant flags are tied to the concrete bundle task and cached-task conflicts are rejected. Prod/sideload Java codegen is isolated without deleting shared generated sources. The manual release workflow produces a prod AAB/APK and sideload APK, checks artifacts, and does not publish them automatically.

## Automated evidence

The earlier release-preparation integrated app run passed **358 Jest suites, 4,988 tests and 310 snapshots**, with two tests skipped. TypeScript and CI ESLint passed (lint warnings remain); locale JSON and font checks passed. The test runner retains a worker-teardown warning. A video-screen test timed out while CPU-heavy bundle/bytecode builds ran concurrently; the isolated rerun and the full run without that load passed. The native harness also passed. Follow-up checks passed **43/43 release-verifier tests**, **51/51 native-payload tests**, and the real-plugin configuration regression for **all six variants**, including independent review/reruns. Scoped ESLint and diff checks passed.

Actual production and sideload release-mode JavaScript bundles were built, compiled by Hermes, decoded and checked: all four edition-isolation gates passed. This caught and fixed a real prod dependency on the sideload-only OSS sign-in module. Terser's identifier-renaming step was profiled as the release-build bottleneck; Metro now skips that pass while retaining compression/dead-code elimination, with larger intermediate JavaScript as the tradeoff. These are actual bundle/bytecode checks, not a signed APK/AAB or device validation.

Native Gradle configuration (`help --offline`) succeeded. Direct release-input validation rejected missing explicit release inputs as intended. The standalone JVM cipher/attempt-tracker harness and actual migration-SQL/backup-rule checks passed; these are not Android Keystore/LiveData/WorkManager device tests. An offline Gradle regression reproduced and then verified the combined-flavor codegen fix and cached conflicting-flag rejection.

The existing native payload checker remains required. The new release checker inspects manifest/version/package/debug/signing identity, compiled JS/Hermes and DEX flavor boundaries, Android-loaded ELF alignment and GNU_RELRO boundaries, and APK native ZIP offsets. DSP firmware is checked separately by the existing payload checker rather than subjected to Android-loader alignment. AAB verification generates inspection APKs with a disposable local inspection key; it does not replace or choose the publisher's upload key. Its binary fixtures and subprocess tests are not certification of actual signed release files.

For the initial code-1 test artifacts at source `c4442d3`, on 2026-11-14 verified HTTPS access to the previously blocked React Native AAR returned HTTP 206 and ZIP bytes. The final full-ABI source build passed in **48m 49s** (926 actionable tasks), using the pinned, digest-verified Hexagon SDK and the native variant list from the payload manifest:

```sh
source /workspace/.taskthread-tools/env.sh
cd /workspace/TaskThread/android
export ORG_GRADLE_PROJECT_rnllamaBuildFromSource=true
export ORG_GRADLE_PROJECT_rnllamaVariants="$(node ../scripts/verify-android-payload.js --print-variants)"
./gradlew assembleProdDebug assembleSideloadDebug --no-daemon --max-workers=2
```

Both final APKs passed actual ZIP/native ELF/RELRO alignment, parsed DEX edition boundaries, decoded Hermes edition boundaries, and the independent native payload checker. Each contains 81 Android native libraries (45 arm64-v8a, 36 x86_64), with every required library, DSP asset and defined backend export present. The packaged bundles are distinct: prod excludes the phone agent/loopback implementation and sideload contains its expected implementation. `apksigner` verifies both signatures.

Both packages have version **1.17.3 / code 1**, `debuggable=true`, and certificate `CN=Android Debug`, SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. The full release-verifier CLI was run on each and correctly exited 1 with `Artifact is debuggable or value unreadable`, after preceding structural/flavor/signer checks passed. This expected rejection is separate from the passing debug artifact checks. No signed production APK/AAB or device behavior is certified here.

Actual APK inspection caught and resolved issues that compile-only checks missed: React Native overwrote the early per-edition Node wrapper, producing identical prod-only bundles. Configuration now runs after plugin registration and finalizes the arguments; the real-plugin regression covers all six variants. The initial native check also expected obsolete `lm_` Hexagon names. Pinned llama.rn 0.13.0-rc.9 headers and both prebuilt/source `.dynsym` tables confirmed the backend was present under `ggml_backend_hexagon_reg` and `ggml_backend_is_hexagon`. The contract now checks those two exact defined names; legacy-only and undefined-current regressions remain failures. AndroidX mapped-page RELRO padding and actual SDK 36/Hermes inspector formats also have coverage.

The initial code-1 APKs were [published through Git LFS](https://github.com/ramihollings/TaskThread/releases/tag/v1.17.3-test.20261114). These hashes identify that earlier build; the same local output paths are overwritten when rebuilding:

| Edition                 | Local output                                                          | Bytes       | SHA-256                                                            |
| ----------------------- | --------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------ |
| Play edition, debug     | `android/app/build/outputs/apk/prod/debug/app-prod-debug.apk`         | 367,262,196 | `c75bfdf4045079f60e778a3481f8aa5f76396bea9f47370875a11acd31dce160` |
| Sideload edition, debug | `android/app/build/outputs/apk/sideload/debug/app-sideload-debug.apk` | 392,472,748 | `dce4699975aa65f80f49d95e539bc05f55469a3533fbef45efef2ae39606e248` |

The original pre-preparation APKs were unavailable for binary comparison. Keep the dated test tags to distinguish successive source-built artifacts.

## Build and launch prerequisites

1. Supply the existing upload keystore path, alias, passwords, expected certificate SHA-256, and next Play version code through secure release settings. Never put signing passwords into app `.env` or chat. Use the same signing identity required for upgrades; do not generate a replacement blindly.
2. Follow `docs/android-release-validation.md` to prepare the pinned bundletool digest and run the manual workflow. A real prod AAB/APK and sideload APK must pass both verifiers before being called release-ready. Debug/E2E variants remain development paths and are not store submissions. No TLS or checksum verification was bypassed to restore dependency access.
3. Before store submission, confirm the published legal URLs and configure a real report receiver using `docs/legal/reporting-receiver.md`. A working mailbox is not a report API. The policy HTML at `docs/legal/privacy-policy.html` is a draft for your future mr.technology page, not an already published policy.
4. Choose, implement and validate [AI-content safeguards](ai-safety-release-gap.md); the on-device/service preference question is pending. Configure the existing products/offers/test accounts in Play Console and complete the current policy declarations and account-specific testing requirements. [play-submission-requirements.md](play-submission-requirements.md) records the official-policy recheck. No Play upload, rollout or website publication has been performed.

## Your hands-on checklist

Record device model, Android version, edition/package, version code and install/upgrade path for each pass. Test a current device and, where supported, an older/lower-memory device. Keep production and sideload results separate.

Debug APKs use development signing; record the version code shown by App Info, with the existing package IDs (`com.taskthread.app` and `com.taskthread.app.sideload`). Use a disposable test device/profile. A differently signed installed release cannot be upgraded with these APKs; do not delete valuable app data to work around a signature mismatch. Use correctly signed release artifacts for real upgrade and Play Billing/internal-track acceptance tests. Keep Metro stopped when checking the packaged bundles. The debug builds retain developer support and are not store submissions.

- [ ] First install, existing-data upgrade and relaunch: no unexpected loss of conversations, memories, settings, credentials or avatar choices.
- [ ] Launcher normal/round/themed masks: knot legible and uncropped. Check the Play icon and all in-app logos for old artwork.
- [ ] Onboarding, chat/composer, model search/download/settings, personas, memories, Spaces, Routines, connections, Settings/About, paywalls, reports, menus and dialogs: consistent light and dark styling; readable empty/loading/error states.
- [ ] Small screen, large system text, TalkBack and RTL: labels and actions accessible, sheet controls scroll, keyboard does not hide required actions.
- [ ] Avatar: every pattern, dimension, density extreme and geometry; idle/listening/thinking/speaking; live preview, automatic saving/reset/relaunch; background/resume and reduced motion. Check responsiveness during inference and speech, without assuming 60 fps.
- [ ] Local model download and offline chat; interrupted/public/authenticated downloads; retry/cancel and process restart. Inspect Logcat for secret leakage. Exercise legacy-token reauthorization and invalidated keys with a disposable test account.
- [ ] Local versus cloud versus Auto: verify routing indicator. With cloud-chat memory off, saved notes are not included; enabling it permits context. Consolidation remains separately controlled. Delete memories separately from source chats.
- [ ] Voice: microphone denied/blocked, local model missing/download failure, cancel, local choice and explicit cloud choice. Confirm no cloud recording/upload occurs on refusal and the chosen provider stays the one shown for that recording.
- [ ] Images/documents, search, browser, MCP and Composio: existing functionality and consent choices; connect/disconnect/remove; remote results and errors shown truthfully.
- [ ] Play edition: deterministic Routines still work after disclosure/system consent; autonomous Phone Agent and loopback sign-in are absent. Sideload: phone agent/loopback available and MCP unlock retained.
- [ ] With license testers: paid-only offer and eligible trial, pending/complete/cancel, restore/reinstall, unavailable network, completed checkout during refresh, acknowledgement retry and subscription-management link. Do not use real charges merely for testing.
- [ ] Reports: unconfigured, offline, rejected, timeout and real acknowledged delivery. Verify optional model/device/context choices and no automatic transcript attachment. Confirm receipt in the actual approved receiver.
- [ ] Privacy policy/contact and final terms pages: public HTTPS, correct publisher/content, mobile-readable and reachable from the signed release and Play listing.
- [ ] 16 KB runtime: record `adb shell getconf PAGE_SIZE` returning `16384`, then test installation, startup, inference and voice on that device/emulator. Static ELF/ZIP/RELRO checks alone do not establish runtime compatibility.
- [ ] Crash/ANR/low-memory behavior, back navigation, permissions and Play pre-launch results before considering a production rollout.

AI-safeguard implementation, the website/report receiver, release signing/artifacts, device acceptance and Play review remain unfinished. These debug APKs support manual testing; the app is not yet ready for Google Play submission.
