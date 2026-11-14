# Task Thread production readiness review

Reviewed 2026-11-13 at commit `a80ab842313dfc91b4780e6487a29582d729958d`.

This is the historical baseline review. Implementation and later verification are recorded in [testing-handoff.md](testing-handoff.md). Network access to the dependency host and official policy sites was restored on 2026-11-14; [play-submission-requirements.md](play-submission-requirements.md) records the current policy recheck and unresolved submission requirements. The baseline findings below are retained as reviewed, rather than presented as the current implementation state.

Status: **not ready to submit to a store**. This is a source/configuration review, not certification of published binaries or store-policy compliance. No product code was changed during this review.

## What the app does

Task Thread is a React Native mobile AI workspace. It downloads GGUF models for local inference through `llama.rn`, offers user-configured cloud providers, and routes chat between local and cloud engines. Its wider workflow includes personas, persistent memories, document/image input, Whisper speech input, neural speech output, browser/JavaScript tools, MCP, Composio, deterministic Android Routines, and Play Billing purchases. Provider disconnect and local chat/memory deletion paths exist. No Task Thread account-signup flow was found.

The checked-in onboarding, privacy, and chat screenshots were also inspected. They are reference images, not evidence that this checkout was exercised on a device.

### The two Android editions

| | Standard / intended Google Play edition | Sideload edition |
|---|---|---|
| Configured output | `taskthread-app-release.apk` | `taskthread-app-sideload.apk` |
| Application ID | `com.taskthread.app` | `com.taskthread.app.sideload` |
| Autonomous phone agent | Intended to be excluded | Enabled through build flag |
| Deterministic Accessibility Routines | Included | Included |
| MCP add-on | Play Billing entitlement | Automatically unlocked |
| Experimental ChatGPT OSS loopback | Disabled / no native implementation | Enabled / native implementation included |
| Distribution intent | Store-compatible release path, still to be verified | Direct download; separate from the Play submission |

Evidence: `android/app/build.gradle`, `babel.config.js`, `App.tsx:338`, `src/store/McpStore.ts:55`, `src/api/providerConnect/config.ts:95`, and `.github/workflows/build-apks.yml`.

No APK, AAB, or IPA files were available under the reviewed workspace locations. GitHub release access was denied by the network proxy/API. Therefore the actual two published APKs' contents, certificates, versions, checksums, installability, and runtime behavior have **not** been verified. Their names above come from build configuration.

## Confirmed release defects and risks

### 1. Signing and credentials — highest priority

- **Release builds can silently use the committed debug keystore.** `android/app/build.gradle:141-147` falls back to debug signing. CI supplies password references but does not provision a private keystore (`.github/workflows/build-apks.yml:135-145`). A production release needs explicit signing and artifact certificate verification; missing signing configuration must not produce something labeled store-ready.
- **Signing passwords can enter the shipped application if placed in app `.env`.** `.env.example:5-7` invites this; `android/app/build.gradle:118-120` reads them from `project.env`. The applied `react-native-config` Gradle plugin emits every `.env` entry into Android BuildConfig and string resources (`node_modules/react-native-config/android/dotenv.gradle:69-75`). This is a conditional exposure path, not evidence that an actual password has already leaked. Keep signing secrets outside runtime app configuration and reject them there.
- **Authenticated model download tokens are logged and included in backup-eligible storage.** `DownloadModule.kt:58,105` logs config/entities; `DownloadWorker.kt:54,73` logs entities. `DownloadEntity.kt:19` contains `authToken`, which its generated string representation includes. Room persists it in `downloads.db`, while current backup rules include database files. Remove sensitive logging, redact incidental representations, and protect/exclude credential-bearing download state. Secure credential references are preferable to retaining long-lived bearer tokens in plain database fields.

### 2. Flavor isolation and release output

- **The JS phone-agent flag is independent of the Android flavor.** `babel.config.js:10` takes `PHONE_AGENT_BUILD` directly from the environment. There is no Gradle rejection of an incompatible prod/phone-agent combination. The stale-bundle risk is explicitly documented at `BUILD_ON_YOUR_MACHINE.md:48`. Bind the flag to each build variant and track the value as an input.
- **The claimed compiled flavor-isolation check is missing from current CI.** `.eslintrc.js:126` and `src/phoneAgent/index.ts` refer to a prod bundle check, but the active workflow only checks native payloads and application IDs. Compiled-artifact checks must establish that prod excludes Phone Agent, E2E, and loopback functionality, and that sideload contains its intended features. Presence of the shared Routines accessibility service alone is not proof that the autonomous lane is enabled.
- **The active pipeline produces APKs only.** A prod AAB lane exists in `android/fastlane/Fastfile:37-75`, but current CI bypasses it. `package.json:10` and `BUILD_ON_YOUR_MACHINE.md:42` use `bundleRelease`, which builds both enabled `prodRelease` and `sideloadRelease` bundles. A store upload must explicitly target `bundleProdRelease`, separate from the sideload APK.
- **Version metadata disagrees.** `package.json` is `1.17.3`, while Android declares `0.1.0` / code `1` at `android/app/build.gradle:92-93`. Use a consistent marketing version and a release code greater than any previously uploaded code. The current Play Console maximum is not known from this checkout.

### 3. Privacy, reporting, and store disclosures

- **Privacy and terms are inactive text.** `src/screens/AboutScreen/AboutScreen.tsx:213-218` explicitly leaves hosted policies TODO. No owner-approved support/reporting recipient or hosted privacy URL was found. The GitHub repository is the only configured support link found; its ownership, availability, and suitability as a support/reporting destination were not verified. It is not an inferred email recipient.
- **Reports falsely succeed.** `src/api/feedback.ts:60-95` logs submitted data and resolves `ok` without delivery. `ContentReportSheet.tsx:93` then shows success; feedback and model-error reports share the same behavior. Reporting needs a real owner-approved destination, accurate delivery/error behavior, and no logging of submitted private content.
- **Saved memories are included in remote chat requests without a separate cloud-memory permission.** `src/hooks/useChatSession.ts:679` appends the memory index to all completion messages; remote engines forward it (`src/api/completionEngines.ts:74`). Meanwhile `src/locales/en.json:45,49` promises device-only notes and says memories leave only for opted-in cloud consolidation. Remote chat memory context needs a clear consent rule and aligned disclosure; the consolidation toggle is not an adequate guard for this separate path.
- **Voice input can fall back to cloud without a separate disclosed choice.** Default auto selection and local-download failure can choose cloud (`src/store/STTStore.ts:97,247-275`), uploading recorded audio at line 343. The microphone explanation (`en.json:1440`) does not describe that fallback. Require a disclosed choice before uploading recorded audio.
- **Store copy is inaccurate for the implemented app.** `fastlane/metadata/android/en-US/full_description.txt:3,19` claims no internet or data transmission, despite optional cloud providers, remote tools, search, and browser requests. It also retains NNAPI/NovaHub claims. The short description likewise claims no cloud. Update copy, disclosures, and screenshots against the actual release edition. `docs/getting_started.md:7-9` links both supposed stores to an unrelated repository's GitHub releases.
- **Android backups need accurate disclosure.** `AndroidManifest.xml:31` enables backup and existing rules generally allow chats/preferences. Whether to retain these backups is an owner choice; the app must not imply that all data can never leave the device while OS backup remains possible.

### 4. Billing correctness

- The paywall promises a seven-day trial (`en.json:1696`) while `billingAdapter.ts:141` can choose a paid offer without a trial. Derive price, trial period, and CTA from the actual eligible offer.
- Subscription-query errors become false entitlement (`billingAdapter.ts:85`, `BillingStore.ts:149`), conflating temporary lookup failure with confirmed nonownership.
- Purchase acknowledgement failures are swallowed (`BillingStore.ts:281`); reconcile and retry unacknowledged owned purchases.
- MCP entitlement matches the SKU without filtering purchase state (`billingAdapter.ts:225`); pending purchases must not unlock paid access.
- Manage subscription currently returns to the paywall rather than a store subscription-management destination (`SettingsScreen.tsx:393`, `ProPaywallSheet.tsx:88`).

The configured SKUs are `taskthread_pro_monthly`, `taskthread_pro_yearly`, and `taskthread_mcp_addon`. Their activation, prices, offers, test accounts, refunds, restores, and pending/cancelled purchase behavior require Play Console and device validation. On-device-only receipt validation is an architectural tradeoff, not by itself a proven store rejection.

## Validation evidence and remaining checks

Existing onboarding validation at the same source revision established:

- TypeScript passed.
- CI-style ESLint passed with 222 warnings and no errors.
- Locale and bundled-font checks passed.
- Jest: 354 suites passed; 4,940 tests passed, two skipped; 310 snapshots passed. The final run reported a worker-teardown warning. An earlier high-contention run had a SettingsScreen timeout; its isolated rerun and subsequent full two-worker run passed.
- Metro started, restarted, and served the complete Android JS bundle.

This review has not repeated unchanged tests or represented them as new device validation. These checks do not establish production readiness by themselves.

Android binary validation remains blocked: the native debug build reached dependency resolution, but Maven redirected React Native/Hermes AAR downloads to `repo.reactnative.dev`, which the environment proxy denied with HTTP 403. The earlier environment draft adds this host, but running network settings still do not allow it. Apply the saved network setting before retrying; no TLS or checksum checks should be bypassed.

Before a release can be called ready, verify real signed artifacts for:

- application ID, version code/name, intended certificate, non-debuggable production configuration;
- prod/sideload feature separation, including the compiled bundle/native surface;
- required native inference libraries and accelerator payloads using the existing verifier;
- ELF and ZIP alignment for 16 KB page-size support (not covered by the current payload verifier);
- first install and upgrade, onboarding/model download, offline chat, cloud chat and consent, microphone/camera denial, memory use/deletion, provider disconnect, and interrupted downloads;
- production billing with license testers, restores, pending purchases, cancellations, and acknowledgement retries;
- deterministic Routines consent and behavior, with autonomous phone control restricted to sideload;
- device crashes/ANRs, representative low-memory behavior, and the store's test/pre-launch results.

Official store-policy sites were inaccessible through the current proxy. Current policy eligibility, Accessibility declarations, AI-content safeguards/reporting, Data Safety answers, content rating, and any account-specific testing requirements must be checked against the store before submission. This report does not claim those approvals.

## iOS is a separate release

iOS source and a TestFlight Fastlane lane exist. Xcode declares marketing version `1.17.3`, build `147`, bundle ID `com.taskthread.app`, and manual signing profiles. No IPA, macOS/Xcode runtime, or verified App Store Connect signing setup is available here. There is no active iOS CI job. `ios/Config/Env.xcconfig` is referenced but absent, and `package.json:14` includes an x86_64/iphoneos device-build combination that needs correction/validation on macOS. Android APK preparation is not Apple App Store preparation.

## Inputs that cannot be inferred safely

1. Target store scope: Google Play, Apple App Store, or both.
2. Owner-approved public privacy/terms URLs and support/content-report destination, plus publisher identity for the documents.
3. Existing upload-signing identity and highest previously uploaded Android version code. Supply credentials through secure release settings, never chat or app `.env`.
4. Play Console product/offer configuration and authorized tester/device access.
5. Access to the actual two APKs if they are to be compared with the source, and permission/network access to validate resulting artifacts.

The default recommendation is to prepare the Google Play edition first while preserving the separate sideload edition. Product-scope choices and the reporting destination still need to be resolved. Legal publication, store upload, and production rollout must follow owner review of the concrete materials and verified artifacts.
