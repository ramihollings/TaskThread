# Task Thread privacy-policy owner publication checklist

**Review draft — do not publish unchanged.** The companion Markdown and standalone HTML are proposed app-policy text, not a compliance certification. They preserve the intended Google Play and separate sideload editions. No product behavior, consent gate, support delivery service, or hosting deployment is created by these documents.

## Required owner decisions and fields

- [ ] Owner supplied the publisher display name **Mr.Technology** and website `https://mr.technology`. Confirm the responsible person's or entity's accurate legal identity and any legally required business/contact address. No legal entity suffix, address, or jurisdiction has been inferred. Confirm the published developer identity and policy refer to the same responsible operator.
- [ ] Owner supplied **editor@mr.technology** for privacy, support, and content reports. Verify delivery, monitoring, access controls, and an actual response process, including appropriate identity verification for privacy rights requests. The supplied email has not been independently verified; an operational reporting backend remains unconfirmed. The built-in forms now fail truthfully when the receiver is unconfigured.
- [ ] Approve the final text and assign an actual effective date. Remove the draft banner only after all publication requirements are resolved. Retain the approved version and revision history.
- [ ] Confirm intended audience, minimum-age/children's handling, distribution countries, applicable legal bases, international-processing disclosures, and any jurisdiction-specific language. No child-audience choice, lawful-basis assessment, or compliance guarantee has been invented.
- [ ] Confirm the operator's actual advertising, sale/sharing, analytics, profiling, and model-training practices, including contracts with any processor. The draft makes no unsupported “no ads,” “never sells,” “never trains,” or provider zero-retention promise. Add accurate disclosures if needed.
- [ ] Define what the operator actually receives through privacy/support channels, recipients and processors, access controls, and justified retention/deletion schedules, including backup exceptions. The draft does not invent support-data retention terms.

## Verify the exact release behavior

- [ ] Compare this policy with the actual signed Google Play release and separate sideload release. The production-readiness review is based on source; published binaries and their flavor isolation have not been verified.
- [ ] Confirm Play excludes the autonomous Phone Agent and sideload preserves it. Validate Routines' Accessibility behavior, recording masks, screen matching, local storage, cloud-visible summaries/errors, and disable controls in both editions.
- [ ] Verify the independent, default-off cloud-chat memory choice and the separate cloud-consolidation choice on the signed release, including Auto routing. Confirm the policy and translated in-app disclosures match these controls.
- [ ] Verify the per-recording provider/server disclosure and cloud-voice choice, refusal/cancellation, and local-download failure behavior. No cloud audio should be recorded or sent merely because local setup failed.
- [ ] Verify automatic routing, provider authentication/disconnect, image/document inclusion, tools, and speech engines on a device. Confirm that every control described in the published policy is reachable and usable in the actual release.
- [ ] Review MCP, Composio, search, extraction, and browser flows against the enabled release features. Browser actions currently lack a mandatory per-action approval gate. Confirm cookies/storage management and any login/session behavior; do not claim a dedicated browser-clear control unless present.
- [ ] Preserve the distinction between MCP Disconnect (credentials/configuration remain) and Remove (local credentials/configuration removed). Confirm account revocation at external providers separately; local deletion alone is not remote revocation or record erasure.
- [ ] Validate download-token encryption, legacy reauthorization, key invalidation and secret-free diagnostics on Android. Confirm report fields are not logged. Review other diagnostic sources before publication.
- [ ] Decide Android backup policy and validate backup/restore on supported Android versions. The hardened rules exclude the download database and sidecars; personal chat/preferences data can remain eligible. If these rules change, update retention/backup text. Do not assert all credentials are in secure storage.
- [ ] Validate deletion/export behavior, including chat-derived memories, attachments, source files, working audio, caches, credential persistence, WebView cookies/storage, shared files, and restored backups. Chat deletion and memory deletion are separate operations; do not promise secure erasure or cascading deletion without evidence.
- [ ] Verify Play Billing data and products on actual releases. Current integration handles purchase/entitlement data through Google Play and has no payment-card entry flow. Recheck if a billing backend, analytics recipient, or alternate payment method is introduced.

## Reporting and contact must match reality

- [ ] Built-in feedback, content reports, and model-error reports now require an explicit accepted receipt from an allowlisted HTTPS receiver. No receiver is configured. Supply and verify the owner-approved receiving service, abuse protection, retention, deletion process, and live end-to-end delivery before release; an email address is not that API.
- [ ] If a real reporting endpoint is implemented, update the policy with the actual submitted fields, recipient, processing purpose, service providers, retention, deletion process, and any choices. Test successful delivery and failure behavior without logging private content.
- [ ] A GitHub repository link is not a verified privacy/support recipient. Do not infer ownership, monitoring, or authority to receive private reports from its existence.

## Google Play and other release materials

- [ ] Complete Google Play Data Safety using the store's current definitions and the actual release configuration. Account for prompts/history/memories, documents/images/audio, tool inputs and outputs, screen/app information, credentials/installation identifiers, purchases, diagnostics, and network metadata as applicable. Do not preselect “no data collected/shared” solely because some processing is local or destinations are user configured.
- [ ] Determine which transmissions qualify as collection, sharing, ephemeral processing, required/optional use, or another store category under current guidance. Assess every enabled SDK and service, including future reporting and hosting services. This checklist is not a completed Data Safety form.
- [ ] Align in-app disclosures, permission rationales, Accessibility disclosures/declarations, store listing, knowledge-base copy, screenshots, and all locale translations with the final policy and behavior. English source/store copy has been corrected; verify the final published assets and translations do not retain earlier blanket “no cloud/no data transmission” or inconsistent memory/voice promises.
- [ ] Complete the current store requirements for AI content safeguards/reporting, Accessibility use, permission disclosures, account deletion applicability, content rating, and target audience. See [the 2026-11-14 policy recheck](../play-submission-requirements.md); app-wide restricted-content safeguards and live in-app report delivery remain unresolved. There is no Task Thread account today; third-party accounts and subscriptions remain separate. Do not claim account-deletion requirements are satisfied without current store review.
- [ ] Verify applicable retention, security, and international-transfer obligations with qualified advice for the operator's actual jurisdictions and arrangements. The draft does not certify GDPR, CCPA, COPPA, Google Play, or other compliance.
- [ ] Keep the policy easy to reach from the app and store listing after a real public URL is available. The About screen currently explains that the page is unpublished; configure its actual URL in `src/config/publicLegal.ts` after hosting is verified.

## Publish the website only after hosting is chosen

- [ ] Confirm control of `mr.technology` and approve the proposed route `https://mr.technology/privacy/task-thread`. It is a proposal, not a verified live page. No deployment has been performed.
- [ ] Choose the actual host/CDN and review server access logs, IP addresses, request headers, retention, subprocessors, geographic processing, cookies, analytics, error monitoring, caching, and security controls. Add accurate website privacy disclosures, in this document or a clearly linked website notice, before publication. Do not claim no website logs/trackers merely because this HTML has none.
- [ ] Serve the approved HTML publicly over valid HTTPS without a sign-in requirement. Confirm the exact URL works on mobile, is accessible to store reviewers, and displays the policy directly. Configure appropriate server headers and keep them consistent with any content security policy; any hosting scripts or injected banners require another privacy review.
- [ ] Preserve the HTML's accessible semantic structure, readable mobile/print layout, and absence of external scripts, fonts, images, and tracking requests. The page itself currently needs no external resources. Hosting may still log page requests.
- [ ] Keep the published HTML and Markdown wording synchronized, confirm Mr.Technology's legal identity/address if applicable and editor@mr.technology as the working contact, and replace proposed/draft/effective-date language only when factual. Review the final page with screen-reader/keyboard and mobile/print inspection.

## Source basis for review

The draft was prepared from the source checkout and `docs/production-readiness-review.md` reviewed at commit `a80ab842313dfc91b4780e6487a29582d729958d`. These references are an owner-review aid; they do not prove runtime or published-binary behavior. Recheck them after release changes.

| Policy topic | Relevant sources |
| --- | --- |
| Local chats, exports, files, and memories | `src/repositories/ChatSessionRepository.ts`; `src/utils/exportUtils.ts`; `src/services/documentIngestion.ts`; `src/services/memory/MemoryRepository.ts`; `src/store/MemoryStore.ts` |
| Ordinary cloud-memory context and remote requests | `src/hooks/useChatSession.ts` (memory injection near line 679); `src/api/completionEngines.ts`; `src/api/openai.ts`; `src/api/responsesEngine.ts`; `src/services/router/` |
| Optional cloud consolidation | `src/services/memory/consolidation.ts`; `src/services/memory/consolidationScheduler.ts`; `src/services/memory/runtimeDeps.ts` |
| Voice, camera, speech, and cloud-audio choices | `src/store/STTStore.ts`; `src/services/stt/cloudStt.ts`; `src/services/stt/selectSource.ts`; `src/components/ChatInput/ChatInput.tsx`; `src/components/EmbeddedVideoView/EmbeddedVideoView.tsx`; `src/services/tts/engines/` |
| Model hosts, app/version user-agent, recommendation updates | `src/api/hf.ts`; `src/utils/hfUserAgent.ts`; `src/services/deviceRules/rulesUrls.ts`; `src/services/downloads/`; `android/app/src/main/java/com/taskthread/app/download/` |
| Provider credentials and disconnect | `src/store/ProviderAuthStore.ts`; `src/store/ServerStore.ts`; `src/api/providerConnect/` |
| MCP credential persistence and server calls | `src/store/McpStore.ts` (Remove near line 237, Disconnect near line 295); `src/services/mcp/`; `src/services/talents/McpEngines.ts` |
| Composio identifier, authentication, connected actions | `src/store/ComposioStore.ts`; `src/services/composio/client.ts`; `src/services/talents/ComposioEngines.ts` |
| Search, page extraction, browser cookies/storage/actions | `src/services/search/`; `src/services/talents/ReadUrlEngine.ts`; `src/services/browser/BrowserHost.tsx`; `src/services/talents/BrowserEngines.ts` |
| Routines, Accessibility, and sideload Phone Agent | `src/automation/`; `src/services/talents/RoutinesEngine.ts`; `src/phoneAgent/PhoneAgentSession.ts`; `src/phoneAgent/engine.ts`; `android/app/src/main/java/com/taskthread/app/automation/TaskThreadAutomationService.kt`; `android/app/build.gradle`; `babel.config.js` |
| Google Play purchases | `src/services/billing/billingAdapter.ts`; `src/services/billing/products.ts`; `src/store/BillingStore.ts`; installed `react-native-iap` purchase types |
| Local diagnostics, report delivery adapter | `src/services/startupDiagnostic.ts`; `src/api/feedback.ts`; download module/worker sources noted above |
| Android backup and device transfer | `android/app/src/main/AndroidManifest.xml`; `android/app/src/main/res/xml/backup_rules_legacy.xml`; `android/app/src/main/res/xml/backup_rules_12_plus.xml` |

The publisher display name, website, and contact email were supplied by the owner. Their operational/legal verification remains separate. No claim about an effective policy, verified legal identity, delivered privacy/report messages, live policy URL, actual provider retention/training arrangements, or store approval can be inferred from this draft.
