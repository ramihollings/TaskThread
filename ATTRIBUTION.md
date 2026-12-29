# Task Thread credits

Task Thread is maintained by [Mr.Technology](https://mr.technology) and contributors. The [MIT license](LICENSE) covers the application code and retains the copyright notices for Mr.Technology, Tuba Mirza (mirzasayzz) and Asghar Ghorbani. Preserve these notices and the permission text when redistributing copies or substantial portions.

## Application and patterns

- [NovaMind AI](https://github.com/mirzasayzz/novamind-ai) provided the React Native foundation, local inference through `llama.rn`, model discovery, OpenAI-compatible providers, the agent loop, chat, settings and build tooling. The [MIT license](LICENSE) includes the inherited credits. Preserve individual source headers as well.
- The [curation script](scripts/curate-patterns/) builds [bundled prompt patterns](src/assets/patterns.json) from [Daniel Miessler’s Fabric](https://github.com/danielmiessler/fabric). The Android package includes the [Fabric MIT notice](android/app/src/main/assets/licenses/fabric-MIT.txt) from the [upstream license](https://github.com/danielmiessler/fabric/blob/main/LICENSE).
- Task Thread’s [artwork](assets/brand/README.md) and name identify this project. An independent fork should make its publisher clear.

## Fonts and documents

- The [bundled typefaces](src/assets/fonts/) are [Fraunces](https://github.com/undercasetype/Fraunces), [Inter](https://github.com/rsms/inter) and [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono). The [SIL Open Font License 1.1 and copyright notices](android/app/src/main/assets/licenses/fonts-OFL.txt) travel with the Android app. The web demo carries its own [Inter notice](firebase/hosting/public/demo/OFL.txt).
- Android PDF reading uses [PdfBox-Android](https://github.com/TomRoush/PdfBox-Android), based on Apache PDFBox. The [license](android/app/src/main/assets/licenses/pdfbox-android-LICENSE.txt) and [notice](android/app/src/main/assets/licenses/pdfbox-android-NOTICE.txt) ship in the APK.

## Optional downloads and other dependencies

The optional related-memory model [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) is distributed by the Sentence Transformers team under [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0). Task Thread verifies both [Xenova ONNX conversion and vocabulary](https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/751bff37182d3f1213fa05d7196b954e230abad9) downloads against pinned SHA-256 digests and runs inference locally with ONNX Runtime.

These credits cover selected components. Dependencies, optional models, voices and connected services have separate terms. When distributing a build, check the specific versions in [yarn.lock](yarn.lock) and the [Android build](android/app/build.gradle), including the licenses for any extra models or assets you bundle.
