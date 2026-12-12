# Attribution

Task Thread is a fork of open-source software. This file credits the upstream
projects. Their original `LICENSE` files are retained in this repository.

## NovaMind AI

- **Project:** NovaMind AI — private on-device + cloud AI assistant for
  iOS & Android (React Native)
- **Repository:** https://github.com/mirzasayzz/novamind-ai
- **License:** MIT License — see `LICENSE` (original NovaMind AI license
  text retained).
- **Used for:** application foundation — on-device inference via
  `llama.rn`, model hub / Hugging Face integration, OpenAI-compatible
  BYOK cloud engine, agent loop ("Talents"), chat UI, settings,
  theming, and build scaffolding.

## Fabric

- **Project:** Fabric — open-source AI prompt-pattern framework
- **Repository:** https://github.com/danielmiessler/fabric
- **License:** MIT License.
- **Used for:** the Patterns library — a curated subset of Fabric's
  prompt patterns (`data/patterns/*/system.md` + `user.md`), rebranded
  and bundled as `src/assets/patterns.json`. See
  `scripts/curate-patterns/` for the curation script.

## Fonts

- Fraunces, Inter, JetBrains Mono — SIL Open Font License 1.1
  (`src/assets/fonts/`).

## Notes

- All NovaMind AI Apache-2.0/MIT license headers in source files are
  left intact.
- NovaMind AI branding assets (logos, icons) were **not** reused;
  neutral placeholder icons were generated for this fork.
- "Task Thread", the taskthread-green icon, and all new code (Patterns module,
  document ingestion, monetization) are original to this project.


## Optional related-memory model

[all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) by the Sentence Transformers team, distributed under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). The optional download uses the [Xenova ONNX conversion and vocabulary](https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/751bff37182d3f1213fa05d7196b954e230abad9). The app verifies both downloads against pinned SHA-256 digests and runs inference locally with ONNX Runtime.
