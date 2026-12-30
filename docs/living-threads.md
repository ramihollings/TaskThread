# Living Threads on Android

[Build from source](../BUILD_ON_YOUR_MACHINE.md) · [Product spec](../spec.md) · [Roadmap](../ROADMAP.md)

This walkthrough covers Android 0.55.0. Keep the existing installation and back up your work before updating. An upgrade from 0.52.1 or earlier also changes the storage format.

## Your first minute

Save *Ravens recognize familiar faces #birds*. Save a second source about ravens in **#birds**. Tap the topic beside the avatar on Home. **What I’ve saved** highlights recurring words and quotes current sources. Open a quote to inspect the original. This works in airplane mode without an AI model.

A **knot** is a saved source. A **thread** gathers knots around a topic. One knot can appear in several threads. Its review status follows it everywhere.

## Pin a topic to Home

Open **Home → Your knowledge**, choose a thread and tap **Pin** in its overview. The map puts pinned topics first and fills spare places from your library. Pin up to four on this phone. To add a fifth, choose one to replace or cancel. Tap **Pinned** on a chosen topic to remove its pin. Unpinning leaves the knots in Notebook.

Try saving *Ravens remember people #birds #memory* on Home. Only matching topics visible on the map light up when you confirm. With reduced motion enabled the highlight stays still. Open either topic and follow the line of knots back to the original. Use **Your knowledge** to find a thread that does not fit beside the avatar.

## Find knots that link topics

Open **Home → Your knowledge → Linked** after saving at least one knot with two or more different #tags. The filter counts each matching knot once. Follow a topic beneath it to open the complete thread. **Ask about these knots** starts with the current sources in this filtered view. Review the selected passages before moving to chat.

## Follow a question

Open **Follow a question**, enter *How do ravens recognize faces?* and choose **Follow on this device**. Include two distinctive words and use at least one from the selected source. Follow one question per thread, up to 100 across the library.

The phone compares the question with downloaded feed titles and summaries from unmuted subscriptions. Add a public feed under **+ → Feeds** if you want new material. Fetching stories uses the network. Matching runs locally and never sends the question to the publisher. It does not continuously poll the web, your email or connected accounts.

Open **Home → Your knowledge → Following** to see all your questions. Search by question or topic. Questions with new reading appear first. Tap one to see its sources, edit the question or stop following it. Stopping leaves your saved material intact. Switch to **All threads** to browse everything. Topic search appears once you have nine threads.

If matching pauses, check whether the source needs review. You can verify the source or edit the question to choose another current knot. If all feeds are muted, unmute one in Feeds. Task Thread does not turn on network access for you.

When a possible match appears on Home, open the thread and tap **Compare sources**. Similar words can refer to different things. Check both passages, the publisher and the dates before choosing.

| Choice | Result |
| --- | --- |
| Save as context | Add another knot and keep both sources current. |
| Replace | Preserve the older knot for history and use the replacement for future private answers. This affects the whole knot across topics. |
| Uncertain | Retain the passage for later review. It stays out of private answers until verified. |
| Dismiss | Suppress this story revision. Changed content can qualify for review again. |

Use **Review evidence** to update existing material. **Timeline** shows earlier decisions and offers undo for the most recent eligible review. Undo keeps saved text. Deleting an original removes its reference from the history. This is a review log, not a versioned copy of deleted content.

## Find an image again

Share a JPEG, PNG or WebP from Android to Task Thread. Tap **Read text on device** and check the words. Correct errors before saving the knot. The optional **Keep image preview** switch stores a reduced image of the whole frame on this phone. Crop sensitive material in your gallery before sharing. Correcting the text does not redact pixels.

Look under **Library → Notebook → Saved images** or search for the words using **Home → Ask privately**. The app can highlight recognized words in a retained image. It searches reviewed text, so a picture without readable words needs your description. **Remove image** deletes the preview while keeping the knot. Images and word positions stay out of agent files, backups and Firebase snapshots.

## Take knowledge to another assistant

Ask privately, then choose **Choose excerpts for an agent**. Select up to five passages and use **Remember as a collection**. The phone keeps a name, references and review information. When you reopen it, inspect changes and explicitly select what to export. Deleted, restricted or superseded sources cannot be shared through that selection.

Choose **Markdown** for a readable handoff or **JSON · MCP** for the [read-only desktop connector](../tools/thread-knowledge/README.md). Both files are unencrypted. Check for personal information in the visible text. Replacing a file changes what the connector sees next. It cannot recall a copy another person or service already received.

## Backup and recovery

A backup is a manual snapshot. For an encrypted notebook that follows edits across phones, see [Personal cloud sync](personal-cloud.md). Disconnect personal cloud sync before restoring a snapshot.

On Android 8 or newer, open **More → Settings → Data & privacy → Back up & restore**. In the 0.54.0 test APK the older control is under **Library → Notebook → Encrypted backup** with filters cleared.

1. Choose **Back up**. Enter a unique passphrase of at least 12 characters. Keep it somewhere safe. Task Thread cannot reset it.
2. Tap **Choose where to save**. Pick a local folder or a cloud provider that appears in Android’s file picker. The app encrypts the archive on the phone before writing it. To keep it local, choose a folder on your phone, even when **Stay on this device** is on.
3. **Last export** records when the picker confirmed the write. Check the provider’s app for upload completion. An exported file is a snapshot. Make a new one after changes.
4. To test the file, choose **Check & restore**, enter the passphrase, tap **Check backup** and select the file. Check the counts, then tap **Done**. You can do this with a populated library.

- The archive holds notes, saved stories including publisher URLs, reading copies and marks, followed questions, review history and collection references. Maximum unencrypted payload is 16 MiB.
- Keep original documents, photos, recordings, conversations and tasks separately. The archive excludes image previews, subscriptions, mail logins, unsaved mail previews, model downloads, provider keys and automatic refresh permissions. A passage you saved from an email is a note and is included. Some collection references will be unavailable without their original sources.
- On the destination phone use an empty Notebook and reading list with sync disabled. Check the file, select **Restore backup** and confirm. Restore commits both stores together. A wrong passphrase, damaged archive or an occupied library blocks the restore. The file picker does not enable sync.
- The archive uses authenticated AES-256-GCM encryption with a random salt and nonce. Key derivation uses PBKDF2-HMAC-SHA256 with 600,000 iterations. The local database is separate and relies on Android app isolation and device security. Use a screen lock.

## Storage and validation

First launch imports the previous notebook and reading rows independently, checks each against its original and retires the corresponding legacy row only after verification. Android stores per-item data and the local SQLite FTS4 index inside the private no-backup directory. Keep a verified export before switching devices or downgrading. Older apps cannot read the new format.

Private search uses the full-text index above 250 notes and saved stories with recent candidates for optional semantic matching. An unavailable index falls back to local text scanning. Unreviewed mail, project materials and unapproved feed discoveries are excluded. The legacy Firebase notebook channel still has a capacity of 150 notes and 40 saved stories. It refuses larger snapshots. The standalone build works without Firebase.

### Release checklist

- Run the vault, Living Threads, private search, image sharing and collection Jest suites. Run `bash android/app/src/test/knowledge/run.sh` for archive checks and `python3 android/app/src/test/knowledge/search.py` for desktop SQLite checks. The latter measures only database lookup.
- Upgrade a populated 0.52.1 test phone offline. Compare every ID, original text, date, saved story, reading mark and offline copy. Interrupt migration, relaunch and verify again. Test a full disk and a low-memory device. Test backup restore on a second empty device.
- On a representative midrange Android phone, measure from private search submission until passages appear with 10,000 records. Test common, selective and missing terms after both cold start and warm-up. The target is p95 under 500 ms without optional AI generation. Record phone, Android version, sample count and memory usage.
- Check small and large displays, TalkBack, motion preferences, rotations, deletion, hidden project records, and no content requests under local-only mode. Open the same approved JSON file from two clients and verify excluded material stays absent.
- With five consenting testers, measure first save and retrieval within 60 seconds and voluntary returns over seven days. Aim for four successful first uses and three voluntary returns. Collect observations without copying personal library contents.
