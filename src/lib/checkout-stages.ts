import { type ConfigState, sizeFor, VALID_ZIPS, calculatePricing } from './dashboard-pricing';
export function checkoutPlanComplete(state: ConfigState) {
  return VALID_ZIPS.includes(state.zip) && state.services.length > 0 && state.services.every(s =>
    !!state.frequencies[s] && !!sizeFor(state, s)) &&
    (!state.services.includes('cleaning') || (state.homeSqFt ?? 0) > 0);
}
export const PURCHASE_ORDER = [0, 1, 5, 4, 6] as const;
export function purchaseNext(step: number) { return step === 0 ? 1 : step === 1 ? 5 : step === 5 ? 4 : 6; }
export function purchaseBack(step: number) { return step === 6 ? 4 : step === 4 ? 5 : step === 5 ? 1 : 0; }
export function purchaseStage(step: number, paymentReady = false) { return paymentReady ? 4 : step === 5 ? 1 : step === 4 ? 2 : step === 6 ? 3 : 0; }
export function checkoutDueToday(state: ConfigState) {
  const pricing = calculatePricing(state);
  return state.billingPeriod === 'yearly' ? Math.round(pricing.ongoing * 12 * .9 * 100) / 100 : pricing.firstMonth;
}