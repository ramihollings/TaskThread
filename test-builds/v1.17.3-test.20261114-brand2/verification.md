# Task Thread brand2 debug APK inspection

Checked: 2026-11-14T20:51:09.405Z. Overall: **PASS**.

Development-signed test APKs only. Device behavior, 16 KB runtime and production release acceptance were not tested.

| Edition  | Version / code |     Bytes | SHA-256                                                          | Result |
| -------- | -------------- | --------: | ---------------------------------------------------------------- | ------ |
| prod     | 1.17.3 / 2     | 386673449 | 02ed94ca3b6d2baff26b438c2625d2d73a6b031923c1617a17a4225aef34cc4f | PASS   |
| sideload | 1.17.3 / 2     | 367105437 | ead046f18acc8adfd0e61910d8a700d7b5ea08b2f1e130c79d7b95478d8b36d4 | PASS   |

Full evidence: [verification.json](verification.json)

Checks: fresh successful source build, package/name/code/debug state, expected signing certificate, all native ELF/RELRO and ZIP offsets, DEX/Hermes edition isolation, required native payload/exports, current-source launcher PNG bytes/pixels and absence of the unreferenced optional shared logo, compiled launcher references, absence of onboarding/topic raster assets and retired SVG path literals.
