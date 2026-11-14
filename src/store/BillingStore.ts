/**
 * BillingStore — Play Billing lifecycle + Pro entitlement, server-free.
 *
 * Responsibilities:
 * - connect to Play Billing on app start (`init()` — idempotent, called
 *   from App.tsx);
 * - refresh `PatternStore.isPro` from on-device purchase state
 *   (queryPurchasesAsync under the hood) — this is the *sole writer* of
 *   the entitlement via `patternStore.setIsPro()`;
 * - run the subscribe flow and acknowledge completed purchases;
 * - degrade gracefully when Play Billing is unavailable (dev/sideloaded
 *   builds, no Play Store): status becomes 'unavailable', the paywall
 *   shows an explanatory message, and nothing ever crashes.
 *
 * Also owns the MCP add-on entitlement (`McpStore.hasMcpAddon`, via
 * `mcpStore.setHasMcpAddon()` — this store is its sole writer, same
 * pattern as Pro): the add-on is a one-time purchase, available to
 * ALL users, NOT Pro-gated — a free user who buys it gets MCP access.
 * Entitlement persistence mirrors PatternStore: `hasMcpAddon` itself
 * is the persisted field (mobx-persist-store → AsyncStorage) on
 * McpStore. This store only *corrects* it from Play.
 */
import {makeAutoObservable, runInAction} from 'mobx';

import {patternStore} from './PatternStore';
import {mcpStore} from './McpStore';
import {
  isBillingPlatform,
  connectBilling,
  disconnectBilling,
  getOwnedPurchases,
  getProProduct,
  getProProducts,
  getMcpAddonProduct,
  requestProSubscription,
  requestMcpAddonPurchase,
  acknowledgePurchase,
  onPurchaseUpdated,
  onPurchaseError,
  isProPurchase,
  isMcpAddonPurchase,
  type Product,
  type ProductSubscription,
  type Purchase,
  type PurchaseError,
} from '../services/billing/billingAdapter';
import {
  MCP_ADDON_SKU,
  PRO_SUBSCRIPTION_SKU,
  PRO_SUBSCRIPTION_SKUS,
} from '../services/billing/products';

export type BillingStatus = 'unknown' | 'available' | 'unavailable';

class BillingStore {
  /** Play Billing connection state. 'unknown' until init() runs. */
  status: BillingStatus = 'unknown';

  /** Fetched Pro product (localized price/offers) for the paywall. */
  proProduct: ProductSubscription | null = null;

  /** All fetched Pro plans (monthly + yearly), in catalog order. */
  proProducts: ProductSubscription[] = [];

  /** SKU of the plan currently selected in the paywall. */
  selectedPlanSku: string = PRO_SUBSCRIPTION_SKU;

  /** Fetched MCP add-on product (localized price) for Settings. */
  mcpAddonProduct: Product | null = null;

  /** True while the Play purchase UI is being launched. */
  isPurchasing: boolean = false;

  /** Last non-fatal billing error, surfaced by the paywall. */
  lastError: string | null = null;

  private acknowledged = new Set<string>();
  private reconciliation: Promise<void> | null = null;
  private reconciliationDirty = false;

  private initialized: boolean = false;
  private unsubscribers: Array<() => void> = [];

  constructor() {
    makeAutoObservable(this);
  }

  /** Connect + refresh entitlement. Idempotent; never throws. */
  init = async (): Promise<void> => {
    if (this.initialized) {
      return;
    }
    this.initialized = true;

    if (!isBillingPlatform()) {
      runInAction(() => {
        this.status = 'unavailable';
      });
      return;
    }

    const connected = await connectBilling();
    if (!connected) {
      runInAction(() => {
        this.status = 'unavailable';
      });
      return;
    }

    runInAction(() => {
      this.status = 'available';
    });

    this.unsubscribers.push(
      onPurchaseUpdated(purchase => {
        // handlePurchaseUpdate swallows its own errors; catch to satisfy
        // no-floating-promises.
        this.handlePurchaseUpdate(purchase).catch(error => {
          runInAction(() => {
            this.lastError = String(error);
          });
        });
      }),
      onPurchaseError(error => {
        this.handlePurchaseError(error);
      }),
    );

    await this.refresh();
  };

  /** Re-query Play for active subscriptions and update the entitlement. */
  refresh = async (): Promise<void> => {
    if (this.status !== 'available') {
      return;
    }
    if (this.reconciliation) {
      return this.reconciliation;
    }
    this.reconciliation = this.reconcilePurchaseUpdates();
    try {
      await this.reconciliation;
    } finally {
      this.reconciliation = null;
    }
  };

  private reconcilePurchaseUpdates = async (): Promise<void> => {
    do {
      this.reconciliationDirty = false;
      await this.reconcile();
      // Only a completed purchase can request another pass. Coalesce all
      // events during a pass; init/restore callers merely share its promise.
      // A failed query never schedules an automatic retry.
    } while (this.reconciliationDirty);
  };

  private reconcile = async (): Promise<void> => {
    try {
      const purchases = await getOwnedPurchases();
      // Query success is authoritative; pending and unknown states were filtered.
      patternStore.setIsPro(purchases.some(isProPurchase));
      mcpStore.setHasMcpAddon(purchases.some(isMcpAddonPurchase));
      runInAction(() => {
        this.lastError = null;
      });
      for (const purchase of purchases) {
        if (isProPurchase(purchase) || isMcpAddonPurchase(purchase)) {
          await this.acknowledge(purchase);
        }
      }
      const [products, mcpProduct] = await Promise.all([
        getProProducts(),
        getMcpAddonProduct(),
      ]);
      runInAction(() => {
        this.proProducts = products;
        this.proProduct =
          products.find(p => p.id === PRO_SUBSCRIPTION_SKU) ?? null;
        this.mcpAddonProduct = mcpProduct;
      });
    } catch (error) {
      runInAction(() => {
        this.lastError =
          error instanceof Error ? error.message : 'billing-refresh-failed';
      });
    }
  };

  private acknowledge = async (purchase: Purchase): Promise<void> => {
    if (purchase.purchaseState !== 'purchased') {
      return;
    }
    const key = purchase.purchaseToken ?? purchase.id;
    if (!key) {
      throw new Error('billing-purchase-identity-missing');
    }
    if (this.acknowledged.has(key)) {
      return;
    }
    await acknowledgePurchase(purchase);
    this.acknowledged.add(key);
  };

  /** Select which plan the paywall's subscribe button buys. */
  selectPlan = (sku: string): void => {
    if (!PRO_SUBSCRIPTION_SKUS.includes(sku)) {
      return;
    }
    runInAction(() => {
      this.selectedPlanSku = sku;
    });
  };

  /**
   * Launch the Play subscribe flow for the given plan (defaults to the
   * paywall's selected plan). The outcome arrives via the purchase
   * listeners; this promise only covers launching the UI.
   */
  purchase = async (sku: string = this.selectedPlanSku): Promise<void> => {
    if (this.status !== 'available' || this.isPurchasing) {
      return;
    }
    runInAction(() => {
      this.isPurchasing = true;
      this.lastError = null;
    });
    try {
      const product =
        this.proProducts.find(p => p.id === sku) ?? (await getProProduct(sku));
      if (!product) {
        runInAction(() => {
          this.lastError =
            'product-not-found: Task Thread Pro is not published in Play Console yet';
        });
        return;
      }
      runInAction(() => {
        if (sku === PRO_SUBSCRIPTION_SKU) {
          this.proProduct = product;
        }
      });
      await requestProSubscription(product, sku);
    } catch (error) {
      runInAction(() => {
        this.lastError =
          error instanceof Error ? error.message : 'purchase-failed';
      });
    } finally {
      runInAction(() => {
        this.isPurchasing = false;
      });
    }
  };

  /**
   * Launch the Play purchase flow for the MCP add-on (one-time,
   * $9.99 default). NOT Pro-gated — any user can buy it. The outcome
   * arrives via the purchase listeners; this promise only covers
   * launching the UI.
   */
  purchaseMcpAddon = async (): Promise<void> => {
    if (this.status !== 'available' || this.isPurchasing) {
      return;
    }
    runInAction(() => {
      this.isPurchasing = true;
      this.lastError = null;
    });
    try {
      const product = this.mcpAddonProduct ?? (await getMcpAddonProduct());
      if (!product) {
        runInAction(() => {
          this.lastError =
            'product-not-found: the MCP add-on is not published in Play Console yet';
        });
        return;
      }
      runInAction(() => {
        this.mcpAddonProduct = product;
      });
      await requestMcpAddonPurchase(product, MCP_ADDON_SKU);
    } catch (error) {
      runInAction(() => {
        this.lastError =
          error instanceof Error ? error.message : 'purchase-failed';
      });
    } finally {
      runInAction(() => {
        this.isPurchasing = false;
      });
    }
  };

  /**
   * "Restore purchase" — on Play Billing this is just a re-query of
   * active purchases (there is no separate restore API on Android).
   */
  restore = async (): Promise<void> => {
    await this.refresh();
  };

  /** Release listeners + connection (app shutdown / tests). */
  dispose = (): void => {
    this.unsubscribers.forEach(unsub => {
      try {
        unsub();
      } catch {
        // Best-effort cleanup.
      }
    });
    this.unsubscribers = [];
    this.initialized = false;
    // disconnectBilling swallows its own errors; catch to satisfy
    // no-floating-promises.
    disconnectBilling().catch(() => {});
  };

  private handlePurchaseUpdate = async (purchase: Purchase): Promise<void> => {
    if (!isProPurchase(purchase) && !isMcpAddonPurchase(purchase)) {
      return;
    }
    if (purchase.purchaseState !== 'purchased') {
      return;
    }
    // Re-derive entitlement from Play rather than trusting the event.
    this.reconciliationDirty = true;
    await this.refresh();
  };

  private handlePurchaseError = (error: PurchaseError): void => {
    runInAction(() => {
      // User-cancelled checkouts are not errors worth surfacing.
      this.lastError =
        error.code === 'user-cancelled'
          ? null
          : (error.message ?? 'purchase-failed');
    });
  };
}

export const billingStore = new BillingStore();
export {BillingStore};
