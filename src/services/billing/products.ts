/**
 * Play Billing product catalog.
 *
 * Task Thread sells one subscription — Task Thread Pro — in two plans: monthly and
 * yearly. The subscription products, base plans and optional trial
 * offers are created in the Google Play Console by the app owner (see
 * src/services/billing/README.md); the app only references them by SKU here.
 * Change the SKUs in this file if the Console product ids ever change.
 *
 * NOTE: this is a server-free fork — there is no backend receipt
 * validation. Entitlement is derived on-device from the Play Billing
 * Library (see billingAdapter.ts), which is weaker than server-side
 * validation. That trade-off is documented in README.md.
 */

/** Play Console subscription product id for Task Thread Pro (monthly). */
export const PRO_SUBSCRIPTION_SKU = 'taskthread_pro_monthly';

/** Play Console subscription product id for Task Thread Pro (yearly). */
export const PRO_YEARLY_SUBSCRIPTION_SKU = 'taskthread_pro_yearly';

/**
 * All subscription SKUs that unlock Task Thread Pro. Entitlement checks accept
 * any of these, so a user subscribed on either plan is Pro.
 */
export const PRO_SUBSCRIPTION_SKUS: readonly string[] = [
  PRO_SUBSCRIPTION_SKU,
  PRO_YEARLY_SUBSCRIPTION_SKU,
];

/** Trial availability and duration come from the selected eligible Play offer. */
export const PRO_TRIAL_DESCRIPTION =
  'Trial terms vary by eligible Google Play offer';

/**
 * Play Console one-time (non-consumable) product id for the MCP
 * client add-on. Unlike Pro this is NOT a subscription and NOT
 * Pro-gated: any user — free or Pro — can buy it once and keep it.
 *
 * The product must ALSO be created in Play Console (Monetize →
 * Products → In-app products, product id exactly
 * `taskthread_mcp_addon`, managed product, one-time purchase) before the
 * buy button can sell anything — see src/services/billing/README.md.
 * Until then `getMcpAddonProduct()` returns null and Settings shows
 * the add-on as "not published yet".
 */
export const MCP_ADDON_SKU = 'taskthread_mcp_addon';

/**
 * Default one-time price in USD for the MCP add-on. The app renders
 * whatever localized price Play returns; this is the Console-side
 * default to set when creating the product (flippable on the user's
 * word — change it in Play Console, not here).
 */
export const MCP_ADDON_DEFAULT_PRICE_USD = 9.99;

/** Human-facing price label used before Play returns a localized price. */
export const MCP_ADDON_PRICE_LABEL = '$9.99 one-time';
