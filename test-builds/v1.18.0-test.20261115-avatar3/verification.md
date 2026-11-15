# Task Thread brand2 debug APK inspection

Checked: 2026-11-15T01:18:25.005Z. Overall: **PASS**.

Development-signed test APKs only. Device behavior, 16 KB runtime and production release acceptance were not tested.

| Edition | Version / code | Bytes | SHA-256 | Result |
| --- | --- | ---: | --- | --- |
| prod | 1.18.0 / 3 | 366041336 | b1c34a25e5f2ffca8c1cea8789f434ab8ec6834872385810ad5c60550cf7cd6c | PASS |
| sideload | 1.18.0 / 3 | 366077480 | 4cc87b9be7a74aec5dc3d2f36a8716a622bb0400ef4148838e9d0bed61886a82 | PASS |


Full evidence: /workspace/.taskthread-tools/redesign/android-debug-artifact-inspection.json

Checks: fresh successful source build, package/name/code/debug state, expected signing certificate, all native ELF/RELRO and ZIP offsets, DEX/Hermes edition isolation, required native payload/exports, current-source launcher and shared-logo PNG bytes/pixels, compiled launcher references, absence of onboarding/topic raster assets and retired SVG path literals.
