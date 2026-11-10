/**
 * Mock BillingStore for jest (wired into the global `../src/store` mock in
 * jest/setup.ts).
 *
 * Defaults to a healthy, available billing state so component tests render
 * the subscribe UI; tests can flip `status` to 'unavailable' to exercise
 * the graceful-degradation path.
 */
import type {BillingStatus} from '../../src/store/BillingStore';
import type {ProductSubscription} from '../../src/services/billing/billingAdapter';
import {PRO_SUBSCRIPTION_SKU} from '../../src/services/billing/products';

class MockBillingStore {
  status: BillingStatus = 'available';
  proProduct: null = null;
  proProducts: ProductSubscription[] = [];
  selectedPlanSku: string = PRO_SUBSCRIPTION_SKU;
  isPurchasing: boolean = false;
  lastError: string | null = null;

  init = jest.fn(async (): Promise<void> => {});
  refresh = jest.fn(async (): Promise<void> => {});
  purchase = jest.fn(async (): Promise<void> => {});
  restore = jest.fn(async (): Promise<void> => {});
  selectPlan = jest.fn((sku: string): void => {
    this.selectedPlanSku = sku;
  });
  dispose = jest.fn((): void => {});
}

export const mockBillingStore = new MockBillingStore();
