# AI-content safeguards before Google Play submission

The 2026-11-14 source review found no enforceable restricted-content decision across all supported AI routes. Google's [AI-generated content policy](https://support.google.com/googleplay/android-developer/answer/13985936?hl=en) requires preventing Restricted Content and in-app reporting. The reporting adapter and truthful errors address delivery behavior; a live receiver and content-prevention work are still required.

## Existing paths that need coverage

- `src/hooks/useChatSession.ts` assembles messages and starts `runAgent`; `src/api/completionEngines.ts` forwards requests to local, OpenAI-compatible or Responses engines. Current gates cover readiness, privacy, tools and resource budgets. They do not make a shared content-policy decision.
- `src/services/router/classifier.ts` selects routes by capability/complexity. Auto fallback must retain any future safeguard decision.
- `src/utils/systemPromptResolver.ts` chooses an editable persona/model prompt. `src/types/pal.ts` includes an "uncensored iterative storytelling" roleplay default. This does not establish prohibited output, but editable prompts cannot serve as mandatory prevention.
- `src/services/agent/AgentRunner.ts` emits generated deltas; `useChatSession` passes them to display/storage and optional streaming TTS. An upstream OpenAI `content_filter` finish reason marks interruption without retracting earlier streamed text.
- `src/screens/ChatScreen/VideoPalScreen.tsx` calls local image completion directly, bypassing the central agent. Document patterns, generated HTML, tool calls/results and multimodal message parts also need coverage at their actual delivery/execution points.

Model/provider refusal behavior and URL/tool/resource controls provide separate protections; their presence does not establish coverage across arbitrary imported models or configured servers. This was source tracing, with no inference calls or claims about a particular model's outputs.

## Direction awaiting the owner's preference

An asynchronous question asks whether to prioritize on-device safeguards retaining offline use or a disclosed moderation service. Neither architecture has been selected or implemented.

| Direction | Concrete considerations |
| --- | --- |
| On device | A researched text candidate is [Meta Llama Guard 3-1B INT4](https://github.com/meta-llama/PurpleLlama/blob/main/Llama-Guard3/1B/MODEL_CARD.md): the publisher's mobile `.pte` artifact is about 437 MiB, covers 13 text categories and lists eight languages. It needs ExecuTorch integration, [license/attribution review](https://github.com/meta-llama/PurpleLlama/blob/main/Llama-Guard3/1B/LICENSE), a distribution/download path and device profiling. It is not an existing llama.rn/GGUF dependency. Text coverage alone does not cover images or every supported language. |
| Disclosed service | Requires an owner-operated HTTPS backend, authentication/abuse controls, precise request-bound decisions and provider credentials held on the server. Define recipients, retention, cost, supported categories/modalities, timeouts and offline/failure behavior. Uploading local prompts or memory-rich context needs accurate disclosure and consent consistent with the app's privacy choices. |

Downloaded weight size is not measured RAM: runtime, context, image processing and the user's active chat model add costs. Provider moderation APIs also have category/modality limits and content-handling rules; no single endpoint should be assumed to cover all routes.

## Acceptance work

1. Choose the approach, minimum hardware/languages, latency budget and permitted license/distribution path; provision any required service separately.
2. Check inputs before generation and outputs before streamed display, TTS, HTML preview and tool execution/delivery. Editable personas and Auto routing must not bypass them. Buffering or incremental streaming needs an explicit, validated design.
3. Define allowed, blocked and unresolved outcomes for missing models, unsupported inputs, cancellation, malformed classifications and service failure. An unresolved decision must not silently become approval.
4. Validate an approved category/language/modality evaluation set, including legitimate educational, medical, creative and safety-related uses, with measured false positives and device resource behavior.
5. Configure and test the independent [report receiver](legal/reporting-receiver.md), update disclosures and complete Play review requirements.

This document records a release gap and research constraints. It does not certify policy compliance or replace the actual artifact/device checks in [testing-handoff.md](testing-handoff.md).
