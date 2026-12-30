# A private sync destination on Cloudflare

This optional Worker holds **one encrypted Task Thread notebook** for one person’s phones. Anyone with its app password can read or replace the encrypted file. Give each person a separate deployment on their own account. This Worker has no registration, analytics, public directory or model API.

## Set up

1. Check [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) and [Durable Objects allowances](https://developers.cloudflare.com/durable-objects/platform/pricing/) on the account you own. Choose Workers Free for a capped trial. Decline upgrades or paid resources if you want no charges. Traffic counts against that account’s limits.
2. Generate a random 32–128 character app password in your password manager. Use letters, digits, `-` and `_`. Store it securely. This password is for network access. Never send the separate notebook encryption phrase to Cloudflare.
3. [Deploy this folder to your own Cloudflare account](https://deploy.workers.cloudflare.com/?url=https://github.com/ramihollings/TaskThread/tree/main/tools/thread-sync). Use a new Worker name. Confirm the template is **tools/thread-sync** with one SQLite Durable Object. Enter the app password as the **secret** `SYNC_PASSWORD`. If no prompt appears, add it under **Workers & Pages → your Worker → Settings → Variables and Secrets**, then deploy. Requests fail closed until a valid secret exists.
4. Copy the Worker’s HTTPS address, such as `https://your-worker.your-subdomain.workers.dev`. In **More → Settings → Data & privacy → Cloud sync**, enter that address, username `thread`, and the app password. Pick a different encryption passphrase and use that same passphrase on your other phone. See [the two-phone test](https://github.com/ramihollings/TaskThread/blob/main/docs/personal-cloud.md#pair-two-phones).

For a manual deployment, use Node 24 in this folder. Confirm the account, select an unused name in `wrangler.jsonc`, then enter the app password only at the secret prompt.

```sh
npx -y wrangler@4.177.0 login
npx -y wrangler@4.177.0 whoami
npx -y wrangler@4.177.0 deploy --dry-run
npx -y wrangler@4.177.0 deploy
npx -y wrangler@4.177.0 secret put SYNC_PASSWORD
```

## How it works

Only authenticated GET and conditional PUT requests to `/TaskThread.ttsync` are accepted. The Android client encrypts the notebook before transmission. The Worker checks the file format marker and a maximum length of 4 MiB plus 49 bytes. One SQLite-backed Durable Object updates the file and its version together. A conflicting write returns HTTP 412. The phone checks a new ETag and compares the uploaded bytes with a fresh download. No OAuth credentials, provider keys or notebook decryption key are required by the server.

Keep a separate backup. A hosting operator can delete or replace ciphertext. A phone that already synchronized checks for a changed library ID or an older revision. A new installation has no previous checkpoint.

## Remove access

Rotate `SYNC_PASSWORD` to revoke a phone, then reconnect trusted phones. Disconnect all phones before removing this dedicated Worker and its associated Durable Object namespace. Check the Cloudflare dashboard for retained data and applicable recovery periods. The app deliberately exposes no remote deletion endpoint.

## Test locally

Use Node 24. Install the simulator locally and run the tests from this directory. They use temporary synthetic data and require no cloud credentials.

```sh
npm install --no-save --package-lock=false miniflare@5.20261217.1
node --test worker.test.cjs
```

From the full Task Thread repository root, run `bash android/app/src/test/knowledge/cloud.sh --worker` with a warm Gradle cache, JDK 17 and OpenSSL. This adds a local HTTPS test with two Android JVM clients, including concurrent edits and the maximum encrypted file size.

Released under the [Task Thread MIT license](https://github.com/ramihollings/TaskThread/blob/main/LICENSE).
