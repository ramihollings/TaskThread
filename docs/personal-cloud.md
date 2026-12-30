# Sync your notebook

Open **More → Settings → Data & privacy → Cloud sync** on the standalone Android 0.55.0 build, Android 8 or later. You can also search **More** for *sync*. Nothing connects until you choose a destination and confirm. Your library works offline.

**Before testing**, use fictional notes, a disposable storage account and a separate [encrypted backup](living-threads.md#backup-and-recovery). The APK uses a public development signing key. Pushes and deletions affect the other phone. Sync cannot replace a backup.

## Choose storage

| If you have… | Use… |
| --- | --- |
| A Nextcloud account | In Nextcloud Files settings, copy the **WebDAV** address. In personal security settings, create an app password. You can also use another public HTTPS WebDAV service with Basic auth, strong ETags and conditional writes. |
| A Cloudflare Workers account | [Set up one private notebook](../tools/thread-sync/README.md) on your own account. Use the new Worker URL, username `thread` and your Worker app password. No Firebase, R2, Composio or model key is involved. |
| A phone folder or Google Drive in the Android picker | Choose **Back up & restore** for manual snapshots. A normal Drive sharing link cannot sync a notebook. Connecting Drive through Composio imports file listings. |

The person who chooses or runs the service is responsible for its terms and costs. This app includes no publisher sync endpoint. Avoid public sharing links, credentials in URLs and servers you do not control or trust.

## Pair two phones

1. On phone A, turn off **Stay on this device** if it is on. In **Cloud sync**, enter your existing folder URL, username and app password. The app uses `TaskThread.ttsync` in that folder. WebDAV users can instead supply a direct path ending in `.ttsync`. Use HTTPS on port 443. Redirects and private network addresses are blocked.
2. Choose a **separate encryption passphrase** of 12–256 characters. Use a long random phrase and store it safely. The service does not receive it and cannot recover it. Confirm the phrase, check the destination hostname, then tap **Connect storage → Start sync**. Wait for **Last synced**.
3. On phone B, use the same file and encryption passphrase. WebDAV can use a separate app password with access to that file. The first sync combines both libraries. For a safe first test, start B with an empty Notebook.
4. Save *Ravens recognize faces #birds* on A, tap **Sync now**, then do the same sync on B. Open **#birds** on B, edit the note, sync B and then A. Check that you see the same edit once. Turn on airplane mode and reopen the knot.
5. After setup, sync runs on app return and shortly after changes while the app is active. Use **Sync now** for an immediate check on either device. There is no always-on background job.

## What travels

- The encrypted file holds notes and tags, saved story metadata including excerpts and image URLs, and feed names and URLs. It includes text you deliberately saved from mail or a connected source. Limit per file before encryption is 4 MiB, with up to 5,000 notes, 5,000 saved stories and 32 subscriptions. Oversize changes stay local.
- Pins, unsaved stories, feed schedules, questions, reading copies, images, original files, chats, models, passwords and other app permissions stay outside the file. The app rebuilds topics locally.
- Your phone keeps sign-in material and the encryption passphrase in device secure storage. The app keeps fingerprints of synced rows to distinguish changes from deletions. Your storage provider can observe timing, file size, account and network metadata. It receives ciphertext. The local library depends on Android app isolation and your device lock.
- A separate Firebase build can sync additional workspace data after sign-in and consent. [Firebase setup](android-reference.md) uses different storage and privacy controls. The two sync engines do not run together.

## If something changes

**Two edits.** Independent changes merge. If the same item changes on both phones or one deletes an item the other edited, both versions need review. The sheet previews up to three conflicts. Your choice applies to all current conflicts, including deletions. Save a backup before deciding. A newer version invalidates an outdated decision.

**Sync paused.** A rejected password or failed decryption pauses automatic requests. Check the destination. Disconnect and re-enter the correct details if needed. **Pause sync** preserves the link and history. **Stay on this device** stops network access. **Disconnect** removes saved sign-in and encryption details on this phone. It leaves both copies in place. Reconnecting starts a fresh merge and may bring back previously deleted items.

**File changed or missing.** Refresh the other phone and retry. The app refuses a stale write. It also stops if a previously synced file disappears, is replaced with a different library or goes backwards. Check the server’s file history and your backup before reconnecting. A server must honor `If-Match` and `If-None-Match` and return the exact bytes with a new strong ETag. A login page or read-only share will fail.

**Remove cloud data.** Disconnect every phone first, then remove the file and any retained versions through your provider. For a dedicated Cloudflare instance follow its [removal steps](../tools/thread-sync/README.md#remove-access). Revoking the app password stops further access. It cannot revoke copies already downloaded.
