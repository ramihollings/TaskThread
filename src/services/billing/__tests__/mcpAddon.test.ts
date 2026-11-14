/**
 * MCP add-on billing: SKU/price wiring, one-time product fetch +
 * purchase, and entitlement via owned (non-consumable) purchases.
 * The billing module is mocked (jest moduleNameMapper →
 * __mocks__/external/react-native-iap.js).
 */
import {
  getMcpAddonProduct,
  requestMcpAddonPurchase,
  refreshMcpAddonEntitlement,
  isMcpAddonPurchase,
  type Product,
  type Purchase,
} from '../billingAdapter';
import {
  MCP_ADDON_SKU,
  MCP_ADDON_DEFAULT_PRICE_USD,
  MCP_ADDON_PRICE_LABEL,
} from '../products';

import * as iapModule from 'react-native-iap';

const iap = iapModule as unknown as Record<string, jest.Mock>;

const addonProduct = {
  id: MCP_ADDON_SKU,
  displayPrice: '$9.99',
} as unknown as Product;
const addonPurchase = {
  productId: MCP_ADDON_SKU,
  purchaseState: 'purchased',
  id: 'mcp-1',
} as Purchase;
const proPurchase = {productId: 'taskthread_pro_monthly'} as Purchase;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('MCP add-on SKU and price', () => {
  it('uses the taskthread_mcp_addon SKU with a $9.99 one-time default', () => {
    expect(MCP_ADDON_SKU).toBe('taskthread_mcp_addon');
    expect(MCP_ADDON_DEFAULT_PRICE_USD).toBe(9.99);
    expect(MCP_ADDON_PRICE_LABEL).toBe('$9.99 one-time');
  });
});

describe('getMcpAddonProduct', () => {
  it('fetches the in-app product and returns it by SKU', async () => {
    iap.fetchProducts.mockResolvedValue([addonProduct]);
    await expect(getMcpAddonProduct()).resolves.toEqual(addonProduct);
    expect(iap.fetchProducts).toHaveBeenCalledWith({
      skus: [MCP_ADDON_SKU],
      type: 'in-app',
    });
  });

  it('returns null when the product is not published in Play Console yet', async () => {
    iap.fetchProducts.mockResolvedValue([]);
    await expect(getMcpAddonProduct()).resolves.toBeNull();
  });
});

describe('requestMcpAddonPurchase', () => {
  it('launches a one-time in-app purchase (not a subscription)', async () => {
    await requestMcpAddonPurchase(addonProduct);
    expect(iap.requestPurchase).toHaveBeenCalledWith({
      request: {google: {skus: [MCP_ADDON_SKU]}},
      type: 'in-app',
    });
  });
});

describe('refreshMcpAddonEntitlement', () => {
  it('is true when Play reports an owned add-on purchase', async () => {
    iap.getAvailablePurchases.mockResolvedValue([addonPurchase]);
    await expect(refreshMcpAddonEntitlement()).resolves.toBe(true);
  });

  it('is false when Play reports no purchases, or only a Pro subscription', async () => {
    iap.getAvailablePurchases.mockResolvedValue([proPurchase]);
    await expect(refreshMcpAddonEntitlement()).resolves.toBe(false);
    iap.getAvailablePurchases.mockResolvedValue([]);
    await expect(refreshMcpAddonEntitlement()).resolves.toBe(false);
  });

  it('rejects when Play Billing fails', async () => {
    iap.getAvailablePurchases.mockRejectedValue(new Error('no play store'));
    await expect(refreshMcpAddonEntitlement()).rejects.toThrow('no play store');
  });
});

describe('isMcpAddonPurchase', () => {
  it('matches only the add-on SKU, never a Pro purchase', () => {
    expect(isMcpAddonPurchase(addonPurchase)).toBe(true);
    expect(isMcpAddonPurchase(proPurchase)).toBe(false);
  });
});
