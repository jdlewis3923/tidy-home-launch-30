import { describe, expect, it } from 'vitest';
import { memberPathOpen, publicProcessPathOpen } from '@/lib/pageVisibility';
import { billingChargeCents } from '@/lib/billing-summary';

describe('customer process access while the main site is off', () => {
  it('opens the full public Member Guide without opening private routes', () => {
    expect(publicProcessPathOpen('/member-guide')).toBe(true);
    expect(publicProcessPathOpen('/member-guide/private')).toBe(false);
    expect(publicProcessPathOpen('/account')).toBe(false);
  });
  it('allows payment returns to load independently of the site switch', () => {
    expect(publicProcessPathOpen('/checkout/success')).toBe(true);
    expect(publicProcessPathOpen('/checkout/canceled')).toBe(true);
    expect(publicProcessPathOpen('/welcome')).toBe(true);
    expect(publicProcessPathOpen('/admin')).toBe(false);
  });
  it('opens account, billing and help only for a signed-in member', () => {
    for (const path of ['/account', '/billing', '/help', '/dashboard/services']) {
      expect(memberPathOpen(path, true)).toBe(true);
      expect(memberPathOpen(path, false)).toBe(false);
    }
    expect(memberPathOpen('/billing-admin', true)).toBe(false);
  });
});
describe('billing displays the amount due for the actual period', () => {
  it('monthly $189 stays $189, with no price changes', () => {
    expect(billingChargeCents({ billing_period: 'monthly', monthly_total_cents: 18900 })).toBe(18900);
  });
  it('yearly $189 monthly equivalent shows $2,041.20 for the next annual charge', () => {
    expect(billingChargeCents({ billing_period: 'yearly', monthly_total_cents: 18900 })).toBe(204120);
  });
  it('founding yearly fallback uses the locked monthly rate', () => {
    expect(billingChargeCents({ billing_period: 'yearly', monthly_total_cents: 15900 })).toBe(171720);
  });
});