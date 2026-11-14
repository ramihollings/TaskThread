# Task Thread Android test builds

Version 1.17.3, Android version code 1. These APKs are development-signed test builds.

- `TaskThread-1.17.3-play-debug.apk`: Play edition, package `com.taskthread.app`.
- `TaskThread-1.17.3-sideload-debug.apk`: sideload edition, package `com.taskthread.app.sideload`.
- `SHA256SUMS.txt`: checksums of actual APK/ZIP bytes.
- `TaskThread-code-and-setup-handoff.zip`: source patch, environment instructions and verification reports.

The APKs use Git LFS. On GitHub, choose **Download raw file** to get the APK. For a local clone, install Git LFS and run `git lfs pull` on this branch.

Use a spare test device or emulator and preserve existing app data: debug signing/code 1 may prevent upgrading an existing installation. Android 7+ (API 24), arm64-v8a and x86_64 are supported by these builds. Keep Metro stopped when testing the packaged bundles.

Both files passed actual native ELF/ZIP/RELRO, native payload/export, DEX/Hermes edition and signature checks. Device behavior, 16 KB runtime, billing acceptance and production release validation remain unfinished. See `docs/testing-handoff.md` for the full checklist.

Application source commit: `c4442d34c9705f5151969ae5ffc2e95565236948`. GitHub prerelease uploads could not authenticate in the cloud environment; Git LFS provides the verified download route. This branch keeps test artifacts separate from the code-preparation branch.
