Thread visual refresh — **Android build 2**. New champagne ribbon launcher icons, filament welcome illustrations, responsive onboarding, polished chat/video/App Info surfaces and clearer English copy. The original features and separate edition boundaries are preserved.

## Download and install

Sign into GitHub with repository access, then choose an APK under **Assets** below or use the direct links here. Open the downloaded APK on your Android device to install. These are normal GitHub release attachments, avoiding the large-file media host used by the earlier raw-file links.

- [**Sideload APK — build 2**](https://github.com/ramihollings/TaskThread/releases/download/v1.17.3-test.20261114-brand2/TaskThread-1.17.3-build2-sideload-debug.apk) — includes the sideload Phone Agent and loopback functionality.
- [**Play edition APK — build 2**](https://github.com/ramihollings/TaskThread/releases/download/v1.17.3-test.20261114-brand2/TaskThread-1.17.3-build2-play-debug.apk) — retains the Play edition boundary; this is a downloaded test APK, not a Play Store release.
- [Checksums](https://github.com/ramihollings/TaskThread/releases/download/v1.17.3-test.20261114-brand2/SHA256SUMS.txt) · [Build provenance](https://github.com/ramihollings/TaskThread/blob/v1.17.3-test.20261114-brand2/test-builds/v1.17.3-test.20261114-brand2/provenance.json) · [Verification report](https://github.com/ramihollings/TaskThread/blob/v1.17.3-test.20261114-brand2/test-builds/v1.17.3-test.20261114-brand2/verification.json).

Already installed an earlier test build? Replay **App Info → Show intro again** to see the new tour. Saved setup is retained. English wording was refreshed; other translations were preserved.

Both APKs are **debug-signed**, version **1.17.3 / code 2**, Android 7+ (API 24), arm64-v8a and x86_64. They use the same debug signing certificate and application IDs as the earlier code-1 test files. An installation with a different signing identity may not upgrade; preserve valuable app data. Pro purchases may be unavailable in test/sideload builds.

## What was checked

Both source-built APKs passed signature/identity, native payload and ELF/ZIP/RELRO checks, DEX/Hermes edition boundaries, and all current launcher assets. Removed onboarding bitmaps and old SVG artwork are absent. An incremental-build bug that retained removed resources was fixed and regression-checked across all six variants. Packaged bytecode matches the current source-built bundles.

Source: [`caadeb0`](https://github.com/ramihollings/TaskThread/commit/caadeb033ecb921fb6570b5f03e941fe92c61858). Artwork: `thread-ribbon-v2`; v1 remains archived. The old Play screenshots were moved into the reference archive; new store screenshots should come from device testing.

This is a **testing prerelease**. Device execution, 16 KB runtime behavior, billing acceptance, production signing and Play approval remain unverified. Hosted legal pages, a reporting receiver and AI safeguards remain part of production preparation. Follow the [hands-on testing guide](https://github.com/ramihollings/TaskThread/blob/codex/taskthread-play-prep/docs/testing-handoff.md).
