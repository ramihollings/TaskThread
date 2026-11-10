# Play Billing (Task Thread Pro)

Server-free monetization: one subscription — **Task Thread Pro** — sold in two plans,
**monthly** (`taskthread_pro_monthly`) and **yearly** (`taskthread_pro_yearly`),
through Google Play Billing. No server, no analytics, no baked-in keys, no new
network calls beyond what the Play Billing Library itself makes.

## Library

- [`react-native-iap`](https://github.com/dooboolab/react-native-iap) v16.7.2 — **MIT**
  (verified: `license: 'MIT'` in package metadata + MIT text in the shipped `LICENSE.md`).
- [`react-native-nitro-modules`](https://github.com/mrousavy/nitro) v0.37.1 — **MIT**,
  required peer dependency (react-native-iap v13+ is built on Nitro). Installed with
  `npm install --legacy-peer-deps`, matching how this repo's `node_modules` is built.

Native setup: both libraries are **autolinked** — no manual `android/` edits were needed.
`react-native-iap` merges the `com.android.vending.BILLING` permission via its own
manifest. The NDK this repo already pins (`android/build.gradle`, `ndkVersion
"27.3.13750724"`) covers the Nitro C++ build. minSdk 24 satisfies Play Billing.

## Files

| File | Role |
|---|---|
| `products.ts` | SKU catalog — the one place product ids live (`taskthread_pro_monthly`, `taskthread_pro_yearly`, plus the one-time `taskthread_mcp_addon`) |
| `billingAdapter.ts` | Thin typed wrapper over `react-native-iap`; the only file that imports the library |
| `README.md` | This file |
| `__tests__/` | Jest tests; the billing library is mocked, never the real native module |
| `../../store/BillingStore.ts` | MobX store: connect, refresh entitlement, purchase flow, listeners |
| `../../components/ProPaywallSheet.tsx` | The "Go Pro" sheet (Patterns + Settings) |
| `../../screens/SettingsScreen/McpSection.tsx` | The MCP add-on card (locked → buy → server management) |

## How entitlement works

1. `App.tsx` calls `billingStore.init()` on startup (idempotent, never throws).
2. `init()` connects to Play Billing. If the connection fails — dev build, sideloaded APK,
   device without Play Store — status becomes `'unavailable'` and the paywall shows an
   explanatory message instead of a buy button.
3. On success it queries Play for active subscriptions (`hasActiveSubscriptions`, i.e.
   `BillingClient.queryPurchasesAsync`) and writes the result via
   `patternStore.setIsPro()` — the **sole writer** of the entitlement.
4. `purchaseUpdatedListener` fires on completed checkouts: the purchase is acknowledged
   (`finishTransaction`, non-consumable) and the entitlement is re-derived from Play.
5. `PatternStore.canRun()` enforces the gate: free patterns always run; pro patterns
   require `isPro`.

**Persistence:** `isPro` itself is the persisted field (`mobx-persist-store` →
AsyncStorage, as before M4). `BillingStore` only *corrects* it — the startup refresh
overwrites a stale persisted value (revoked on another device → false; subscribed on
another device → true). No new persistence mechanism was added.

**"Restore purchase"** is just a re-query of active purchases — Play Billing on Android
has no separate restore API.

## Known limitation: on-device validation only

There is no backend, so purchase tokens are **not** validated server-side against the
Google Play Developer API. Entitlement comes from the Play Billing Library on the
device, which only reports purchases Play itself considers active. That is weaker
than server-side validation (a compromised device could in principle lie about
entitlement), but it is the best available without a server — and the subscription
itself (charging, trial, cancellation) is still enforced by Google Play. Adding a
server later would mean verifying `purchaseToken`s via the Play Developer API and
gating `isPro` on that.

## Play Console setup (owner action required — not done in code)

Both subscription products must be created by the app owner in Play Console
before the paywall can sell anything. If a product isn't published yet,
`getProProduct()` returns null for it and the paywall hides that plan
(the picker only appears when *both* plans are published).

1. Play Console → Monetize → Products → Subscriptions → **Create subscription**,
   product ID exactly `taskthread_pro_monthly`.
2. Add a **monthly base plan**, then a **free-trial offer** (7 days) on that plan.
   The app prefers the free-trial offer's token automatically (`pickOfferToken`).
3. Repeat for the yearly plan: **Create subscription**, product ID exactly
   `taskthread_pro_yearly`, with a **yearly base plan** and the same 7-day
   free-trial offer.
4. Suggested pricing: **$9.99/month** and **$79.99/year** (~33% cheaper than
   12 months — the paywall marks yearly "Best value"). Adjust per market in
   Console; the app renders whatever prices Play returns.
5. Activate both subscriptions and add the app to a **closed testing track**;
   add license-test accounts under Setup → License testing to exercise the flow
   without real charges.
6. Upload at least one release to the track — products are only queryable from
   builds signed with the upload key on a track where the product is active.

Also on the Play listing side (see `REBRAND.md` → Open rebrand items): the
subscription's store listing, plus the price, need to be set in Console.

## MCP add-on (one-time purchase — not a subscription, not Pro-gated)

The MCP client is sold separately as a **one-time, non-consumable**
in-app product, `taskthread_mcp_addon`, default **$9.99**. Any user —
free or Pro — can buy it once and keep it; buying it never grants Pro,
and Pro is never required for it.

- Entitlement: `getAvailablePurchases()` (owned INAPP purchases) →
  `BillingStore` writes `McpStore.hasMcpAddon` (its sole writer, same
  pattern as Pro). `BillingStore.refresh()` also fetches the product
  (`getMcpAddonProduct()`, type `'in-app'`); `purchaseMcpAddon()`
  launches the Play flow, and purchase updates for the SKU are
  acknowledged and re-derived from Play like subscriptions.
- Until the product exists in Console, `getMcpAddonProduct()` returns
  null and Settings shows the add-on as "not published yet" with the
  buy button disabled.

### Play Console setup (owner action required — not done in code)

1. Play Console → Monetize → Products → In-app products → **Create
   product**, product ID exactly `taskthread_mcp_addon`.
2. Managed product, one-time purchase; default price **$9.99**
   (adjust per market in Console; the app renders whatever price Play
   returns).
3. Activate the product and add the app to a closed testing track;
   add license-test accounts under Setup → License testing to exercise
   the flow without real charges.
4. Upload at least one release to the track — products are only
   queryable from builds signed with the upload key on a track where
   the product is active.
