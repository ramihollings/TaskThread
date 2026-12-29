# Historical cloud build handoff

A previous development environment validated Android debug builds and a cached Hexagon SDK. Its local files, credentials, downloads and environment settings were specific to that machine. A fresh clone should follow [Build Task Thread for Android](../BUILD_ON_YOUR_MACHINE.md).

The project keeps the [Android test workflow](../.github/workflows/build-test-apks.yml), [Hexagon SDK pins and verification](../.github/actions/setup-hexagon-sdk/action.yml) and [native payload manifest](../scripts/android-payload-manifest.json) under version control. For reproducible reports, include the commit, Android variant, supported ABIs, toolchain versions and which APK checks passed. Avoid publishing local credentials, app environment values or device logs containing private material.

[Earlier setup notes](https://github.com/ramihollings/TaskThread/blob/d31b819df066b9de875ec59e385db23085d49882/docs/cloud-environment-handoff.md) · [Phone checks](testing-handoff.md) · [Release validation](android-release-validation.md)
