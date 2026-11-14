/**
 * billingAdapter — thin typed wrapper over `react-native-iap` (v16).
 *
 * All Play Billing calls live here so the rest of the app never touches
 * the library directly; unit tests mock 'react-native-iap' (see
 * __mocks__/external/react-native-iap.js + jest.config.js moduleNameMapper).
 *
 * LIMITATION — no server-side receipt validation. This is a server-free
 * fork, so there is no backend to verify purchase tokens against the
 * Google Play Developer API. Entitlement is derived on-device:
 * `getAvailablePurchases()` → BillingClient.queryPurchasesAsync, which
 * only returns purchases Play itself considers active, and the
 * purchaseUpdatedListener fires for completed Play checkouts. On-device
 * checks are weaker than server-side validation (a compromised device
 * could in principle lie); they are the best available without a server,
 * and the subscription itself is still enforced by Google Play.
 */
import {Linking, Platform} from 'react-native';
import type {
  Product,
  ProductSubscription,
  Purchase,
  PurchaseError,
  SubscriptionOffer,
} from 'react-native-iap';

import {
  MCP_ADDON_SKU,
  PRO_SUBSCRIPTION_SKU,
  PRO_SUBSCRIPTION_SKUS,
} from './products';

export type {
  Product,
  ProductSubscription,
  Purchase,
  PurchaseError,
  SubscriptionOffer,
};

type IapModule = typeof import('react-native-iap');

// react-native-iap v16 depends on react-native-nitro-modules, which
// synchronously installs Nitro JSI/Worklets bindings when imported.
// Lazy-loading keeps store initialization from failing during bundle eval
// on builds/devices where NitroModules or Play Billing isn't ready yet.
let cachedIapModule: IapModule | null = null;
function getIapModule(): IapModule {
  if (!cachedIapModule) {
    cachedIapModule = require('react-native-iap') as IapModule;
  }
  return cachedIapModule;
}

/** Billing is only wired on Android (Play Billing). iOS is out of scope. */
export const isBillingPlatform = (): boolean => Platform.OS === 'android';

/**
 * Connect to the Play Billing service. Returns true when the billing
 * service is reachable; false (never throws) when Play Billing is
 * unavailable — dev builds, sideloaded APKs, devices without Play Store.
 */
export async function connectBilling(): Promise<boolean> {
  try {
    return await getIapModule().initConnection();
  } catch {
    return false;
  }
}

/** Tear down the billing connection. */
export async function disconnectBilling(): Promise<void> {
  try {
    await getIapModule().endConnection();
  } catch {
    // Best-effort cleanup; nothing to do if it fails.
  }
}

/**
 * On-device entitlement check: true when the user holds an active
 * subscription for any Task Thread Pro SKU. Backed by
 * BillingClient.queryPurchasesAsync via the library.
 */
export async function refreshProEntitlement(): Promise<boolean> {
  const purchases = await getOwnedPurchases();
  return purchases.some(isProPurchase);
}

/**
 * Fetch a Task Thread Pro subscription product (localized price, offers) by SKU.
 * Returns null when the SKU is not published in the current Play Console
 * track (e.g. before the owner creates the product — see README.md).
 */
export async function getProProduct(
  sku: string = PRO_SUBSCRIPTION_SKU,
): Promise<ProductSubscription | null> {
  try {
    const products = await getIapModule().fetchProducts({
      skus: [sku],
      type: 'subs',
    });
    const match = (products ?? []).find(p => p.id === sku);
    return (match as ProductSubscription | undefined) ?? null;
  } catch {
    return null;
  }
}

/**
 * Fetch all Task Thread Pro plans (monthly + yearly) that are published.
 * Returned in catalog order; unpublished SKUs are simply absent.
 * The paywall renders one option per returned product.
 */
export async function getProProducts(): Promise<ProductSubscription[]> {
  try {
    const products = await getIapModule().fetchProducts({
      skus: [...PRO_SUBSCRIPTION_SKUS],
      type: 'subs',
    });
    const byId = new Map((products ?? []).map(p => [p.id, p]));
    return PRO_SUBSCRIPTION_SKUS.map(sku => byId.get(sku)).filter(
      (p): p is ProductSubscription => p !== undefined,
    ) as ProductSubscription[];
  } catch {
    return [];
  }
}

/**
 * Pick the offer token to pass to requestPurchase. Prefers the free-trial
 * offer (Play Console trial configured on the base plan); falls back to
 * the first offer that carries a token. Returns null only when the
 * product exposes no offers at all.
 */
export function pickOfferToken(product: ProductSubscription): string | null {
  return selectedOffer(product)?.offerTokenAndroid ?? null;
}

/**
 * Launch the Play purchase flow for a Task Thread Pro plan. The result arrives
 * via the purchase-updated listener (or the error listener on
 * cancel/failure) — this promise only resolves the *launch* of the Play UI.
 * Defaults to the product's own id (the monthly SKU) when no sku is given.
 */
export async function requestProSubscription(
  product: ProductSubscription,
  sku: string = product.id,
): Promise<void> {
  const offerToken = pickOfferToken(product);
  await getIapModule().requestPurchase({
    request: {
      google: {
        skus: [sku],
        ...(offerToken ? {subscriptionOffers: [{sku, offerToken}]} : {}),
      },
    },
    type: 'subs',
  });
}

/**
 * Acknowledge a completed purchase before Play's acknowledgement deadline.
 * Pending payments cannot be acknowledged. These products are not consumable.
 */
export async function acknowledgePurchase(purchase: Purchase): Promise<void> {
  if (
    purchase.purchaseState !== 'purchased' ||
    ('isAcknowledgedAndroid' in purchase && purchase.isAcknowledgedAndroid)
  ) {
    return;
  }
  await getIapModule().finishTransaction({purchase, isConsumable: false});
}

/** Subscribe to completed/cancelled purchase updates. Returns an unsubscribe fn. */
export function onPurchaseUpdated(
  listener: (purchase: Purchase) => void,
): () => void {
  try {
    const subscription = getIapModule().purchaseUpdatedListener(listener);
    return () => subscription.remove();
  } catch {
    return () => {};
  }
}

/** Subscribe to purchase errors (e.g. user cancelled). Returns an unsubscribe fn. */
export function onPurchaseError(
  listener: (error: PurchaseError) => void,
): () => void {
  try {
    const subscription = getIapModule().purchaseErrorListener(listener);
    return () => subscription.remove();
  } catch {
    return () => {};
  }
}

/** True when this purchase belongs to a Task Thread Pro SKU. */
export function isProPurchase(purchase: Purchase): boolean {
  return PRO_SUBSCRIPTION_SKUS.includes(purchase.productId);
}

// ---- MCP add-on (one-time, non-consumable, NOT Pro-gated) ----

/**
 * On-device entitlement check for the MCP add-on: true when Play
 * reports an owned (non-consumable) purchase of `taskthread_mcp_addon`.
 * One-time products are not subscriptions, so they are read via
 * `getAvailablePurchases()` (queryPurchasesAsync for INAPP), not
 * `hasActiveSubscriptions()`. Same on-device-validation limitation
 * as Pro (see the header comment).
 */
export async function refreshMcpAddonEntitlement(): Promise<boolean> {
  const purchases = await getOwnedPurchases();
  return purchases.some(isMcpAddonPurchase);
}

/**
 * Fetch the MCP add-on product (localized price) by SKU. Returns null
 * when the SKU is not published in the current Play Console track
 * (e.g. before the owner creates the product — see README.md).
 */
export async function getMcpAddonProduct(): Promise<Product | null> {
  try {
    const products = await getIapModule().fetchProducts({
      skus: [MCP_ADDON_SKU],
      type: 'in-app',
    });
    const match = (products ?? []).find(p => p.id === MCP_ADDON_SKU);
    return (match as Product | undefined) ?? null;
  } catch {
    return null;
  }
}

/**
 * Launch the Play purchase flow for the MCP add-on (one-time). The
 * result arrives via the purchase-updated listener — this promise
 * only resolves the *launch* of the Play UI.
 */
export async function requestMcpAddonPurchase(
  product: Product,
  sku: string = product.id,
): Promise<void> {
  await getIapModule().requestPurchase({
    request: {
      google: {
        skus: [sku],
      },
    },
    type: 'in-app',
  });
}

/** True when this purchase is the MCP add-on (not a Pro subscription). */
export function isMcpAddonPurchase(purchase: Purchase): boolean {
  return purchase.productId === MCP_ADDON_SKU;
}

/** A failed query throws; only a successful empty result confirms no ownership. */
export async function getOwnedPurchases(): Promise<Purchase[]> {
  const purchases = await getIapModule().getAvailablePurchases();
  if (!Array.isArray(purchases)) {
    throw new Error('billing-ownership-query-failed');
  }
  return purchases.filter(
    p =>
      p.purchaseState === 'purchased' &&
      !('isSuspendedAndroid' in p && p.isSuspendedAndroid),
  );
}

export function selectedOffer(
  product: ProductSubscription,
): SubscriptionOffer | undefined {
  const offers = product.subscriptionOffers ?? [];
  return (
    offers.find(o => o.paymentMode === 'free-trial' && o.offerTokenAndroid) ??
    offers.find(o => o.offerTokenAndroid)
  );
}

const defaultPeriodLabels = {
  day: 'day',
  days: 'days',
  week: 'week',
  weeks: 'weeks',
  month: 'month',
  months: 'months',
  year: 'year',
  years: 'years',
  period: 'billing period',
};

/** Play supplies ISO-8601 calendar periods; show readable units, never raw codes. */
function billingPeriodText(
  period: string,
  labels: typeof defaultPeriodLabels,
): string {
  const match = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?$/.exec(period);
  if (!match || !match.slice(1).some(Boolean)) {
    return labels.period;
  }
  const units = [
    [labels.year, labels.years],
    [labels.month, labels.months],
    [labels.week, labels.weeks],
    [labels.day, labels.days],
  ];
  return match
    .slice(1)
    .flatMap((value, index) => {
      const count = Number(value);
      return count > 0 ? [`${count} ${units[index][count === 1 ? 0 : 1]}`] : [];
    })
    .join(' ');
}

/** Display every phase of the exact offer sent to Play, including introductory pricing. */
export function offerPresentation(
  product?: ProductSubscription,
  periodLabels = defaultPeriodLabels,
) {
  const offer = product ? selectedOffer(product) : undefined;
  const phases = offer?.pricingPhasesAndroid?.pricingPhaseList ?? [];
  return {
    price: phases.length
      ? phases[phases.length - 1].formattedPrice
      : offer?.displayPrice,
    hasTrial: phases.some(p => Number(p.priceAmountMicros) === 0),
    terms: phases
      .map(
        p =>
          `${p.formattedPrice} / ${billingPeriodText(p.billingPeriod, periodLabels)}${p.billingCycleCount > 0 ? ` × ${p.billingCycleCount}` : ''}`,
      )
      .join(' → '),
  };
}

export async function openSubscriptionManagement(): Promise<void> {
  await Linking.openURL('https://play.google.com/store/account/subscriptions');
}
