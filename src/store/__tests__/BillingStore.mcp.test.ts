/**
 * BillingStore — MCP add-on entitlement.
 *
 * The add-on is NOT Pro-gated: a free user (isPro false) who owns the
 * one-time purchase gets MCP access, and buying it never grants Pro.
 * `react-native-iap` is mocked (jest moduleNameMapper →
 * __mocks__/external/react-native-iap.js); the PatternStore and
 * McpStore singletons are real and reset between tests.
 */
import {Platform} from 'react-native';
import {runInAction} from 'mobx';

import {BillingStore} from '../BillingStore';
import {patternStore} from '../PatternStore';
import {mcpStore} from '../McpStore';
import {MCP_ADDON_SKU} from '../../services/billing/products';
import type {Purchase} from 'react-native-iap';

import * as iapModule from 'react-native-iap';

const iap = iapModule as unknown as Record<string, jest.Mock>;

const addonProduct = {id: MCP_ADDON_SKU, displayPrice: '$9.99'};
const addonPurchase = {
  productId: MCP_ADDON_SKU,
  purchaseState: 'purchased',
  id: 'mcp-1',
} as Purchase;

beforeEach(() => {
  jest.clearAllMocks();
  (Platform as {OS: string}).OS = 'android';
  patternStore.setIsPro(false);
  runInAction(() => {
    mcpStore.hasMcpAddon = false;
  });
  iap.initConnection.mockResolvedValue(true);
  iap.hasActiveSubscriptions.mockResolvedValue(false);
  iap.getAvailablePurchases.mockResolvedValue([]);
  iap.fetchProducts.mockResolvedValue([addonProduct]);
  iap.finishTransaction.mockResolvedValue(true);
});

describe('MCP add-on entitlement', () => {
  test('grants the add-on when Play reports an owned purchase', async () => {
    iap.getAvailablePurchases.mockResolvedValue([addonPurchase]);
    const store = new BillingStore();
    await store.init();
    expect(mcpStore.hasMcpAddon).toBe(true);
    expect(store.mcpAddonProduct?.displayPrice).toBe('$9.99');
  });

  test('a free user who buys the add-on gets MCP WITHOUT Pro', async () => {
    iap.getAvailablePurchases.mockResolvedValue([addonPurchase]);
    const store = new BillingStore();
    await store.init();
    expect(mcpStore.hasMcpAddon).toBe(true);
    expect(patternStore.isPro).toBe(false);
  });

  test('denies the add-on when Play reports no owned purchase', async () => {
    const store = new BillingStore();
    await store.init();
    expect(mcpStore.hasMcpAddon).toBe(false);
  });

  test('revokes a stale persisted add-on on refresh', async () => {
    runInAction(() => {
      mcpStore.hasMcpAddon = true;
    });
    const store = new BillingStore();
    await store.init();
    expect(mcpStore.hasMcpAddon).toBe(false);
  });

  test('purchaseMcpAddon launches the one-time Play flow', async () => {
    const store = new BillingStore();
    await store.init();
    await store.purchaseMcpAddon();
    expect(iap.requestPurchase).toHaveBeenCalledWith({
      request: {google: {skus: [MCP_ADDON_SKU]}},
      type: 'in-app',
    });
  });

  test('purchaseMcpAddon reports product-not-found before the Console product exists', async () => {
    iap.fetchProducts.mockResolvedValue([]);
    const store = new BillingStore();
    await store.init();
    expect(store.mcpAddonProduct).toBeNull();
    await store.purchaseMcpAddon();
    expect(iap.requestPurchase).not.toHaveBeenCalled();
    expect(store.lastError).toContain('product-not-found');
  });

  test('an add-on purchase update refreshes the entitlement', async () => {
    const store = new BillingStore();
    await store.init();
    expect(mcpStore.hasMcpAddon).toBe(false);
    iap.getAvailablePurchases.mockResolvedValue([addonPurchase]);
    const listener = iap.purchaseUpdatedListener.mock.calls[0][0];
    listener(addonPurchase);
    // The store's listener wrapper does not return the inner promise.
    await new Promise<void>(r => setTimeout(r, 0));
    await new Promise<void>(r => setTimeout(r, 0));
    expect(iap.finishTransaction).toHaveBeenCalledWith({
      purchase: addonPurchase,
      isConsumable: false,
    });
    expect(mcpStore.hasMcpAddon).toBe(true);
  });
});
