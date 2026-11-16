# Workspace native artifact inspection — PASS

Task Thread 1.19.0 / Android code 4. Final source: `c0dbbda54424958b9e456272e010ab09483919e9`. The prepared verifier exited 0 against the successful final build. Both APK hashes match the independent generic and audio inspection reports.

| Edition | Bytes | SHA-256 | Result |
| --- | ---: | --- | --- |
| prod | 392,324,455 | `55b0254e4facfbc2d501512cea29e84ae2e020a82a876d6018df6fc1d311b03d` | PASS |
| sideload | 392,416,039 | `ab94968123f1b70e9a963617bbd14cc68eddb29e105d7f6aac934087e8e023e8` | PASS |

Verified actual packaged evidence in each APK:

- Defined DEX implementations, annotated generated TurboModule methods and actual package-list registration for DocumentExtractor, BoundedFile and ShareInbox.
- PDFBox extraction/page/mixed-memory initialization calls; 112 runtime resources match the selected 2.0.27.0 dependency AAR byte for byte, with both required attribution files matching source.
- Bounded stream read, comparison/branch and write instructions; native content-provider/open, exclusive destination open and sync calls.
- MainActivity create/new-intent forwarding, one-shot SEND consumption and actual cache directory storage. The exported singleTask activity accepts exactly text/plain, PDF, DOCX and audio MIME shares.
- Manifest-linked compiled legacy/cloud/device-transfer rules exclude document, workspace, meeting, STT and TTS files; cloud encryption guard retained.
- Expected package/version/debug signing identity. The production-release gate correctly rejects these debuggable APKs.

The external parser was corrected for this SDK's full Android namespace URI and decimal singleTask enum output. `verify-workspace-parser-regression.js` checks actual-manifest equivalence with abbreviated/hex encodings and rejects invalid launch modes, missing SEND, wrong MIME and an unexported target. No substantive artifact assertion was removed, and application source/APKs were not modified.

This is static APK inspection, not device execution, provider/codec runtime certification, iOS validation or Google Play production acceptance. Full details and evidence file paths are in `workspace-artifact-inspection.json`.
