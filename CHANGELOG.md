# Task Thread changelog

## 0.55.0 · Android test build 4017

[Phone checks](docs/testing-handoff.md#first-device-check-for-0550) · [Changes since 0.54.0](https://github.com/ramihollings/TaskThread/compare/e5f41d179db20341987696470b64a01cbec9597d...b27477306f0a1f6e4f9f1c19e9d641cd545c17f9)

- Connect GitHub, Google Drive and Notion with a [personal Composio project or private invitation](docs/connections.md). Review each result before saving it.
- [Sync notes, saved stories and subscriptions](docs/personal-cloud.md) on Android 8+ with your own encrypted file. Use Nextcloud, a compatible WebDAV server or a dedicated [Cloudflare Worker](tools/thread-sync/README.md).
- Resolve conflicting edits on the phone. Automatic sync pauses after rejected credentials. Neither the publisher’s storage nor a shared provider key is configured.

- Search from More. Open Settings, Memories or Tools without browsing the whole catalog.
- Choose a look or pause avatar motion directly. Customize individual details one group at a time.
- Open Assistant settings for the current reply status and a choice of a personal provider, on-device setup or model management. Technical tuning lives under Advanced.
- Save encrypted snapshots to a phone or cloud folder and check a backup without restoring. Data & privacy holds the controls and the latest export time.
- In Firebase-enabled builds, start with Notebook and feed sync. The wider workspace remains a separate opt-in.

## 0.54.0 · Android test build 4016

[Install and verify](README.md#get-task-thread) · [Phone checklist](docs/testing-handoff.md) · [App changes since 0.53.0](https://github.com/ramihollings/TaskThread/compare/0bf57bb8b91b5c6f537bc3c443121fbbdae45b06...e5f41d179db20341987696470b64a01cbec9597d)

- Pin up to four threads around the avatar. Choose which one to replace, or cancel. Pins stay on the device.
- Find notes and saved stories that share multiple explicit topics under **Your knowledge → Linked**. Choose which passages to bring into Chat.
- Read one passage at a time in Focus. Move from a search hit to its original position and clip an excerpt for review. Text size and line spacing carry across sessions.
- See a quiet highlight after saving from Home. The map, Inbox, settings, Library and dock now share light and dark styling.
- Read the MIT license and selected third-party notices offline in Android App Info.

This prerelease is a development-signed ARM64 build. Use test data and back up before updating. No publisher Firebase connection or shared model key is included.

## 0.53.0 · Android test build 4015

[Build record](docs/testing-handoff.md#first-device-check-for-0530) · [Living Threads](docs/living-threads.md)

- Introduced SQLite storage, source review, followed questions, reusable agent collections and encrypted text backups.
- Added optional screenshot previews and text highlights on Android.

Earlier versions and experimental layouts are preserved in the [visual archive](doc/screenshots/README.md) and [build history](docs/history/).
