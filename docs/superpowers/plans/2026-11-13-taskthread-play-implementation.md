# Task Thread Google Play Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Preserve every existing feature while hardening Android releases and carrying the supplied Thread aesthetic throughout the app.
**Architecture:** Keep existing React Native navigation, MobX stores, native modules, and SVG/Reanimated renderer. Repair defects within their owning components; shared tokens supply the visual foundation. Independent file-owned workstreams may run in parallel, with integrated review afterward.
**Tech Stack:** React Native 0.82.1, React 19, TypeScript, Jest, SVG/Reanimated, Kotlin/Android Keystore, Gradle, Yarn 1.22.22.
**Spec:** `docs/superpowers/specs/2026-11-13-taskthread-play-release-design.md`

## Global Constraints

- Google Play first; keep all features and separate sideload edition. No iOS release or publication/upload.
- Existing isolated `/workspace/TaskThread` checkout, branch `work`; no additional worktree. Baseline `c767df5`.
- Publisher Mr.Technology, contact editor@mr.technology; future policy page at mr.technology is not live yet.
- UI changes preserve navigation/state/API/business logic; do not introduce new rendering dependencies.
- Dark baseline: obsidian #0A0C10–#0F1218, champagne #FFE5B4, alabaster #F4F4F6; preserve readable light/semantic colors.
- Test behavior-changing repairs with failing regressions first. Do not create tests merely mirroring reversible styling edits.
- Agents edit assigned files only; English locale additions use narrow patches, never replace the whole JSON file. Never stage another worker's changes.
- User will perform hands-on device testing after implementation. Automated checks remain required; no claim of measured fps/device or Play approval.

## Review Focus

- Remote Auto routing and memory tool calls must not bypass the saved-memory consent decision.
- Local voice download failure must not silently permit an audio upload.
- Pending purchases/query errors must not turn into purchased access or falsely confirmed cancellation.
- Flavor switches and missing release credentials must fail safely instead of producing mislabeled artifacts.
- Small screens/large fonts/background/reduced-motion must preserve customization access and avoid animation work.

## Task 1: Android release configuration

**Files:** `android/app/build.gradle`, `babel.config.js`, `.env.example`, `package.json`, `.github/workflows/build-apks.yml`, Android release docs; new variant/bundle helper if needed.
**Interface:** Preserve application IDs/SKUs. Build-only signing env and explicit release version code; variant-derived JS flags, tracked task inputs. Concrete commands `bundleProdRelease`, `assembleProdRelease`, `assembleSideloadRelease`.
- [x] Add/run failing meaningful release-config/flag regressions, including prod with conflicting phone-agent env and stale flag changes.
- [x] Remove runtime signing-secret inputs; reject secret entries in app env without logging values. Fail release signing when absent; keep debug/E2E builds usable.
- [x] Synchronize marketing version with package.json; validate positive explicit production version code.
- [x] Produce separate prod AAB/APK and sideload APK in manual release validation workflow; remove automatic publication and require verification before artifacts are offered.
- [x] Run scoped checks and document required secure CI inputs, no real secrets or invented upload identity.

## Task 2: Native download credential protection

**Files:** `android/app/src/main/java/com/taskthread/app/download/*`, `android/app/src/main/res/xml/backup_rules_*.xml`, focused native test support.
**Interface:** Keep React Native DownloadModule JS API and download DB compatibility. Persist encrypted tokens using Android Keystore, decrypt only at request boundary; safe legacy migration/rejection, safe reauthorization errors.
- [x] Add native tests for redaction/encryption/legacy handling where runnable; identify device-only checks explicitly.
- [x] Remove private entity/config/request logging and redact incidental representations.
- [x] Exclude downloads DB and sidecars from cloud backup and device transfer; retain unrelated settings/chat backup.
- [x] Implement credential protection and safe resume/retry/key-invalidation behavior without credential-free fallback.
- [x] Run available native checks; record if native dependency download prevents execution.

## Task 3: Cloud privacy choices

**Files:** `MemoryStore.ts`, `STTStore.ts`, `useChatSession.ts`, memory tool/runtime files, `SettingsScreen/MemorySection.tsx`, relevant voice-input UI, associated tests and narrow English locale additions.
**Interface:** Separate persisted `cloudChatMemoryEnabled=false` from consolidation permission. A remote run must not receive persistent notes via prompt or memory tools without permission. Cloud audio requires explicit choice before recording/upload; local failure remains recoverable.
- [x] Add failing regressions for remote/local memory, Auto routing and memory tool exposure; add voice refusal/fallback cases.
- [x] Implement independent memory consent and explanation in Settings; preserve existing local/consolidation behavior.
- [x] Implement reachable explicit cloud-voice consent/source choice, with cancel/text/local retry paths and truthful provider disclosure.
- [x] Run focused store/hook/voice tests and TypeScript; preserve all providers and existing functionality.

## Task 4: Reporting and legal integration

**Files:** `src/api/feedback.ts`, report/feedback/error sheet components, About legal links, new public legal config, store metadata, legal drafts and tests.
**Interface:** Only real acknowledged HTTPS delivery yields sent status. No configured receiver is a recoverable not-configured error, never success. Contact editor@mr.technology is not an API. Public legal URLs configurable and unavailable state honest until published.
- [x] Add failing delivery/error/timeout/unconfigured tests that prove no private form logging.
- [x] Implement bounded validated HTTPS report adapter and UI error handling; keep existing report entry points and optional-data choices.
- [x] Add honest legal/support links with owner contact; do not claim proposed pages exist or disable report flows silently.
- [x] Correct Play metadata and stale store links. Align privacy draft with implemented behavior and document external report receiver/hosting prerequisites.
- [x] Run focused tests, locale validation and TypeScript.

## Task 5: Billing correctness

**Files:** `billingAdapter.ts`, `BillingStore.ts`, `products.ts`, `ProPaywallSheet.tsx`, Settings manage action, tests and narrow English locale additions.
**Interface:** Keep three current SKUs; selected Play offer drives trial/price text. Query errors distinct from confirmed empty ownership. Pending never unlocks. Acknowledgement retry/reconcile idempotent. Manage opens Play subscriptions.
- [x] Add failing tests for no eligible trial, pending purchase, failed ownership query, acknowledgement failure/retry, management link.
- [x] Implement minimal adapter/store/CTA corrections with bounded ownership reconciliation (preserve known entitlement on transient query failure; do not grant from errors).
- [x] Preserve restores and both paid/free offers without fabricating Console configuration.
- [x] Run focused adapter/store/paywall tests and TypeScript.

## Task 6: Avatar and customization refinement

**Files:** `src/components/ThreadAvatar/*`, `ChatHeader` avatar wrapper if needed, focused tests/localized labels.
**Interface:** Preserve public props/config and saved preference key. SVG/Reanimated only; idle/listening/thinking/speaking, all patterns/dimensions/presets retained.
- [x] Add failing lifecycle/reduced-motion/accessibility/persistence regressions for behavior changes.
- [x] Honor background/reduced-motion and explicit pause; use UI-thread timing if supported. Keep render cost bounded and refine fine fiber/ribbon appearance within current math engine.
- [x] Use scrollable sheet/labels/48dp header target, retain 28px art and live preview/reset.
- [x] Run avatar/worklet/sheet tests; document manual fps and visual comparison checks for the user.

## Task 7: App-wide aesthetic, icons, artifact verification, integration

**Files:** `src/theme/tokens/*`, shared component styles and screen-specific hardcoded visual overrides, branding assets/scripts, Android artifact verifier/tests, release checklist.
**Interface:** Token-first full-app polish, existing light/dark choice/RTL preserved. One Thread brand across Android/Play/shared assets. Existing native payload verifier remains enforced.
- [x] Inventory screens/shared styles; replace inconsistent nonsemantic blue/legacy branding with coherent token-driven surfaces, focus, type, spacing, and motion. Do not recolor meaningful warnings/errors.
- [x] Use supplied artwork when a reusable local source is available; otherwise record the missing master and preserve a source-controlled procedural knot master without claiming it is the original uploaded image. No invented photo-quality match or unsupported image-generation claims.
- [x] Add actual artifact ELF/ZIP alignment/metadata/flavor/signature checks with meaningful malformed/synthetic fixture failures; fail unreadable inspection.
- [x] Integrate workers' changes, update policy/docs, run TypeScript, CI ESLint, fonts/locales, full Jest, Metro bundles and available native/artifact checks. Inspect failures before corrections.
- [x] Perform independent whole-change review, fix actionable findings, and record exact passed/blocked/unrun outcomes plus the user's hands-on checklist.

## Remaining external acceptance

- [ ] Build and inspect real signed prod/sideload artifacts after dependency networking and owner signing inputs are available.
- [ ] Owner hands-on Android/Play purchase/runtime testing using `docs/testing-handoff.md`.
- [ ] Publish approved legal pages, deploy/configure a real reporting receiver and finish Play Console declarations before submission.

Checked implementation steps above refer to code and the available automated checks, not completion of these external acceptance items. Actual prod/sideload JS and Hermes gates passed. Metro uses supported `mangle: false` while preserving compression and dead-code elimination; real-bundle testing also drove a compile-time fix for OSS provider dependencies.

## Execution and ledger

Progress and rulings live at `/workspace/.taskthread-tools/implementation-progress.md`. This machine is already isolated. Baseline tests at unchanged app revision: 354 suites/4,940 tests passed, two skipped; TypeScript/lint/fonts/locales/Metro passed. The only native build attempt failed at blocked `repo.reactnative.dev`; recheck after meaningful network changes. Do not repeat unchanged installation. User handles final device testing; website/report receiver/signing/Play Console inputs remain external prerequisites, not fabricated readiness.
