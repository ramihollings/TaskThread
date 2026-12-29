# Google Play submission requirements

Official guidance was reachable and rechecked on 2026-11-14. This records remaining submission work; it is not a policy approval or a claim that the app is ready for production. The implementation and automated evidence are in [testing-handoff.md](testing-handoff.md).

## AI-generated content and reporting

Google's [AI-generated content policy](https://support.google.com/googleplay/android-developer/answer/13985936?hl=en) covers apps whose central functionality includes text chatbots. It requires prevention of restricted content and an in-app way to report offensive generated content to the developer without leaving the app.

- The report form and truthful delivery/error handling are implemented, but no HTTPS receiver is configured. Follow [the receiver contract](legal/reporting-receiver.md), configure the approved endpoint, and verify a real accepted report reaches it. An email contact or an unavailable form does not complete this requirement.
- App-wide restricted-content safeguards and their effectiveness have not been established. [The focused source audit and architecture constraints](ai-safety-release-gap.md) trace the unguarded central/VideoPal/streaming delivery paths and record the owner's pending on-device/service preference. Implement and validate coverage before submission. Provider safety settings alone must not be assumed to cover every supported route.

## Routines and Accessibility

Google's [AccessibilityService policy](https://support.google.com/googleplay/android-developer/answer/10964491?hl=en) distinguishes deterministic, human-defined scripts from autonomous initiation, planning and execution by general assistants. The Play build excludes the autonomous Phone Agent; deterministic Routines remain available. This separation alone does not establish policy eligibility.

Complete the applicable Play Console declaration/approval, demonstration video, prominent disclosure and consent for the API 36 build. Test refusal, later re-entry and the declared core functionality on devices. Do not describe Task Thread as an accessibility tool unless it meets Google's definition.

## Privacy and store disclosures

The [User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en) requires an active public privacy-policy URL, accessible without geographical restrictions and presented as a non-editable page rather than a PDF. Include it in Play Console and make it accessible in the app. The policy must accurately cover recipients, security, retention/deletion and the privacy contact.

The draft identifies Mr.Technology and `editor@mr.technology`. Publish the reviewed [HTML policy](legal/privacy-policy.html) on the future `mr.technology` site, configure its actual URL in `src/config/publicLegal.ts`, and verify the signed app and listing links. Complete Data Safety, content rating and the actual account's testing requirements using the final app and configured services. No Task Thread account-signup flow was found; do not invent an account-deletion claim for third-party provider accounts.

## Listing assets and product claims

The [listing draft](../fastlane/metadata/android/en-US/) and [feature graphic](../fastlane/metadata/android/en-US/images/featureGraphic.png) describe the knowledge workspace. Check the copy against the final Play build. Capture new store screenshots from the refreshed application on a device. The former white/blue screenshots are preserved under `doc/screenshots/store-legacy/` and removed from the active upload directory. Generated artwork is not a substitute for application screenshots.

Benchmark uploads currently use a server-free no-op in `src/api/benchmark.ts`; the UI can mark a result as submitted without transmitting it. Before public release, implement an acknowledged receiver or make that action explicitly local. Local benchmarking/history and the external community leaderboard remain available; do not advertise working result uploads yet.

## Native compatibility and signed artifacts

Android's current [16 KB page-size guidance](https://developer.android.com/guide/practices/page-sizes#google-play-compatibility-requirement), updated 2026-11-04, states that API 35+ apps on Google Play must support 16 KB pages on 64-bit devices. The page currently names **2027-02-01** as the date after which noncompliant app updates cannot be released. Recheck the live guidance and Play Console at submission.

The release verifier checks ELF LOAD alignment, GNU_RELRO boundaries and native ZIP alignment. For [GNU_RELRO](https://developer.android.com/guide/practices/page-sizes#relro-flag), an unaligned end cannot share its containing writable LOAD segment with subsequent writable data. Static checks do not prove runtime support: test on a 16 KB device/emulator and record `adb shell getconf PAGE_SIZE` returning `16384`, followed by installation, startup and native inference tests.

Supply the existing signing identity and next version code through secure build settings, then validate the actual prod AAB/APK and sideload APK using [android-release-validation.md](android-release-validation.md). No signed production artifact, device validation, Play upload or approval is implied by a successful debug build.
