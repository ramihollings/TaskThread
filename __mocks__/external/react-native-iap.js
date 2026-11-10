/**
 * Manual mock of `react-native-iap` for jest.
 *
 * The real library is a Nitro native module — it cannot load under jest.
 * billingAdapter.ts is the only production file that imports it, so tests
 * exercise the adapter/store logic against these jest.fn()s. Wired via
 * jest.config.js moduleNameMapper.
 */
const makeSubscription = () => ({remove: jest.fn()});

module.exports = {
  initConnection: jest.fn(),
  endConnection: jest.fn(),
  hasActiveSubscriptions: jest.fn(),
  getActiveSubscriptions: jest.fn(),
  getAvailablePurchases: jest.fn(),
  fetchProducts: jest.fn(),
  requestPurchase: jest.fn(),
  finishTransaction: jest.fn(),
  acknowledgePurchaseAndroid: jest.fn(),
  purchaseUpdatedListener: jest.fn(() => makeSubscription()),
  purchaseErrorListener: jest.fn(() => makeSubscription()),
  ErrorCode: {
    UserCancelled: 'user-cancelled',
  },
};
