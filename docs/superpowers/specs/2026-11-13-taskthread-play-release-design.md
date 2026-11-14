# Task Thread: full-featured Google Play release

Date: 2026-11-13
Status: implementation authorized through the owner’s continuing directions and manual-testing handoff. See docs/testing-handoff.md for automated evidence and external release prerequisites.

## Intent and decisions

Prepare Task Thread for Google Play while retaining its existing features. Keep the separate direct-download sideload edition and its additional capabilities. Fix the concrete release defects recorded in `docs/production-readiness-review.md`; do not redesign the app or remove cloud services or paid products to simplify launch.

The owner selected Google Play, keeping all features, and a privacy policy to be hosted later at **mr.technology**. The owner also supplied Thread icon/avatar references and explicitly requested carrying their aesthetic throughout the entire app. The website does not yet exist for this purpose. The proposed public policy path is `https://mr.technology/privacy/task-thread`; this is a proposed path, not a verified live page. The owner supplied mr.technology as publisher website and editor@mr.technology as the privacy/content-report contact; use Mr. Technology as the display name without inventing a registered entity or address. The contact and future policy page are not an existing report API.

## Approaches considered

1. **Full-featured Google Play hardening, retaining sideload — selected.** Preserve product capability and paid offerings; repair release engineering, privacy choices, reporting, and billing correctness. This requires more validation than a reduced launch.
2. **Smaller offline-only first release — not selected.** Reduces third-party and billing surface but postpones existing features the owner wants to keep.
3. **Parallel Google Play and iOS releases — not selected for this phase.** Requires a separate macOS/Xcode signing and device-validation effort. This phase does not claim Apple App Store readiness.

## Scope boundaries

Included: secure Android release configuration, reliable prod/sideload builds, privacy/consent repairs, truthful report handling, existing billing repairs, source-backed legal/store drafts, the supplied Thread avatar/icon visual direction, release verification and a submission checklist.

Excluded: new AI capabilities, changes to product pricing or SKUs, a new account system, disabling existing deterministic Routines, restructuring screens/navigation/state/business logic during the visual work, iOS engineering, changing the app signing identity without the owner's existing release information, publishing the website, uploading store artifacts, or rolling out a production release. Keep the current checkout: this cloud task is already isolated.

Success means code-level blockers are repaired and inspectable, release artifacts are validated against the intended signing identity and edition, and external submission requirements are explicitly complete. Passing JS tests alone does not meet this bar. Do not mark a release ready while external requirements remain unresolved.

## 1. Android signing, versions, and outputs

- Remove signing-password entries from application `.env` examples and remove reads of signing secrets from `project.env`. Reject signing secrets found in runtime app configuration before generating resources; error messages must not print values.
- Read release keystore path, alias, and passwords through build-only environment/configuration. Retain the committed development keystore for debug and test variants only. A release task must fail when signing inputs are absent or incomplete; it must never silently use debug signing. Do not generate a replacement production identity.
- Use `package.json` for the marketing version. Require an explicit positive production version code in the release pipeline, validated against the owner's current Play version history before upload. Debug builds may retain a development fallback. Do not assume code 1 or iOS build 147 is an appropriate next Play version.
- Pin commands to `bundleProdRelease` / `assembleProdRelease` and `assembleSideloadRelease`. Build the Google Play AAB and keep separate APK outputs for the intended editions. Retain current application IDs, SKUs, and native acceleration requirements.
- Production release automation must validate outputs before offering them for publication. Prefer an explicit release workflow producing reviewable artifacts; do not automatically upload to Google Play. Existing automatic GitHub publication should be separated from validation so code changes do not themselves publish an unreviewed release.
- Provision signing material through secure CI release settings; do not commit it or put it in app `.env`, logs, command echoes, or documentation.

## 2. Reliable edition isolation

- Derive the phone-agent JS setting from the concrete Android variant, rather than an unrelated shell flag. A prod build must reject conflicting phone-agent configuration. Track every feature flag influencing the bundle as a build-task input so switching editions cannot reuse a stale bundle.
- Keep deterministic user-configured Routines in both editions. Keep autonomous phone-agent behavior, experimental OSS loopback, and sideload MCP unlock in sideload only. Preserve the existing prod MCP purchase flow.
- Add artifact inspection of the actual prod/sideload bundle and native surfaces. Check the package, release flags, versions, certificate, and required positive/negative feature evidence. Inspection must fail if it cannot decode a required part of the artifact; marker absence alone must not be treated as proof when inspection failed.
- Keep the existing native payload checks. Add checks for packaged ELF segment alignment and ZIP/native-library packaging relevant to 16 KB devices. These checks complement actual install/runtime testing, not replace it.

## 3. Download credential protection

- Stop logging download configurations, entities, tokens, and full authenticated request URLs. Redact incidental entity string representations as a defense against future logs.
- Exclude download credential-bearing database files and their sidecars from Android cloud backup and device transfer. Preserve unrelated chat/settings backup behavior and disclose that behavior accurately.
- Protect persisted download tokens with an Android Keystore-backed credential mechanism. A builder may choose encrypted token fields or encrypted references with minimal supported migrations; existing unencrypted tokens must be migrated or discarded safely. Do not store production credentials in ordinary preferences as a substitute.
- Resume/cancel/retry must continue working. A missing or invalidated key must produce a recoverable reauthorization failure, never an unauthenticated fallback presented as success. Validate migration, process restart, and key invalidation on Android; synthetic source checks alone cannot prove this capability.

## 4. Cloud privacy choices, retaining features

- Introduce a distinct permission for sending persistent saved-memory context to remote chat engines, disabled by default. Keep local memory and the existing separate cloud-consolidation option. Do not silently reinterpret the consolidation option as consent for ordinary cloud chat.
- Apply the choice to remote memory access paths, including generated tool results that expose saved notes, as well as the initial prompt. Make model routing decisions before assembling remote memory context. Local inference can continue using notes on-device.
- Keep cloud transcription, but require a clear user choice before recording/uploading audio for a remote transcription. A failed local-model download must not silently authorize cloud upload. Cancellation stays local and preserves the user's option to retry/download/use text.
- Disclosures should identify the chosen provider and types of data leaving the device. Keep Auto routing, BYOK providers, search, remote tools, and the local inference experience. Do not promise that every operation is offline or that nothing ever leaves the phone.
- Respect existing permission-denial and disconnect paths. Add localized English source strings and let existing locale fallback behave normally until translations are supplied.

## 5. Reporting and legal/support surfaces

- Draft a readable privacy policy covering local storage, optional cloud context/audio, model downloads, provider credentials, external tools, Accessibility access, billing, exports/backups, retention/deletion limits, and third-party processing. Supply editable Markdown and a static self-contained HTML page for later hosting at mr.technology.
- Use the owner-supplied Mr. Technology identity/website and editor@mr.technology contact; confirm any applicable legal-entity/address details with the owner before publication. Keep effective publication date unresolved until publication. Do not invent an email address, corporate identity, jurisdiction, live endpoint, or fixed third-party retention/training promises.
- Preserve the in-app reporting/feedback/error-report entry points. Replace the fake-success API with an adapter for an owner-approved HTTPS report receiver. Only an accepted server receipt may produce a submitted confirmation; pending/retry/unconfigured/error states must be truthful. Do not log report text or attach chats/device details without the choices shown in the UI.
- The receiver is an external launch prerequisite, not an invented existing service. Keep its contract documented: allowlisted HTTPS destination, bounded and validated report fields, consented optional attachments, clear success/error response, appropriate abuse protection, and declared retention/contact. The owner can supply a receiver or separately authorize its deployment; this phase must not claim reports are operational without an end-to-end receipt test. An email contact is not automatically an API endpoint or proof of in-app reporting-policy compliance.
- Configure public legal links from one documented source and provide an honest in-app draft/unavailable state until documents are hosted. The release readiness check must require valid owner-approved production links and configured reporting. Do not link a proposed mr.technology page and claim it is live.
- Prepare accurate Play listing and Data Safety working notes. Keep terms-of-service publication as an owner-reviewed legal requirement where applicable; a privacy policy is not a substitute for terms or Google Play's subscription conditions. Do not publish claims about third parties that the app cannot guarantee.

## 6. Billing repairs without changing the business model

- Retain the monthly/yearly Pro SKUs and one-time MCP SKU. Display the localized selected Play offer and its actual eligible trial/price phases; do not advertise a trial if that selected offer has none.
- Distinguish a failed ownership query from a successful empty result. Preserve known ownership during transient lookup failures while reconciling confirmed changes; do not grant new access from an error or a pending purchase. A builder should define bounded refresh/reconciliation behavior and test it explicitly.
- Grant only purchased/owned products, not pending purchases. Reconcile and retry outstanding acknowledgement rather than swallowing failures. Keep acknowledgement idempotent.
- Add a real Google Play subscription-management destination and preserve restore/requery behavior. Never assert a refund/cancellation completed from merely opening a store page.
- Keep device-only purchase validation for this phase as the existing architectural choice. Stronger backend purchase validation is separate scope, not something to pretend is supplied by the reporting service.

## 7. Verification and release evidence

Required automated checks: meaningful regressions for discovered defects, TypeScript, CI ESLint, locale/font validation, full Jest, Metro bundles for the relevant editions, and actual native production build/artifact inspection. Test failed signing, conflicting/stale feature flags, pending/failed purchases, cloud-memory/audio refusal, and failed/unconfigured report delivery; do not substitute trivial source-text assertions for runtime/native behavior.

Required artifact/device checks: correct upload certificate and version, correct package and non-debuggable production settings, prod/sideload feature separation, required inference payloads, 16 KB alignment, install/upgrade, interrupted model downloads, local/cloud chat, voice and denied permissions, saved-memory consent/deletion, Routines consent, billing/restore/pending/cancel, and representative low-memory/crash behavior. Use Play's internal testing/pre-launch facilities with authorized accounts before a rollout. Do not claim these checks passed without artifacts/devices.

After each implementation tranche, record changed files, tests actually run, failures and their cause, and remaining external prerequisites. Preserve the audit as baseline history and add a current status rather than silently changing historical findings to passed.

## 8. Supplied Thread avatar and icon direction

The owner supplied two champagne-filament knot reference images and `Coding Agent Instructions - The Thread Avatar _ UI Polish _React Native_.txt`. Apply its additive/styling-only guardrails to this visual work; the separately requested production defect repairs remain separate workstreams. Do not rebuild the app or replace its navigation, hooks, stores, API integrations, or existing functional flows.

Existing work already implements the SVG/Reanimated torus-knot equations, density 4–24/default 12, four patterns, fibers/ribbon dimensions, chaos 0–1/default 0.12, geometry presets, champagne default, AI-state/audio props, a persisted customization sheet, app integrations, obsidian dark tokens, and shared fade/spring transitions. Extend/refine this implementation rather than creating duplicate avatar components or adding a 3D engine, video, Lottie, or Skia dependency.

Visual deliverables:

- Bring the knot's fine luminous fibers, depth, restrained halo/floor bloom, and distinct pattern/ribbon/motion treatments closer to the supplied reference within the existing lightweight procedural renderer. Keep controls and the stored-config contract intact; do not promise a photographic match from a small real-time SVG without visual validation.
- Audit and unify visible app branding and Play artwork. Current Android launcher assets show a flat knot, `src/assets/taskthread-logo.png` shows a legacy B mark, and the Play listing icon shows an older yellow mark. Use the supplied knot artwork as the brand direction; retain an original master and derive proper launcher/adaptive/monochrome and Play listing assets. Confirm source resolution, masks, safe area, and light/dark presentation. Remove or update regeneration instructions that would restore unrelated legacy branding.
- Carry the aesthetic across the entire app through shared tokens and component styles, rather than limiting it to the avatar or chat screen. Inventory onboarding, chat/composer and messages, model/download/configuration screens, personas, memories, Spaces, Routines, sideload phone-agent screens, provider/MCP/Composio connections, Settings/About, paywalls, feedback/report sheets, dialogs, menus, and all empty/loading/error states. Preserve component behavior and data flows while making their surfaces, typography, spacing, borders, focus states, and motion coherent.
- Use deep obsidian `#0A0C10`–`#0F1218` backgrounds, restrained translucent charcoal cards, hairline borders, champagne `#FFE5B4` accents, alabaster primary text, and slate secondary text as the dark-theme visual baseline. Preserve semantic error/success/warning colors and measured text contrast. Keep light-theme legibility and existing theme choice, adapting the same hierarchy and typography rather than making light-mode text unreadable or silently forcing dark mode. Keep typography/spacing consistent with the existing theme system and retain localization/RTL behavior.
- Keep animation bounded at maximum density, pause when backgrounded/off-screen, and honor reduced-motion needs. Prefer UI-thread timing where supported without forcing React rerenders. Small noninteractive indicators must not add confusing duplicate accessibility targets; customization controls remain reachable and labeled.
- Keep the header's small avatar artwork while giving its customization action a 48 dp touch target. Add explicit slider accessibility labels and use the existing scrollable sheet support so small screens and large text can reach every control. Keep existing persistence/reset behavior and storage compatibility.
- Validate all controls and persistence, state transitions, focus/permission interactions, reduced-motion/background behavior, and representative Android performance. Target smooth animation; do not claim measured 60 fps without profiling. Capture actual before/after screens for comparison to the supplied images once device/emulator access is available.

These are refinements and asset integration, not permission to remove features or change product behavior to imitate a screenshot. This phase updates Android/Play branding and shared in-app assets; native iOS launcher/store-asset work remains outside the Google Play release scope.

## External prerequisites and remaining owner inputs

- Owner-supplied publisher website https://mr.technology and contact editor@mr.technology; verify contact handling and any applicable legal-entity/address details, and obtain owner review of the actual legal text. The prospective policy host is mr.technology, but hosting, HTTPS, public accessibility, effective date, and any website-specific processing still need verification.
- A real approved HTTPS report receiver, or authorization to build/deploy one as separately scoped work. No fabricated success or placeholder receiver may ship as operational.
- Existing upload keystore identity and highest Play version code, supplied securely. Never request secret values in chat.
- Play Console app/product configuration, offers, content rating, Data Safety answers, Accessibility declarations/reviewer demonstration, testers, account-specific eligibility, and current policy review. Preserve all features, but escalate any actual store-policy conflict rather than silently removing capability or promising approval.
- Apply the pending network allowance for `repo.reactnative.dev` so native builds can fetch their dependencies. Current official policy/release sites were also denied; require access to authoritative current requirements and the actual release artifacts before certifying readiness.
- Authorized Android device/test-track access for runtime and purchase validation. No production upload or rollout is included in the design approval.

The builder may settle ordinary implementation details, file organization, naming, and supported libraries consistent with this design. These are proposed engineering defaults, not facts already agreed by the owner. Product-scope changes or a new externally deployed service require a separate concrete review.
