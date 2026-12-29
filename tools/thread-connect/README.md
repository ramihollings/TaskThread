# Task Thread Connect Link

This optional service lets a small group connect GitHub, Google Drive or Notion with browser authorization. Each person gets an invitation. Only the service holds the [Composio Platform](https://docs.composio.dev/docs/authentication/managed-auth-for-custom-tools) project key. The Android app ships without an operator URL or a shared credential.

**For a personal account**, you can skip this service. Open **+ → Connections → GitHub, Drive or Notion → My project** and use your own Composio project. Direct MCP and file imports work independently. This service handles imports. Cloud sync uses separate credentials.

## Use an invitation

1. Open **+ → Connections → GitHub, Drive or Notion → Connect Link**. If you already have a personal key, the third step is **Manage Composio**.
2. Confirm the operator's identity before entering the HTTPS service address and your personal access code. Choose **Use invitation**. Anyone with the code can use your connected sources through this service.
3. Choose an app. Review the requested permissions in your browser, then return to Task Thread. Use **Refresh apps** if needed. An account appears only after Composio reports it active.
4. Select a source. Review up to eight starred repositories, recent file listings or page titles. Choose what to save as a knot. This flow does not read file bodies or enable agent tools.
5. **Disconnect** deletes that Composio connection across devices. **Forget invitation** clears the code on this phone. Previously saved knots remain. To revoke OAuth consent completely, check the provider's authorized apps.

## Run your own small service

You control the Composio project and hosting account. The operator can see authorization links and returned metadata. Use a dedicated project, a separate Worker and a separate D1 database. Keep the service invitation-only and use fictional data for the first test. This configuration is for a private pilot.

### Verify locally

From this directory with Node 24, these checks need no provider credentials. The tests use SQLite and simulated upstream requests. The dry run bundles the Worker without deploying it.

```sh
node --test worker.test.mjs
npx -y wrangler@4.177.0 deploy --dry-run --config wrangler.example.jsonc --outdir .wrangler/dist
```

### Provision the operator account

1. Choose a capped [Composio plan](https://composio.dev/pricing/platform) and review [Workers](https://developers.cloudflare.com/workers/platform/pricing/) and [D1](https://developers.cloudflare.com/d1/platform/pricing/) allowances. Use free plans for a small trial. The service never upgrades a plan. Other uses of the same provider accounts can consume allowances.
2. Enable only the desired providers and narrow their OAuth scopes to the required reads. Review the actual permissions on the provider consent screen. Create a [scoped project key](https://docs.composio.dev/reference/authenticating-to-composio/project-api-key-permissions) with **Session management → Write only**, **Connected accounts → Read and write** and **Tool execution (Legacy) → Write only**. Composio uses this last label for the v3.1 direct tool endpoint. Leave proxy execution and unrelated permissions off.
3. In a private terminal run `node issue.mjs` once per person. The first output is a random 256-bit bearer code. Give it to only that person through a private channel. The second is an entry for your private `ACCESS` mapping. Maintain a single JSON object mapping each code's SHA-256 digest to a unique, stable owner ID in your password manager. Keep the raw codes and mapping out of source control, chat, build logs and app configuration.
4. In this directory, copy the example config to the ignored local file. Use a dedicated, unused Worker name and confirm the target Cloudflare account before creating resources.

```sh
cp wrangler.example.jsonc wrangler.jsonc
npx -y wrangler@4.177.0 login
npx -y wrangler@4.177.0 whoami
npx -y wrangler@4.177.0 d1 create thread-connect-ledger
```

5. Replace the database ID placeholder in the existing `DB` binding with the returned ID. Keep exactly one such binding. Apply the schema and deploy. Enter the project key and then the entire JSON mapping at the private secret prompts. The Worker rejects requests without both secrets.

```sh
npx -y wrangler@4.177.0 d1 execute thread-connect-ledger --remote --file=schema.sql
npx -y wrangler@4.177.0 deploy
npx -y wrangler@4.177.0 secret put COMPOSIO_API_KEY
npx -y wrangler@4.177.0 secret put ACCESS
```

6. Share the HTTPS origin only, without a path, query string or port. Try two test invitations with different owners. A connection authorized with one must never appear for the other. Verify disconnect and a revoked invitation before inviting others. The operator should review each service's actual usage.

### Revoke access

Remove a digest from the private mapping and run `npx -y wrangler@4.177.0 secret put ACCESS` with the entire updated object. Use `{}` to revoke all invitations. To replace a lost code without losing connected accounts, run `node issue.mjs EXISTING_OWNER_ID` and replace the old entry. Never reuse an owner ID for a different person. Review and revoke outstanding Composio connections separately when someone leaves.

## Boundaries and cost controls

- **Quota.** Before any upstream call a single SQLite write reserves at most 200 units per owner and 4,000 across this Worker per UTC month. Listing accounts consumes one unit. Linking, reading or disconnecting each reserves two, even on failure. These limits bound upstream requests. Provider pricing determines cost. At a cap requests stop with HTTP 429. Operators can still revoke access in the provider dashboards. Hosting traffic, storage and other connected services have independent pricing.
- **Privacy.** D1 holds provider account IDs, opaque owner IDs, provider names and monthly counters. No access code, OAuth token, note or import content is written there. Abandoned links and historical counters remain until the operator removes them. Review provider retention and Cloudflare trace settings. No caller controls a tool name, tool parameters, callback URL or destination.
- **Ownership.** A server-created link records a private account ID for the authenticated owner and toolkit. Every read or disconnect rechecks that ledger against Composio's current private account list for that owner. Only active accounts with enabled credentials are eligible. Other accounts in the project stay hidden. The directory shows the first 100 active results.
- **Portability.** The Worker uses standard Web APIs and a small SQL binding. A replacement host must preserve the HTTPS endpoints, private invitation checks and atomic quota reservations. Android sends a Bearer code on every request. The only routes are `GET /v1/accounts`, `POST /v1/link`, `POST /v1/read` and `POST /v1/disconnect`. See the [contract tests](worker.test.mjs) for request and response examples.
