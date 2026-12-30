# Task Thread

![Task Thread. Your private knowledge assistant for Android.](assets/brand/task-thread-header.svg)

Save a thought, an article or a file once. Find it again from any topic it touches. Task Thread runs on Android and keeps your knowledge on the phone by default. **No account, AI model or server is required to start.**

[Get the test APK](#get-task-thread) · [Walkthrough](#walkthrough) · [Build from source](#build-from-source) · [Documentation](docs/README.md) · [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)

## Walkthrough

A **knot** is one saved source. A **thread** is a topic that connects related knots. If you edit a knot, every thread that points to it sees the change.

1. **Save a thought.** On the welcome screen or Home, enter `The Moon drives ocean tides. #space #oceans`. Tap **Review knot**, check the text and save it. Try this in airplane mode.
2. **Pin a thread.** Tap **#space** beside the avatar, then **Pin**. Keep up to four threads on Home. When all four spots are full, you choose which pin to replace. Removing a pin keeps the original.
3. **Find the connection.** Open **Your knowledge → Linked**. The note appears once with both topics underneath. Follow **#oceans** to see what else you saved about the sea.
4. **Ask privately.** On Home, type *What do I know about tides?* and choose **Ask privately**. Open the matching source to check your wording. You can use a downloaded model for an answer or review a draft before sending anything to Chat.

![Home with a pinned space thread beside the avatar. Inbox with search, reading filters and an illustrated story.](docs/knowledge-ui.png)

*Design previews use the app’s artwork and fictional data. Screen layout and motion vary by device.*

## New in Android 0.55.0

**[Personal cloud sync](docs/personal-cloud.md)** keeps notes, saved stories and subscriptions together across phones. Use your own Nextcloud or compatible WebDAV folder, or [run a private Cloudflare Worker](tools/thread-sync/README.md). Task Thread encrypts the file before it leaves the phone. If both copies changed, compare them before deciding what to keep.

**[Composio Connect Link](docs/connections.md)** brings GitHub stars, Google Drive listings and Notion page titles into knot review. Go to **+ → Connections → GitHub, Drive or Notion**. Choose **My project** for your own Composio key or **Connect Link** for a private invitation. The APK includes no shared credentials or hosted sign-in service.

**Simpler settings.** More has three choices and a search field. Tap the avatar to try a look or pause motion. Open **Customize** to adjust individual details. Model tuning stays under **Advanced**.

## Explore your threads

**Pinned threads** give favorite topics a place around the avatar. Save from Home and the visible threads that received your knot light up. With reduced motion enabled you get a still highlight. Pins stay on this device.

**Linked** brings together knots with at least two different #topics. It appears in **Your knowledge** when there’s a match. The line between knots leads you through the originals. **Ask about these knots** lets you select excerpts from the current view for a draft.

**Focus reading** shows one passage at a time. Open a longer item in **Inbox → Reading**, tap a passage and choose **Focus here**. Use the arrows to move, adjust type and line spacing, or tap **Clip to knot** to review an excerpt. Font size and spacing carry over to the next item.

![Linked shows the topics shared by each knot. Focus shows one selected passage, progress and the Clip to knot action.](docs/thread-guide.png)

## Get Task Thread

**Android test build 0.55.0 · 4017 · ARM64 · Android 7 or later**

Package `com.taskthread.app` · [Release notes](https://github.com/ramihollings/TaskThread/releases/tag/v0.55.0) · [Build log](https://github.com/ramihollings/TaskThread/actions/runs/52641171542) · [Phone checklist](docs/testing-handoff.md)

**[Download TaskThread-0.55.0.apk](https://github.com/ramihollings/TaskThread/releases/download/v0.55.0/TaskThread-0.55.0.apk)** · [SHA256SUMS.txt](https://github.com/ramihollings/TaskThread/releases/download/v0.55.0/SHA256SUMS.txt)

This prerelease uses a public development signing key. Use sample data on a test device. Download only from this repository, check the checksum and keep a separate backup before installing. Google Play purchases may be unavailable.

<details>
<summary>Check the APK and update an existing test installation</summary>

1. Put the APK and checksum file together. Run `sha256sum -c SHA256SUMS.txt` on Linux or `shasum -a 256 -c SHA256SUMS.txt` on macOS. On Windows, compare `Get-FileHash .\TaskThread-0.55.0.apk -Algorithm SHA256` with the checksum file.
2. **SHA-256** · `4b56d380f8274416c2c1916525217059a3ee4d3f9a4d0bfeefb85e60bb14e62e`
3. Open the verified APK on an ARM64 phone. If prompted, allow installation from that file manager only for this install. Turn the permission off afterward. If Android reports a signing conflict, keep your current installation and use a different test device.
4. Upgrading from 0.52.1 or earlier moves saved knowledge into SQLite. Previous versions cannot read that database. On Android 8 or later, use **More → Settings → Data & privacy → Back up & restore**. In 0.54.0, find **Encrypted backup** under **Library → Notebook** with filters cleared. Keep the passphrase, original files and images separately. [Backup contents and recovery](docs/living-threads.md#backup-and-recovery)

</details>

## Find your way around

| Where | What you can do |
| --- | --- |
| **Home** | Save a thought, search privately, follow a question or return to a chat. Tap the avatar for appearance and motion settings. |
| **Inbox** | Read RSS and Atom feeds, articles, newsletters, PDFs and mail. Switch to Ideas for matches or Today for deadlines and recordings. |
| **+** | Add text, links or files. Connect a feed, mailbox or another app. Record voice with everyone’s consent. |
| **Library** | Edit originals in Notebook, browse Files, Media and Projects, or review exports. |
| **More** | Find tools, review Memories and manage settings, backups and privacy. |

### Follow a question

Save two sources on a topic. Open its thread and expand **What I’ve saved** to see recurring words and original passages. Choose **Follow a question**. The phone looks for matches in already downloaded stories. If a match appears, **Compare sources** lets you keep the new evidence as context, flag uncertainty, replace an earlier source or dismiss it. Revisit decisions in **Timeline**. [How Living Threads work](docs/living-threads.md)

### Bring your own sources

Follow up to 32 feeds, import an OPML list, use folders, or opt up to four public feeds into background checks. Keep an offline copy of article text or clip just the lines you want. Android Share accepts text and files. For screenshots, review recognized text and choose whether to keep the image. Optional IMAP reads recent mail in memory and hands drafts to your mail app for sending.

[Reading and mail](docs/private-knowledge-agent.md#reading-inbox) · [File formats and Android Share](docs/features/local-documents-and-share.md) · [Voice, tasks, skills and more](docs/feature-tour.md)

### Use another assistant

- **Bring knowledge in.** Use **+ → Connections** with a Composio invitation, your own project or an MCP server. Request a read and review what to keep. [Connections guide](docs/connections.md)
- **Give selected knowledge to another agent.** Review excerpts, optionally remember the selection as a collection, then export Markdown or MCP JSON. The [read-only MCP companion](tools/thread-knowledge/README.md) searches that snapshot. Later edits require a fresh export. Anyone who has a copy can keep it.

## Privacy and cloud features

| Choice | What it means |
| --- | --- |
| **Local workspace** | Notes, topic links, private search and reading copies work on the phone. Use **Settings → Data & privacy → Stay on this device** to pause content connections. |
| **AI** | In **More → Settings → Assistant settings**, download a compatible model or supply your own provider key. Cloud chat and connected tools can send data off the phone and incur charges. |
| **Network sources** | Fetching feeds, pages, models, mail and remote images contacts their providers. A pasted link stays unopened during knot review. |
| **Personal sync** | Android 8+ · [Use your own storage](docs/personal-cloud.md) under **Settings → Data & privacy → Cloud sync**. Edits and deletions travel both ways. Independent [encrypted backups](docs/living-threads.md#backup-and-recovery) are manual. |
| **Firebase** | The standalone APK omits publisher Firebase configuration. Account sign-in, broader workspace sync and shared projects need an independently configured build. Back up cloud-only work before switching. |

See [data and device controls](docs/android-reference.md#privacy-and-cloud-features), [Firebase setup and testing](docs/testing-handoff.md) and the [privacy policy draft](docs/legal/privacy-policy.md).

## Build from source

Use Node.js 22.21+, Yarn Classic 1.22.22, JDK 17 and the Android SDKs in the [local build guide](BUILD_ON_YOUR_MACHINE.md). In a fresh checkout, start Metro with the standalone configuration.

```sh
git clone https://github.com/ramihollings/TaskThread.git
cd TaskThread
yarn install --frozen-lockfile
test -e .env || sed 's/^STANDALONE_APK=.*/STANDALONE_APK=true/' .env.example > .env
yarn start
```

Connect a development device or start an emulator. Run `yarn android` from the same directory in a second terminal. To make a standalone APK without Metro, use the [manual workflow in a fork](BUILD_ON_YOUR_MACHINE.md#build-an-apk-in-a-fork).

```sh
yarn typecheck
yarn test --coverage=false --maxWorkers=2
```

[Detailed Android reference](docs/android-reference.md) · [Build records](BUILD_REPORT.md) · [Product specification](spec.md) · [Design language](DESIGN_LANGUAGE.md)

## Roadmap

Next priorities are testing the first week of use on real phones, improving how people correct or merge topics, and keeping approved agent collections accurate as sources change. [Roadmap and release checks](ROADMAP.md)

## Contribute

Start with the [contributor guide](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md). A reproducible report with sample data is useful. Never post a real notebook, API key or private screenshot.

[Report a bug or suggest a feature](https://github.com/ramihollings/TaskThread/issues/new/choose) · [Report a security issue privately](SECURITY.md) · [Pull requests](https://github.com/ramihollings/TaskThread/pulls)

## License

[MIT](LICENSE) · Maintained by [Mr.Technology](https://mr.technology). Preserve the copyright and license notices when redistributing the software. [Third-party credits](ATTRIBUTION.md) cover the upstream projects, prompts and fonts. Downloaded models and connected services have their own terms. On Android, open **More → Settings → Help & about → App Info → MIT license & credits** for offline notices.
