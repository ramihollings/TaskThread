/**
 * Tests for BillingStore — Play Billing lifecycle wired to the
 * PatternStore entitlement gate.
 *
 * `react-native-iap` is mocked (jest moduleNameMapper →
 * __mocks__/external/react-native-iap.js); the PatternStore singleton is
 * real and reset between tests. Platform.OS is pinned to 'android'
 * except where noted.
 */
import {Platform} from 'react-native';

import {BillingStore} from '../BillingStore';
import {patternStore, type Pattern} from '../PatternStore';
import {
  PRO_SUBSCRIPTION_SKU,
  PRO_YEARLY_SUBSCRIPTION_SKU,
} from '../../services/billing/products';
import type {Purchase} from 'react-native-iap';

import * as iapModule from 'react-native-iap';

// The moduleNameMapper in jest.config.js points 'react-native-iap' at the
// manual mock, so this is the same jest.fn() table the adapter imports.
// (jest.requireMock would return an automock instead — do not use it here.)
const iap = iapModule as unknown as Record<string, jest.Mock>;

const proProduct = {
  id: PRO_SUBSCRIPTION_SKU,
  displayPrice: '$4.99',
  subscriptionOffers: [{paymentMode: 'free-trial', offerTokenAndroid: 'tok'}],
};

const yearlyProduct = {
  id: PRO_YEARLY_SUBSCRIPTION_SKU,
  displayPrice: '$39.99',
  subscriptionOffers: [
    {paymentMode: 'free-trial', offerTokenAndroid: 'tok-yearly'},
  ],
};

const proPattern = {id: 'extract_wisdom', isFree: false} as Pattern;
const freePattern = {id: 'summarize', isFree: true} as Pattern;

const flush = () => new Promise<void>(r => setTimeout(r, 0));

beforeEach(() => {
  jest.clearAllMocks();
  (Platform as {OS: string}).OS = 'android';
  patternStore.setIsPro(false);
  iap.initConnection.mockResolvedValue(true);
  iap.getAvailablePurchases.mockResolvedValue([]);
  iap.fetchProducts.mockResolvedValue([proProduct]);
  iap.finishTransaction.mockResolvedValue(true);
});

describe('init', () => {
  test('grants Pro when Play reports an active subscription', async () => {
    iap.getAvailablePurchases.mockResolvedValue([
      {
        productId: PRO_SUBSCRIPTION_SKU,
        purchaseState: 'purchased',
        id: 'pro-1',
      },
    ]);
    const store = new BillingStore();
    await store.init();
    expect(store.status).toBe('available');
    expect(patternStore.isPro).toBe(true);
    expect(store.proProduct?.displayPrice).toBe('$4.99');
  });

  test('denies Pro when Play reports no active subscription', async () => {
    const store = new BillingStore();
    await store.init();
    expect(store.status).toBe('available');
    expect(patternStore.isPro).toBe(false);
    // Free patterns still run for everyone.
    expect(patternStore.canRun(freePattern)).toBe(true);
    expect(patternStore.canRun(proPattern)).toBe(false);
  });

  test('revokes a stale persisted Pro on refresh', async () => {
    patternStore.setIsPro(true); // stale persisted value
    const store = new BillingStore();
    await store.init();
    expect(patternStore.isPro).toBe(false);
    expect(patternStore.canRun(proPattern)).toBe(false);
  });

  test('degrades gracefully when Play Billing is unreachable', async () => {
    iap.initConnection.mockRejectedValue(new Error('no play store'));
    const store = new BillingStore();
    await expect(store.init()).resolves.toBeUndefined();
    expect(store.status).toBe('unavailable');
    // Entitlement untouched — the paywall explains instead of crashing.
    expect(patternStore.isPro).toBe(false);
    expect(iap.getAvailablePurchases).not.toHaveBeenCalled();
  });

  test('degrades gracefully when initConnection resolves false', async () => {
    iap.initConnection.mockResolvedValue(false);
    const store = new BillingStore();
    await store.init();
    expect(store.status).toBe('unavailable');
  });

  test('is unavailable off Android', async () => {
    (Platform as {OS: string}).OS = 'ios';
    const store = new BillingStore();
    await store.init();
    expect(store.status).toBe('unavailable');
    expect(iap.initConnection).not.toHaveBeenCalled();
  });

  test('init is idempotent', async () => {
    const store = new BillingStore();
    await store.init();
    await store.init();
    expect(iap.initConnection).toHaveBeenCalledTimes(1);
  });
});

describe('purchase flow', () => {
  test('purchase() launches Play with the trial offer', async () => {
    const store = new BillingStore();
    await store.init();
    await store.purchase();
    expect(iap.requestPurchase).toHaveBeenCalledWith({
      request: {
        google: {
          skus: [PRO_SUBSCRIPTION_SKU],
          subscriptionOffers: [{sku: PRO_SUBSCRIPTION_SKU, offerToken: 'tok'}],
        },
      },
      type: 'subs',
    });
    expect(store.isPurchasing).toBe(false);
  });

  test('purchase() surfaces product-not-found when the SKU is unpublished', async () => {
    iap.fetchProducts.mockResolvedValue([]);
    const store = new BillingStore();
    await store.init();
    await store.purchase();
    expect(iap.requestPurchase).not.toHaveBeenCalled();
    expect(store.lastError).toMatch(/product-not-found/);
  });

  test('init() populates both plans when published', async () => {
    iap.fetchProducts.mockResolvedValue([yearlyProduct, proProduct]);
    const store = new BillingStore();
    await store.init();
    expect(store.proProducts.map(p => p.id)).toEqual([
      PRO_SUBSCRIPTION_SKU,
      PRO_YEARLY_SUBSCRIPTION_SKU,
    ]);
    // Monthly stays the default selection and the legacy single product.
    expect(store.selectedPlanSku).toBe(PRO_SUBSCRIPTION_SKU);
    expect(store.proProduct?.id).toBe(PRO_SUBSCRIPTION_SKU);
  });

  test('selectPlan() switches the plan; unknown SKUs are ignored', async () => {
    const store = new BillingStore();
    await store.init();
    store.selectPlan(PRO_YEARLY_SUBSCRIPTION_SKU);
    expect(store.selectedPlanSku).toBe(PRO_YEARLY_SUBSCRIPTION_SKU);
    store.selectPlan('nope');
    expect(store.selectedPlanSku).toBe(PRO_YEARLY_SUBSCRIPTION_SKU);
  });

  test('purchase(yearlySku) launches Play with the yearly plan', async () => {
    iap.fetchProducts.mockResolvedValue([proProduct, yearlyProduct]);
    const store = new BillingStore();
    await store.init();
    await store.purchase(PRO_YEARLY_SUBSCRIPTION_SKU);
    expect(iap.requestPurchase).toHaveBeenCalledWith({
      request: {
        google: {
          skus: [PRO_YEARLY_SUBSCRIPTION_SKU],
          subscriptionOffers: [
            {sku: PRO_YEARLY_SUBSCRIPTION_SKU, offerToken: 'tok-yearly'},
          ],
        },
      },
      type: 'subs',
    });
  });

  test('completed purchase is acknowledged and unlocks Pro patterns', async () => {
    const store = new BillingStore();
    await store.init();
    expect(patternStore.canRun(proPattern)).toBe(false);

    const purchaseListener = iap.purchaseUpdatedListener.mock.calls[0][0] as (
      p: Purchase,
    ) => void;
    iap.getAvailablePurchases.mockResolvedValue([
      {
        productId: PRO_SUBSCRIPTION_SKU,
        purchaseState: 'purchased',
        id: 'pro-1',
      },
    ]);
    purchaseListener({
      productId: PRO_SUBSCRIPTION_SKU,
      purchaseState: 'purchased',
      id: 'pro-1',
    } as Purchase);
    await flush();
    await flush();

    expect(iap.finishTransaction).toHaveBeenCalledWith({
      purchase: {
        productId: PRO_SUBSCRIPTION_SKU,
        purchaseState: 'purchased',
        id: 'pro-1',
      },
      isConsumable: false,
    });
    expect(patternStore.isPro).toBe(true);
    expect(patternStore.canRun(proPattern)).toBe(true);
  });

  test('purchases for other SKUs are ignored', async () => {
    const store = new BillingStore();
    await store.init();
    const purchaseListener = iap.purchaseUpdatedListener.mock.calls[0][0] as (
      p: Purchase,
    ) => void;
    purchaseListener({productId: 'other_sku'} as Purchase);
    await flush();
    expect(iap.finishTransaction).not.toHaveBeenCalled();
    expect(patternStore.isPro).toBe(false);
  });

  test('user-cancelled checkouts do not surface an error', async () => {
    const store = new BillingStore();
    await store.init();
    const errorListener = iap.purchaseErrorListener.mock.calls[0][0] as (e: {
      code: string;
      message?: string;
    }) => void;
    errorListener({code: 'user-cancelled'});
    expect(store.lastError).toBeNull();
  });

  test('real purchase errors are surfaced', async () => {
    const store = new BillingStore();
    await store.init();
    const errorListener = iap.purchaseErrorListener.mock.calls[0][0] as (e: {
      code: string;
      message?: string;
    }) => void;
    errorListener({code: 'network-error', message: 'boom'});
    expect(store.lastError).toBe('boom');
  });
});

describe('refresh / restore', () => {
  test('restore() re-queries Play (Android has no separate restore API)', async () => {
    const store = new BillingStore();
    await store.init();
    iap.getAvailablePurchases.mockResolvedValue([
      {
        productId: PRO_SUBSCRIPTION_SKU,
        purchaseState: 'purchased',
        id: 'pro-1',
      },
    ]);
    await store.restore();
    expect(patternStore.isPro).toBe(true);
  });

  test('refresh() is a no-op when billing is unavailable', async () => {
    iap.initConnection.mockResolvedValue(false);
    const store = new BillingStore();
    await store.init();
    await store.refresh();
    expect(iap.getAvailablePurchases).not.toHaveBeenCalled();
  });
});

describe('ownership reconciliation safety', () => {
  test('failed ownership lookup preserves known Pro and never grants new Pro', async () => {
    const store = new BillingStore();
    await store.init();
    iap.getAvailablePurchases.mockRejectedValue(new Error('offline'));
    await store.restore();
    expect(patternStore.isPro).toBe(false);
    expect(store.lastError).toBe('offline');
    patternStore.setIsPro(true);
    await store.restore();
    expect(patternStore.isPro).toBe(true);
    iap.getAvailablePurchases.mockResolvedValue([]);
    await store.restore();
    expect(patternStore.isPro).toBe(false);
  });

  test('pending event and ownership do not acknowledge or unlock', async () => {
    const store = new BillingStore();
    await store.init();
    const pending = {
      id: 'pending-1',
      productId: PRO_SUBSCRIPTION_SKU,
      purchaseState: 'pending',
    };
    iap.getAvailablePurchases.mockResolvedValue([pending]);
    iap.purchaseUpdatedListener.mock.calls[0][0](pending);
    await store.restore();
    expect(patternStore.isPro).toBe(false);
    expect(iap.finishTransaction).not.toHaveBeenCalled();
  });

  test('failed acknowledgement is visible, retried on restore and then idempotent', async () => {
    const purchase = {
      id: 'retry-1',
      productId: PRO_SUBSCRIPTION_SKU,
      purchaseState: 'purchased',
    };
    iap.getAvailablePurchases.mockResolvedValue([purchase]);
    iap.finishTransaction.mockRejectedValueOnce(new Error('ack offline'));
    const store = new BillingStore();
    await store.init();
    expect(store.lastError).toBe('ack offline');
    await store.restore();
    expect(store.lastError).toBeNull();
    await store.restore();
    expect(iap.finishTransaction).toHaveBeenCalledTimes(2);
  });
});

test('completed event after ownership snapshot schedules one trailing reconciliation', async () => {
  let releaseCatalog!: (products: (typeof proProduct)[]) => void;
  const catalog = new Promise<(typeof proProduct)[]>(resolve => {
    releaseCatalog = resolve;
  });
  iap.fetchProducts.mockReturnValue(catalog);
  const store = new BillingStore();
  const initialization = store.init();
  await flush();
  expect(iap.getAvailablePurchases).toHaveBeenCalledTimes(1);
  expect(patternStore.isPro).toBe(false);
  const purchase = {
    id: 'during-catalog',
    productId: PRO_SUBSCRIPTION_SKU,
    purchaseState: 'purchased',
  };
  iap.getAvailablePurchases.mockResolvedValue([purchase]);
  const listener = iap.purchaseUpdatedListener.mock.calls[0][0];
  listener(purchase);
  listener(purchase);
  const restore = store.restore();
  releaseCatalog([proProduct]);
  await initialization;
  await restore;
  await flush();
  expect(iap.getAvailablePurchases).toHaveBeenCalledTimes(2);
  expect(patternStore.isPro).toBe(true);
  expect(iap.finishTransaction).toHaveBeenCalledTimes(1);
  expect(iap.finishTransaction).toHaveBeenCalledWith({
    purchase,
    isConsumable: false,
  });
});

test('init and restores during reconciliation share one ownership snapshot', async () => {
  let releaseCatalog!: (products: (typeof proProduct)[]) => void;
  iap.fetchProducts.mockReturnValue(
    new Promise<(typeof proProduct)[]>(resolve => {
      releaseCatalog = resolve;
    }),
  );
  const store = new BillingStore();
  const initialization = store.init();
  await flush();
  const restore = store.restore();
  const secondRestore = store.restore();
  await store.init();
  releaseCatalog([proProduct]);
  await Promise.all([initialization, restore, secondRestore]);
  expect(iap.getAvailablePurchases).toHaveBeenCalledTimes(1);
});
