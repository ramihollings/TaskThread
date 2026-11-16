# Task Thread brand2 debug APK inspection

Checked: 2026-11-16T10:55:15.573Z. Overall: **PASS**.

Development-signed test APKs only. Device behavior, 16 KB runtime and production release acceptance were not tested.

| Edition | Version / code | Bytes | SHA-256 | Result |
| --- | --- | ---: | --- | --- |
| prod | 1.19.0 / 4 | 392324455 | 55b0254e4facfbc2d501512cea29e84ae2e020a82a876d6018df6fc1d311b03d | PASS |
| sideload | 1.19.0 / 4 | 392416039 | ab94968123f1b70e9a963617bbd14cc68eddb29e105d7f6aac934087e8e023e8 | PASS |


Full evidence: /workspace/.taskthread-tools/premium/android-debug-artifact-inspection.json

Checks: fresh successful source build, package/name/code/debug state, expected signing certificate, all native ELF/RELRO and ZIP offsets, DEX/Hermes edition isolation, required native payload/exports, current-source launcher and shared-logo PNG bytes/pixels, compiled launcher references, absence of onboarding/topic raster assets and retired SVG path literals.
