# Task Thread demo hosting

The [design review](https://task-thread.subdued-ellipse.workers.dev/demo/), [invoice example](https://task-thread.subdued-ellipse.workers.dev/demo/field/), [private checklist](https://task-thread.subdued-ellipse.workers.dev/) and [Android tour](https://task-thread.subdued-ellipse.workers.dev/android/) share a Cloudflare Workers Static Assets deployment. It serves files only. There is no server script, database binding, model endpoint or API key. The synthetic clips and nine saved findings stay together. The invoice example uses local arithmetic. No viewer can bill an OpenAI account through these pages.

## Build and check

Use a new output directory and the target HTTPS origin. The packaging script copies an explicit list of files, rewrites share URLs and produces a Cloudflare `_headers` file. It excludes Firebase functions, collaborative review pages and tokens. Keep the security headers with the assets.

```sh
node scripts/package-launch-site.mjs dist/launch https://task-thread.subdued-ellipse.workers.dev
python3 scripts/check-review-apk.py
```

The hosted walkthrough is a smaller 720p encode of the narrated video. The individual review clips, label proof and voice summaries must stay byte-identical to their sources. Verify the file list, media hashes and headers after each deployment. Use static assets with automatic trailing slashes and no single-page fallback. Requests for `/review.html` and `/v1/evidence` must return 404.

Run browser checks with Python Playwright and Chromium installed. Repeat with `DEMO_BROWSER=webkit` and Playwright WebKit. Omit both origin and static mode for the regular Firebase Hosting emulator at port 5000.

```sh
export REVIEW_ORIGIN=https://task-thread.subdued-ellipse.workers.dev
export STATIC_DEMO=1
for page in demo review field android
do
  python3 "firebase/hosting/test_${page}.py" || exit 1
done
```

## Existing demo links

Product Hunt retains the original Firebase Hosting address. Generate a hosting-only config in the repository root to redirect the three demo entry paths to Cloudflare with HTTP 302. Existing deep links, legacy API rewrites, media URLs and project files stay available. A normal deploy using plain `firebase.json` removes these redirects. Use the generated config when updating the launch site.

```sh
node scripts/launch-hosting-config.mjs > firebase.launch.generated.json
firebase emulators:start --only hosting --config firebase.launch.generated.json --project demo-task-thread-launch
```

Check `http://127.0.0.1:5010/demo/?ref=producthunt` for a redirect that retains the query. Verify `/demo/check` and `/demo/review-A.mp4` stay on the original host. Deploy only Hosting to the intended project, then remove the generated file.

```sh
firebase deploy --only hosting --config firebase.launch.generated.json --project task-thread-e8aad
rm firebase.launch.generated.json
```

## Costs and boundaries

The standalone Android test build has no publisher Firebase configuration. Optional personal OpenAI requests use the owner's API billing. A ChatGPT subscription does not cover them. Account sync, shared reviews and Hub require a separately configured build.

The existing Firebase project remains on a paid plan. Redirects, legacy clients, stored data, direct media links and backend requests can still contribute to usage. The two cloud briefing jobs are paused. Recheck their state after deploying scheduled functions. Paused jobs still count toward the [Cloud Scheduler allowance](https://cloud.google.com/scheduler/pricing). See [Firebase Hosting quotas](https://firebase.google.com/docs/hosting/usage-quotas-pricing) and [Cloudflare static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).
