# Reporting receiver and public links: launch prerequisites

The single public client configuration is `src/config/publicLegal.ts`. It intentionally has no reporting endpoint, no allowed receiver origins, and null privacy/terms URLs. Mr.Technology supplied https://mr.technology and editor@mr.technology. The proposed https://mr.technology/privacy/task-thread is not verified live and must not be configured until published and approved. About displays unavailable/draft notices and opens an email composer without claiming delivery.

Before release the owner must provide an approved HTTPS service, publish the legal documents, update this configuration, and verify actual receipt end to end. There is no deployed service in this change. Email is a separate contact channel, not an API. Review current Play reporting requirements; the unavailable adapter is not proof of compliance.

## Adapter contract

POST JSON to the exact configured HTTPS URL whose origin appears in `allowedOrigins`; credentials in URLs, HTTP and redirects are rejected. No client embedded service secret or persistent identifier is included. The request is `{version: 1, kind: "feedback" | "content" | "model-load-error", data: {...}}`.

Feedback fields: useCase, featureRequests, generalFeedback, usageFrequency. Content fields: category, description, includeModelInfo, isContentReport and selected modelId/modelOid. Error fields: reportType, version, errorMessage, selected modelInfo/contextParams/deviceInfo, and additionalInfo. No automatic chat attachment. Each string is limited to 4,000 characters, objects to 100 entries/depth five, serialized envelope to 24,000 characters. The receiver must independently validate schema and byte limits, authenticate/authorize as appropriate, implement abuse/rate controls and avoid logging private content. The client does not supply abuse protection for the service.

Only a successful HTTP response with JSON `{accepted: true, receiptId: "..."}` confirms acceptance. receiptId must be 1–128 ASCII letters/digits/underscore/hyphen. Response text is checked against a 4,096-character limit. Default total timeout is 15 seconds, maximum configured timeout 30 seconds, with abort. A missing receipt, failure, or timeout never produces sent status. Timeouts may have reached the server: deduplication and safe retry policy need receiver review. Do not echo report content in receipts or errors.

Before enabling, document recipient/service providers, purpose, retention, deletion/contact process, processing locations, access controls, abuse handling and actual server behavior in both policy formats. Test unavailable, refusal, network failure, timeout, malformed receipt, duplicate retry and successful accepted receipt on shipping Android builds. No end-to-end receiver test has been performed because no receiver was supplied.
