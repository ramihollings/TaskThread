# Getting started with Task Thread

[Install the Android test APK](../README.md#get-task-thread) · [Full walkthrough](../README.md#walkthrough) · [Phone checks](testing-handoff.md)

This standalone Android test build uses a public development key. Use sample data. You can collect and search knowledge without an account, a model download or a network connection.

## Save your first knot

1. Write *Ravens recognize familiar faces #birds* on the welcome screen or Home. Tap **Review knot**, confirm **#birds** and save.
2. Open **#birds** beside the avatar. A thread is a topic, and the saved thought is a knot. Tap **Pin** to keep this topic on Home. Add **#memory** to the original note to connect that same knot to another topic.
3. Ask *What do I know about ravens?* on Home and choose **Ask privately**. Open the matching source.
4. Tap **+** for a link, file, recording, feed, mailbox or external connection. Use **Inbox → Reading** to browse incoming material. Find saved knots in **Library → Notebook**.

## Follow a thought from reading to recall

Open a longer item in **Inbox → Reading**. Use **Focus reading** for one passage at a time. Adjust the font size and line spacing. Tap a passage and choose **Clip to knot**, then trim it and check the thread before saving. **Exit focus** returns to the full text.

Find your pinned threads beside the avatar or open **Your knowledge** for the full list. You can keep up to four pinned on this device. [Read about pins, followed questions and backups](living-threads.md).

## Choose what leaves your phone

Local chat models need a download before offline use. Providers, external tools, cloud voice and browsing can send content to other services and may incur charges. Review the destination before sending. The standalone build has no publisher Firebase connection.

## Start a conversation

On **Home**, type a question and tap **Chat**. Review your draft before sending. Task Thread prepares an installed assistant when needed. You can also skip setup during onboarding and keep using tasks, notes and captures.

### Set up replies once

Open **More → Settings → Assistant settings**.

- **On this device** · Check the download size and tap the download button beside the recommended model. Open chat when it finishes. If you already have a compatible download, you can switch from cloud to **Use on-device replies**.
- **Cloud** · Open **OpenAI & other providers** to enter your own API key. Expand **Other providers** for alternatives. ChatGPT sign-in is unavailable in this build.
- **Privacy** · In **Settings → Data & privacy**, enable **Stay on this device** to block content requests to cloud services. Download the files you need before going offline.

In **On this device**, use **Browse Hugging Face** for GGUF files or **Device picks → Catalog settings** to manage recommendations. **Manage models** keeps installed models, files and servers together.

## Use another phone or a connected app

On Android 8+, **More → Settings → Data & privacy → Cloud sync** can keep notes, subscriptions and saved stories in your own encrypted file. [Pair two phones](personal-cloud.md) using Nextcloud, a compatible WebDAV folder or a private Cloudflare Worker.

**+ → Connections → GitHub, Drive or Notion** starts a separate sign-in. Use **My project** for a personal Composio key or **Connect Link** for an invitation. [Review before saving](connections.md).

## Keep a copy

Use **More → Settings → Data & privacy → Back up & restore** on Android 8 or newer. You can save an encrypted file to your phone or a cloud folder through Android. Check the file before relying on it. Read [backup and recovery](living-threads.md#backup-and-recovery) for the contents and limits.

### Work with the same assistant

Use **Chat tools** for Context and Skills. Pick a project, bring in documents or add a saved command. Find previous chats in Home history, approvals in Inbox and projects in Library. To review an agreement, use **Home → … → Start recap**.

### Troubleshooting

- Import compatible GGUF files in **Assistant settings → Manage models**. If replies repeat symbols, try **Reload using CPU** and resend. Tap **Stats** below a reply to see timings.
- Long-press a paragraph to copy it or tap the copy icon for a whole response. Check Markdown formatting after pasting.
- For mail, check that your provider supports IMAP with an app password. [Read the mailbox guide](private-knowledge-agent.md#reading-inbox) before connecting.

## Support

Contact [Mr.Technology](https://mr.technology) at [editor@mr.technology](mailto:editor@mr.technology) for privacy, support or content reports. About opens your mail app, where you review and send the message. In-app reporting awaits a verified receiver. Keep private information out of public issues.
