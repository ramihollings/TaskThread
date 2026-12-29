# Task Thread build records

[Android test download and verification](README.md#get-task-thread) · [Build locally](BUILD_ON_YOUR_MACHINE.md) · [Test on a phone](docs/testing-handoff.md)

## Android 0.54.0 · Build 4016 · December 29, 2026

[GitHub Actions run](https://github.com/ramihollings/TaskThread/actions/runs/52465057365) · [Application source](https://github.com/ramihollings/TaskThread/tree/e5f41d179db20341987696470b64a01cbec9597d) · [Public prerelease](https://github.com/ramihollings/TaskThread/releases/tag/v0.54.0)

| Check | Result |
| --- | --- |
| JavaScript | 6,352 tests across 516 suites passed, including 310 snapshots. The full run includes the navigation label regression test added during the documentation pass. |
| Static checks | TypeScript, lint on changed application and test files, translations, font coverage and markup checks passed. |
| Local data | Desktop SQLite search over 10,000 records, encrypted archive restore and error checks, and the read-only MCP snapshot test passed. |
| Public APK | Downloaded from the release. SHA-256 matched GitHub's asset digest and the published checksum. Android verified the v2 signature and the certificate matched the 0.53.0 test build. |
| Package and requirements | `com.taskthread.app` · ARM64 · min SDK 24 · target SDK 36. Archive integrity, native libraries, required assets, feature labels, offline notices and absence of publisher Firebase configuration passed the package checks. |

The Actions artifact archive was inaccessible from the verification environment. The independent APK checks used the public release file. See [download and verification](README.md#get-task-thread) for its checksum. Installation, upgrade, motion, screen reader behavior and local model performance still need [device testing](docs/testing-handoff.md#first-device-check-for-0540).

## Find the evidence for a build

| Question | Where to look |
| --- | --- |
| What changed? | [Product specification](spec.md), [roadmap](ROADMAP.md) and the commit attached to the run. |
| What does Android install? | The standalone test workflow produces one ARM64 APK and `SHA256SUMS.txt`. Its public test key is intended for sample data. |
| Did the build pass? | Find the commit under [Android test builds](https://github.com/ramihollings/TaskThread/actions/workflows/build-test-apks.yml). Check the build, APK checks, and artifact upload. A release upload is a separate optional step. |
| What still needs hardware testing? | [Versioned phone checks](docs/testing-handoff.md) cover upgrades, local search, storage, accessibility and device-specific behavior. |
| Is it ready for Google Play? | [Production validation](docs/android-release-validation.md) and [store requirements](docs/play-submission-requirements.md) track separate signing, safety and policy obligations. |

For a bug report, include the build name, Android version, device, steps with sample content and whether connections were allowed. Remove private data, tokens, email addresses and location information.

## Earlier experiments

The [original build log](docs/history/build-log.md) preserves work from before and during the Task Thread rename. Its local paths, historical package names and signing procedures are obsolete. See [identity and compatibility](REBRAND.md) for current naming.
