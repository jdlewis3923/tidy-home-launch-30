// Simulated full test month (Dec 2026): every Pro-pay rule Justin set, reconciled to the cent.
import { describe, it, expect } from 'vitest';
import * as R from '../../supabase/functions/_shared/pro-pay-rules';
import { CLEANING_PER_VISIT, PER_VISIT_PRICES } from '../../supabase/functions/_shared/pricing-canon';

describe('simulated month — Pro pay reconciles to the cent', () => {
  it('cleaning and lawn pay 40% of the monthly member price, never varying by cadence', () => {
    for (const s of [1, 2, 3, 4, 5]) expect(R.teamBaseCents('cleaning', s, 'standard')).toBe(Math.round(CLEANING_PER_VISIT[s as 1].monthly * 100 * 0.4 / 100) * 100);
    for (const s of [1, 2, 3]) expect(R.teamBaseCents('lawn', s, 'standard')).toBe(Math.round(PER_VISIT_PRICES.lawn[s as 1].monthly * 0.4) * 100);
  });
  it('car care is flat: wash 22/26/34, detail 100/115/160', () => {
    expect([1, 2, 3].map((s) => R.teamBaseCents('detailing', s, 'maintenance'))).toEqual([2200, 2600, 3400]);
    expect([1, 2, 3].map((s) => R.teamBaseCents('detailing', s, 'full_detail'))).toEqual([10000, 11500, 16000]);
  });
  it('gifted add-ons still pay 40% of member price', () => expect(R.addonCents(4500)).toBe(1800));
  it('Estate first visit is 1.5x, later visits 1x', () => {
    expect(R.teamBaseCents('cleaning', 4, 'standard', true)).toBe(25500);
    expect(R.teamBaseCents('cleaning', 4, 'standard', false)).toBe(17000);
  });
  it('lockout / late cancel / redo pay 50%; second redo inside 60 days pays $0', () => {
    expect(R.outcomeCents(7600, 'lockout')).toBe(3800);
    expect(R.outcomeCents(7600, 'late_cancel')).toBe(3800);
    expect(R.outcomeCents(7600, 'redo')).toBe(3800);
    expect(R.outcomeCents(7600, 'redo', true)).toBe(0);
    expect(R.REDO_WINDOW_DAYS).toBe(60);
  });
  it('a Tier 2 Pro month totals exactly', () => {
    // 4 weekly Size 2 cleanings, 1 gifted fridge ($45), 1 paid oven ($39), 2 Size 2 washes, 1 Size 2 detail,
    // 1 lockout on Size 1 lawn, 1 first Estate visit.
    const visits = 4 * 7600 + 2 * 2600 + 11500 + R.outcomeCents(1800, 'lockout') + R.teamBaseCents('cleaning', 4, 'standard', true);
    const addons = R.addonCents(4500) + R.addonCents(3900);
    const tier2 = R.tier2UpliftCents(visits + addons);
    const review = R.REVIEW_BONUS_CENTS; // once per member
    const insurance = R.INSURANCE_MONTHLY_CENTS;
    expect(visits).toBe(73500);
    expect(addons).toBe(3360);
    expect(tier2).toBe(7686);
    expect(visits + addons + tier2 + review + insurance).toBe(92046);
    expect(R.insuranceMonths(new Date('2026-12-02T15:00:00Z'))).toEqual(['2026-12', '2027-01', '2027-02']);
    expect(R.tier2Qualifies(50, 4.8, 60)).toBe(true);
    expect(R.tier2Qualifies(49, 5, 90)).toBe(false);
  });
  it('$25 review bonus once per member, only 5 stars naming the Pro', () => {
    expect(R.reviewDecision(5, 'exact', 'exact', false)).toBe('auto');
    expect(R.reviewDecision(5, 'exact', 'exact', true)).toBe('ineligible');
    expect(R.reviewDecision(4, 'exact', 'exact', false)).toBe('ineligible');
  });
  it('pay is statemented on the following Friday', () => {
    expect(R.payWeek(new Date('2026-12-21T15:00:00Z'))).toMatchObject({ week_start: '2026-12-21', payout_friday: '2027-01-01' });
  });
  it('team visits split exactly', () => expect(R.splitTeam(25500, 2)).toEqual([12750, 12750]));
});
