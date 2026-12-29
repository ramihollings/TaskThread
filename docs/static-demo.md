# Task Thread demo hosting

> This earlier browser demonstration covers agreement review. For the current Android product and build instructions, see the [documentation index](README.md).

The [design review](https://task-thread.subdued-ellipse.workers.dev/demo/), [invoice example](https://task-thread.subdued-ellipse.workers.dev/demo/field/), [private checklist](https://task-thread.subdued-ellipse.workers.dev/) and [Android tour](https://task-thread.subdued-ellipse.workers.dev/android/) share a Cloudflare Workers Static Assets deployment. Cloudflare serves matching files directly. The only dynamic route accepts an empty POST for a public sample completion. No model endpoint, shared API key or content database is attached. The synthetic clips and nine saved findings stay together. The invoice example uses local arithmetic. No viewer can bill an OpenAI account through these pages.

## Build and check

Use a new output directory and the target HTTPS origin. The packaging script copies an explicit list of files, rewrites share URLs and produces a Cloudflare `_headers` file. It excludes Firebase functions, collaborative review pages and tokens. Keep the security headers with the assets.

```sh
node scripts/package-launch-site.mjs dist/launch https://task-thread.subdued-ellipse.workers.dev
node --test cloudflare/launch-worker.test.mjs
python3 scripts/check-review-apk.py
```

The hosted walkthrough is a smaller 720p encode of the narrated video. The individual review clips, label proof and voice summaries must stay byte-identical to their sources. Verify the file list, media hashes and headers after each deployment. Use static assets with automatic trailing slashes and no single-page fallback. Requests for `/review.html` and `/v1/evidence` must return 404.

Run browser checks with Python Playwright and Chromium installed. Repeat with `DEMO_BROWSER=webkit` and Playwright WebKit. Omit both origin and static mode for the regular Firebase Hosting emulator at port 5000.

```sh
export REVIEW_ORIGIN=https://task-thread.subdued-ellipse.workers.dev
export STATIC_DEMO=1
for page in demo review field android participate
do
  python3 "firebase/hosting/test_${page}.py" || exit 1
done
```

Package the site before deploying with [the Worker configuration](../cloudflare/wrangler.jsonc). The asset path is relative to that file. Verify the intended Cloudflare account and script, then run `wrangler deploy --config cloudflare/wrangler.jsonc` from the repository root. Keep asset-first routing enabled. Use a separate Worker name and dataset for test deployments.

## Completion counts

A design verdict or the first invoice comparison sends a bodyless POST to `/demo/complete/{sample}` at most once per example per page load. The packaging step adds the counter marker to those two pages only. The browser omits cookies and referrer. The Worker accepts same-origin requests for **A**, **B**, **C** and **fence**. Its only data field is the sample code. Analytics Engine timestamps the event. Cloudflare still processes ordinary HTTP requests, including network addresses.

Visitors can turn off **Anonymous counts** before deciding, for the rest of that page visit. The counter also honors Do Not Track and Global Privacy Control. Private and practice checklists have no counter. Counts can include reloads, bots and manual tests. Blockers and network failures can reduce the count. Treat totals as approximate completions, never unique people or proof of accuracy.

Read totals with the [authenticated Analytics Engine SQL API](https://developers.cloudflare.com/analytics/analytics-engine/sql-api/) for the deployment account. The dataset appears after its first event. There is no public reporting route.

```sql
SELECT blob1 AS sample, SUM(_sample_interval) AS completions
FROM task_thread_completions
WHERE timestamp >= NOW() - INTERVAL '1' DAY
GROUP BY blob1
```

Challenge links carry only the published scenario and decision in the URL fragment. A recipient can read the fragment even before the interface reveals the comparison. No notes, private files or drafts enter that link. **Give feedback** opens a user-controlled email draft. There is no form backend. Automated tests intercept completion requests or set a privacy signal so they stay out of counts.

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

A completion uses a Worker request and, if counted, one [Analytics Engine data point](https://developers.cloudflare.com/analytics/analytics-engine/pricing/). Unmatched asset paths can also invoke the Worker. Check Cloudflare quotas and plan usage separately from Firebase.

The existing Firebase project remains on a paid plan. Redirects, legacy clients, stored data, direct media links and backend requests can still contribute to usage. The two cloud briefing jobs are paused. Recheck their state after deploying scheduled functions. Paused jobs still count toward the [Cloud Scheduler allowance](https://cloud.google.com/scheduler/pricing). See [Firebase Hosting quotas](https://firebase.google.com/docs/hosting/usage-quotas-pricing) and [Cloudflare static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).
