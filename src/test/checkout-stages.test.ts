import { describe, expect, it } from 'vitest';
import { checkoutPlanComplete, checkoutDueToday, purchaseNext, purchaseBack, purchaseStage } from '../lib/checkout-stages';
import { defaultState } from '../lib/dashboard-pricing';
const lawn = { ...defaultState, zip: '33156', services: ['lawn' as const], lawnChoice: 'small' as const, frequencies: { lawn: 'monthly' as const } };
describe('consolidated checkout gates', () => {
  it('keeps service, cadence and size required within Plan', () => {
    expect(checkoutPlanComplete(lawn)).toBe(true);
    expect(checkoutPlanComplete({ ...lawn, lawnChoice: null })).toBe(false);
    expect(checkoutPlanComplete({ ...lawn, frequencies: {} })).toBe(false);
    expect(checkoutPlanComplete({ ...lawn, zip: '00000' })).toBe(false);
  });
  it('visits add-ons before details and review, with reversible navigation', () => {
    expect([purchaseNext(1), purchaseNext(5), purchaseNext(4)]).toEqual([5, 4, 6]);
    expect([purchaseBack(6), purchaseBack(4), purchaseBack(5)]).toEqual([4, 5, 1]);
    expect(purchaseStage(6, true)).toBe(4);
  });
  it('shows the real $45 initial lawn payment, not zero', () => {
    expect(checkoutDueToday(lawn)).toBe(45);
    expect(checkoutDueToday({ ...lawn, addOns: ['weed_removal'], addonPrices: { weed_removal: 45 } })).toBe(90);
  });
  it('shows the cleaning-only annual upfront amount with 10% savings', () => {
    expect(checkoutDueToday({ ...defaultState, services: ['cleaning'], frequencies: { cleaning: 'monthly' }, homeSqFt: 1400, bathrooms: '2', billingPeriod: 'yearly' })).toBe(1501.2);
  });
});