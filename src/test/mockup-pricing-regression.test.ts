import { describe, expect, it } from 'vitest';
import { calculatePricing, defaultState } from '@/lib/dashboard-pricing';
import { billingChargeCents } from '@/lib/billing-summary';
describe('mockup presentation retains canonical billing totals', () => {
 it('small monthly lawn remains $45 due at confirmation and $45 ongoing', () => {
  const price=calculatePricing({...defaultState,services:['lawn'],frequencies:{lawn:'monthly'},lawnChoice:'small',zip:'33156'});
  expect(price.firstMonth).toBe(45);expect(price.ongoing).toBe(45);
 });
 it('first-visit add-ons do not increase the recurring lawn bill', () => {
  const price=calculatePricing({...defaultState,services:['lawn'],frequencies:{lawn:'monthly'},lawnChoice:'small',addOns:['mulch'],addonPrices:{mulch:25}});
  expect(price.firstMonth).toBe(70);expect(price.ongoing).toBe(45);
 });
 it('the dashboard displays annual renewal at 12 months less the approved 10%', () => {
  expect(billingChargeCents({billing_period:'yearly',monthly_total_cents:13900})).toBe(150120);
 });
});
