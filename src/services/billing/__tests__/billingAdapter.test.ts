import {Linking} from 'react-native';
/**
 * Tests for billingAdapter — the thin wrapper over `react-native-iap`.
 *
 * The billing module itself is mocked (jest moduleNameMapper →
 * __mocks__/external/react-native-iap.js); these tests verify that the
 * adapter calls the library correctly and degrades gracefully.
 */
import {
  offerPresentation,
  openSubscriptionManagement,
  connectBilling,
  disconnectBilling,
  refreshProEntitlement,
  getProProduct,
  getProProducts,
  pickOfferToken,
  requestProSubscription,
  acknowledgePurchase,
  onPurchaseUpdated,
  onPurchaseError,
  isProPurchase,
  type ProductSubscription,
  type Purchase,
} from '../billingAdapter';
import {PRO_SUBSCRIPTION_SKU, PRO_YEARLY_SUBSCRIPTION_SKU} from '../products';

import * as iapModule from 'react-native-iap';

// The moduleNameMapper in jest.config.js points 'react-native-iap' at the
// manual mock, so this is the same jest.fn() table the adapter imports.
// (jest.requireMock would return an automock instead — do not use it here.)
const iap = iapModule as unknown as Record<string, jest.Mock>;

const offer = (paymentMode: string | null, token: string | null) => ({
  paymentMode,
  offerTokenAndroid: token,
});

const productWith = (offers: Array<ReturnType<typeof offer>>) =>
  productWithId(PRO_SUBSCRIPTION_SKU, offers);

const productWithId = (id: string, offers: Array<ReturnType<typeof offer>>) =>
  ({
    id,
    subscriptionOffers: offers,
  }) as unknown as ProductSubscription;

const proPurchase = {
  productId: PRO_SUBSCRIPTION_SKU,
  purchaseState: 'purchased',
  id: 'pro-1',
} as Purchase;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('connectBilling', () => {
  test('returns true when initConnection succeeds', async () => {
    iap.initConnection.mockResolvedValue(true);
    await expect(connectBilling()).resolves.toBe(true);
  });

  test('returns false (never throws) when the connection fails', async () => {
    iap.initConnection.mockRejectedValue(new Error('no play store'));
    await expect(connectBilling()).resolves.toBe(false);
  });

  test('returns false when initConnection resolves false', async () => {
    iap.initConnection.mockResolvedValue(false);
    await expect(connectBilling()).resolves.toBe(false);
  });
});

describe('disconnectBilling', () => {
  test('swallows teardown errors', async () => {
    iap.endConnection.mockRejectedValue(new Error('gone'));
    await expect(disconnectBilling()).resolves.toBeUndefined();
  });
});

describe('refreshProEntitlement', () => {
  test('queries the Pro SKUs and returns Play state', async () => {
    iap.getAvailablePurchases.mockResolvedValue([
      {productId: PRO_SUBSCRIPTION_SKU, purchaseState: 'purchased'},
    ]);
    await expect(refreshProEntitlement()).resolves.toBe(true);
    expect(iap.getAvailablePurchases).toHaveBeenCalled();
  });
});

describe('getProProduct', () => {
  test('returns the matching subscription product', async () => {
    const product = productWith([offer('free-trial', 'tok')]);
    iap.fetchProducts.mockResolvedValue([product]);
    await expect(getProProduct()).resolves.toBe(product);
    expect(iap.fetchProducts).toHaveBeenCalledWith({
      skus: [PRO_SUBSCRIPTION_SKU],
      type: 'subs',
    });
  });

  test('returns null when the SKU is not published yet', async () => {
    iap.fetchProducts.mockResolvedValue([]);
    await expect(getProProduct()).resolves.toBeNull();
  });

  test('fetches an explicit SKU when given', async () => {
    const yearly = productWithId(PRO_YEARLY_SUBSCRIPTION_SKU, [
      offer('free-trial', 'tok-y'),
    ]);
    iap.fetchProducts.mockResolvedValue([yearly]);
    await expect(getProProduct(PRO_YEARLY_SUBSCRIPTION_SKU)).resolves.toBe(
      yearly,
    );
    expect(iap.fetchProducts).toHaveBeenCalledWith({
      skus: [PRO_YEARLY_SUBSCRIPTION_SKU],
      type: 'subs',
    });
  });
});

describe('getProProducts', () => {
  test('returns both plans in catalog order', async () => {
    const monthly = productWith([offer('free-trial', 'tok-m')]);
    const yearly = productWithId(PRO_YEARLY_SUBSCRIPTION_SKU, [
      offer('free-trial', 'tok-y'),
    ]);
    // Play may return them in any order; the adapter restores catalog order.
    iap.fetchProducts.mockResolvedValue([yearly, monthly]);
    await expect(getProProducts()).resolves.toEqual([monthly, yearly]);
    expect(iap.fetchProducts).toHaveBeenCalledWith({
      skus: [PRO_SUBSCRIPTION_SKU, PRO_YEARLY_SUBSCRIPTION_SKU],
      type: 'subs',
    });
  });

  test('omits plans that are not published yet', async () => {
    const monthly = productWith([offer('free-trial', 'tok-m')]);
    iap.fetchProducts.mockResolvedValue([monthly]);
    await expect(getProProducts()).resolves.toEqual([monthly]);
  });
});

describe('pickOfferToken', () => {
  test('prefers the free-trial offer token', () => {
    const product = productWith([
      offer(null, 'tok-base'),
      offer('free-trial', 'tok-trial'),
    ]);
    expect(pickOfferToken(product)).toBe('tok-trial');
  });

  test('falls back to the first offer with a token', () => {
    const product = productWith([offer(null, 'tok-base')]);
    expect(pickOfferToken(product)).toBe('tok-base');
  });

  test('returns null when no offers carry a token', () => {
    const product = productWith([offer(null, null)]);
    expect(pickOfferToken(product)).toBeNull();
  });
});

describe('requestProSubscription', () => {
  test('launches Play with the trial offer token', async () => {
    const product = productWith([
      offer(null, 'tok-base'),
      offer('free-trial', 'tok-trial'),
    ]);
    await requestProSubscription(product);
    expect(iap.requestPurchase).toHaveBeenCalledWith({
      request: {
        google: {
          skus: [PRO_SUBSCRIPTION_SKU],
          subscriptionOffers: [
            {sku: PRO_SUBSCRIPTION_SKU, offerToken: 'tok-trial'},
          ],
        },
      },
      type: 'subs',
    });
  });

  test('omits subscriptionOffers when no token exists', async () => {
    const product = productWith([offer(null, null)]);
    await requestProSubscription(product);
    expect(iap.requestPurchase).toHaveBeenCalledWith({
      request: {
        google: {
          skus: [PRO_SUBSCRIPTION_SKU],
        },
      },
      type: 'subs',
    });
  });

  test('purchases the yearly plan when an explicit SKU is given', async () => {
    const yearly = productWithId(PRO_YEARLY_SUBSCRIPTION_SKU, [
      offer('free-trial', 'tok-y'),
    ]);
    await requestProSubscription(yearly, PRO_YEARLY_SUBSCRIPTION_SKU);
    expect(iap.requestPurchase).toHaveBeenCalledWith({
      request: {
        google: {
          skus: [PRO_YEARLY_SUBSCRIPTION_SKU],
          subscriptionOffers: [
            {sku: PRO_YEARLY_SUBSCRIPTION_SKU, offerToken: 'tok-y'},
          ],
        },
      },
      type: 'subs',
    });
  });
});

describe('acknowledgePurchase', () => {
  test('finishes the transaction as a non-consumable', async () => {
    await acknowledgePurchase(proPurchase);
    expect(iap.finishTransaction).toHaveBeenCalledWith({
      purchase: proPurchase,
      isConsumable: false,
    });
  });
});

describe('listeners', () => {
  test('onPurchaseUpdated returns an unsubscribe fn', () => {
    const remove = jest.fn();
    iap.purchaseUpdatedListener.mockReturnValueOnce({remove});
    const listener = jest.fn();
    const unsubscribe = onPurchaseUpdated(listener);
    expect(iap.purchaseUpdatedListener).toHaveBeenCalledWith(listener);
    unsubscribe();
    expect(remove).toHaveBeenCalled();
  });

  test('onPurchaseError returns an unsubscribe fn', () => {
    const remove = jest.fn();
    iap.purchaseErrorListener.mockReturnValueOnce({remove});
    const listener = jest.fn();
    const unsubscribe = onPurchaseError(listener);
    expect(iap.purchaseErrorListener).toHaveBeenCalledWith(listener);
    unsubscribe();
    expect(remove).toHaveBeenCalled();
  });
  test('refreshProEntitlement rejects when native query rejects', async () => {
    iap.getAvailablePurchases.mockRejectedValueOnce(new Error('nitro error'));
    await expect(refreshProEntitlement()).rejects.toThrow('nitro error');
  });

  test('getProProduct and getProProducts return empty fallbacks on error', async () => {
    iap.fetchProducts.mockRejectedValueOnce(new Error('no billing'));
    await expect(getProProduct()).resolves.toBeNull();
    iap.fetchProducts.mockRejectedValueOnce(new Error('no billing'));
    await expect(getProProducts()).resolves.toEqual([]);
  });

  test('listeners return no-op unsubscribe when registration throws', () => {
    iap.purchaseUpdatedListener.mockImplementationOnce(() => {
      throw new Error('nitro unavailable');
    });
    const unsubUpdated = onPurchaseUpdated(jest.fn());
    expect(() => unsubUpdated()).not.toThrow();

    iap.purchaseErrorListener.mockImplementationOnce(() => {
      throw new Error('nitro unavailable');
    });
    const unsubError = onPurchaseError(jest.fn());
    expect(() => unsubError()).not.toThrow();
  });
});

describe('isProPurchase', () => {
  test('matches Pro SKUs only', () => {
    expect(isProPurchase(proPurchase)).toBe(true);
    expect(isProPurchase({productId: 'something_else'} as Purchase)).toBe(
      false,
    );
  });
});

test('pending ownership never grants Pro', async () => {
  iap.getAvailablePurchases.mockResolvedValue([
    {productId: PRO_SUBSCRIPTION_SKU, purchaseState: 'pending'},
  ]);
  await expect(refreshProEntitlement()).resolves.toBe(false);
});

describe('offer disclosure and subscription management', () => {
  test('paid-only offer has no trial and uses its own price phases', () => {
    const product = productWith([
      {
        ...offer(null, 'paid'),
        displayPrice: '$8',
        pricingPhasesAndroid: {
          pricingPhaseList: [
            {
              formattedPrice: '$8',
              priceAmountMicros: '8000000',
              billingPeriod: 'P1M',
              billingCycleCount: 0,
            },
          ],
        },
      } as ReturnType<typeof offer>,
    ]);
    expect(offerPresentation(product)).toEqual({
      price: '$8',
      hasTrial: false,
      terms: '$8 / 1 month',
    });
  });
  test('shows the actual trial duration and recurring price of the selected offer', () => {
    const product = productWith([
      {
        ...offer('free-trial', 'trial'),
        pricingPhasesAndroid: {
          pricingPhaseList: [
            {
              formattedPrice: '$0',
              priceAmountMicros: '0',
              billingPeriod: 'P3D',
              billingCycleCount: 1,
            },
            {
              formattedPrice: '$6',
              priceAmountMicros: '6000000',
              billingPeriod: 'P1M',
              billingCycleCount: 0,
            },
          ],
        },
      } as ReturnType<typeof offer>,
    ]);
    expect(offerPresentation(product)).toEqual({
      price: '$6',
      hasTrial: true,
      terms: '$0 / 3 days × 1 → $6 / 1 month',
    });
  });
  test('opens Google Play subscriptions', async () => {
    await openSubscriptionManagement();
    expect(Linking.openURL).toHaveBeenCalledWith(
      'https://play.google.com/store/account/subscriptions',
    );
  });
});

test('suspended subscriptions are not owned access', async () => {
  iap.getAvailablePurchases.mockResolvedValue([
    {
      productId: PRO_SUBSCRIPTION_SKU,
      purchaseState: 'purchased',
      isSuspendedAndroid: true,
    },
  ]);
  await expect(refreshProEntitlement()).resolves.toBe(false);
});

test('already acknowledged purchases are not finished again', async () => {
  await acknowledgePurchase({
    ...proPurchase,
    isAcknowledgedAndroid: true,
  } as Purchase);
  expect(iap.finishTransaction).not.toHaveBeenCalled();
});
