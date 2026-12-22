// Book now (owner, Dec 21 2026): preferred day rechecked on the server, card link 48 hours before a
// confirmed first visit, one reminder at 24 hours, then an owner alert; the card is saved at confirm and
// the first charge comes only after the first completed visit, held for a rating of 3 or lower or a redo within 24 hours.
import { describe, expect, it } from 'vitest';
import { dayOffered, isoWeekday, noDayChosen } from '../../supabase/functions/_shared/booking-day';
import { visitStart, visitStepDue } from '../../supabase/functions/_shared/first-visit-timing';
import { CARD_TIMING, deferredMetadata, deferredTrialEnd, firstChargeDecision, planConfirmed, readDeferred, trialNeedsExtension } from '../../supabase/functions/_shared/deferred-charge';
import { convertSms, convertReminder } from '../../supabase/functions/_shared/reservation-emails';
import { TEXT_SIGN } from '../../supabase/functions/_shared/customer-text-sign';
import { CARD_TIMING as BROWSER_CARD_TIMING } from '@/lib/checkout';
import { bookingStatusLabel, firstChargeHeld, firstChargeLine } from '@/lib/bookingStatus';
import { coveredDayNames } from '@/lib/foundingReserve';

describe('preferred day', () => {
  it('offers exactly the weekdays the coverage lookup returns', () => {
    expect(coveredDayNames([3, 4, 5])).toEqual(['Wednesday', 'Thursday', 'Friday']); // lawn
    expect(coveredDayNames([6])).toEqual(['Saturday']); // car care
    expect(coveredDayNames([1, 2, 3, 4, 5, 6])).toHaveLength(6); // cleaning
    expect(coveredDayNames([])).toEqual([]);
  });
  it('the server refuses a day no Tidy Pro covers and accepts no preference', () => {
    expect(dayOffered('Wednesday', [3, 4, 5])).toBe(true);
    expect(dayOffered('Monday', [3, 4, 5])).toBe(false);
    expect(dayOffered('Saturday', [])).toBe(false);
    expect(dayOffered('Sunday', [1, 2, 3, 4, 5, 6])).toBe(false);
    for (const none of ['No preference', 'Any day', '', null]) { expect(noDayChosen(none)).toBe(true); expect(dayOffered(none, [])).toBe(true); }
    expect(isoWeekday('2027-01-11')).toBe(1);
    expect(isoWeekday('2027-01-16')).toBe(6);
  });
});

describe('card link, reminder and owner alert', () => {
  const r = { status: 'reserved', first_visit_on: '2027-01-13', assigned_window: '9–11 AM' };
  const at = (iso: string) => new Date(iso);
  it('starts a morning visit at 8 AM Eastern and an afternoon one at noon', () => {
    expect(visitStart('2027-01-13', '9–11 AM').toISOString()).toBe('2027-01-13T13:00:00.000Z');
    expect(visitStart('2027-01-13', 'afternoon').toISOString()).toBe('2027-01-13T17:00:00.000Z');
    expect(visitStart('2027-07-14', 'morning').toISOString()).toBe('2027-07-14T12:00:00.000Z'); // daylight time
  });
  it('sends nothing before 48 hours, then the link once', () => {
    expect(visitStepDue(r, [], at('2027-01-11T12:59:00Z'))).toBeNull();
    expect(visitStepDue(r, [], at('2027-01-11T13:00:00Z'))).toBe('invite');
    expect(visitStepDue({ ...r, status: 'invited' }, ['invite'], at('2027-01-11T14:00:00Z'))).toBeNull();
  });
  it('reminds once at 24 hours while the card is unconfirmed, then alerts the owner at 12 hours', () => {
    const invited = { ...r, status: 'invited' };
    expect(visitStepDue(invited, ['invite'], at('2027-01-12T12:59:00Z'))).toBeNull();
    expect(visitStepDue(invited, ['invite'], at('2027-01-12T13:00:00Z'))).toBe('reminder');
    expect(visitStepDue(invited, ['invite', 'reminder'], at('2027-01-12T20:00:00Z'))).toBeNull();
    expect(visitStepDue(invited, ['invite', 'reminder'], at('2027-01-13T01:00:00Z'))).toBe('alert');
    expect(visitStepDue(invited, ['invite', 'reminder', 'alert'], at('2027-01-13T02:00:00Z'))).toBeNull();
  });
  it('sends nothing once the card is confirmed, without a confirmed date, or after the visit starts', () => {
    expect(visitStepDue({ ...r, status: 'converted' }, ['invite'], at('2027-01-12T14:00:00Z'))).toBeNull();
    expect(visitStepDue({ ...r, status: 'canceled' }, [], at('2027-01-12T14:00:00Z'))).toBeNull();
    expect(visitStepDue({ ...r, first_visit_on: null }, [], at('2027-01-12T14:00:00Z'))).toBeNull();
    expect(visitStepDue(r, [], at('2027-01-13T13:00:00Z'))).toBeNull();
  });
  it('a first visit confirmed inside 48 hours gets the link first, never the reminder first', () => {
    expect(visitStepDue(r, [], at('2027-01-12T20:00:00Z'))).toBe('invite');
  });
  it('uses the approved 48-hour text, signed once, and names no public start date', () => {
    const row = { first_name: 'Ana', lang: 'en', first_visit_on: '2027-01-13', assigned_day: 'Wednesday', assigned_window: '9–11 AM' };
    expect(convertSms(row, 'https://jointidy.co/reserve/confirm/abc')).toBe("Hi Ana! Your Tidy visit is Wednesday, January 13, 9–11 AM. Confirm here: https://jointidy.co/reserve/confirm/abc. Nothing is charged until after your visit, and if you don't love your first visit, it's free. Tidy Home Concierge Customer Service");
    for (const lang of ['en', 'es'] as const) {
      const sign = TEXT_SIGN[lang];
      const reminder = convertReminder({ ...row, lang }, 'https://jointidy.co/reserve/confirm/abc').sms;
      expect(reminder.split(sign)).toHaveLength(2);
      expect(reminder.endsWith(sign)).toBe(true);
      expect(convertSms({ ...row, lang }, 'x').split(sign)).toHaveLength(2);
    }
  });
});

describe('card saved at confirm, first charge after the first completed visit', () => {
  const now = new Date('2027-01-14T15:00:00Z');
  const done = '2027-01-13T15:00:00Z';
  it('the booking pages and the server agree on the card-timing flag', () => {
    expect(BROWSER_CARD_TIMING).toBe(CARD_TIMING);
  });
  it('never charges before a completed first visit, then charges 24 hours after it', () => {
    expect(firstChargeDecision({ completedAt: null, now })).toEqual({ action: 'wait' });
    expect(firstChargeDecision({ completedAt: done, now: new Date('2027-01-14T14:59:00Z') })).toEqual({ action: 'wait' });
    expect(firstChargeDecision({ completedAt: done, now })).toEqual({ action: 'charge' });
    expect(firstChargeDecision({ completedAt: done, rating: 4, now })).toEqual({ action: 'charge' });
  });
  it('holds the charge for a rating of 3 or lower', () => {
    for (const rating of [1, 2, 3]) expect(firstChargeDecision({ completedAt: done, rating, now })).toEqual({ action: 'hold', reason: 'low_rating' });
    expect(firstChargeDecision({ completedAt: done, rating: 3, now: new Date('2027-01-13T16:00:00Z') })).toEqual({ action: 'hold', reason: 'low_rating' });
  });
  it('holds the charge for a redo requested within 24 hours, not for a later one', () => {
    expect(firstChargeDecision({ completedAt: done, redoRequestedAt: '2027-01-14T14:00:00Z', now })).toEqual({ action: 'hold', reason: 'redo_requested' });
    expect(firstChargeDecision({ completedAt: done, redoRequestedAt: '2027-01-14T16:00:00Z', now: new Date('2027-01-14T17:00:00Z') })).toEqual({ action: 'charge' });
    expect(firstChargeDecision({ completedAt: done, redoRequestedAt: '2027-01-12T10:00:00Z', now })).toEqual({ action: 'charge' });
  });
  it('charges a held plan only after the owner releases it, and never without a completed visit', () => {
    expect(firstChargeDecision({ completedAt: done, rating: 2, hold: 'low_rating', now })).toEqual({ action: 'hold', reason: 'low_rating' });
    expect(firstChargeDecision({ completedAt: done, rating: 2, hold: 'released', now })).toEqual({ action: 'charge' });
    expect(firstChargeDecision({ completedAt: null, hold: 'released', now })).toEqual({ action: 'wait' });
  });
  it("keeps Stripe's own charge date 30 days past the confirmed visit, the same all day", () => {
    const day = 86_400;
    const visit = Date.parse('2027-01-13T17:00:00Z') / 1000;
    expect(deferredTrialEnd('2027-01-13', new Date('2027-01-05T03:00:00Z'))).toBe(visit + 30 * day);
    expect(deferredTrialEnd('2027-01-13', new Date('2027-01-05T22:00:00Z'))).toBe(visit + 30 * day);
    expect(deferredTrialEnd(null, new Date('2027-01-05T03:00:00Z'))).toBe(Date.parse('2027-01-05T17:00:00Z') / 1000 + 30 * day);
    expect(deferredTrialEnd('2026-12-01', new Date('2027-01-05T03:00:00Z'))).toBe(Date.parse('2027-01-05T17:00:00Z') / 1000 + 30 * day);
    expect(trialNeedsExtension(Date.parse('2027-01-20T00:00:00Z') / 1000, now)).toBe(true);
    expect(trialNeedsExtension(Date.parse('2027-02-20T00:00:00Z') / 1000, now)).toBe(false);
  });
  it('carries first-visit extras and the first-month credit to the first real invoice', () => {
    const lines = [{ price: 'price_a', quantity: 2 }, { price: 'price_b', quantity: 1, tax_rates: ['txr_1'] }];
    const meta = deferredMetadata('coupon_50', lines);
    expect(meta.first_charge_deferred).toBe('yes');
    expect(readDeferred(meta)).toEqual({ deferred: true, coupon: 'coupon_50', lines });
    const many = Array.from({ length: 40 }, (_, i) => ({ price: `price_1QabcdefghijklmnopqrstuvwX${i}`, quantity: 1 }));
    const big = deferredMetadata(null, many);
    expect(Object.values(big).every(v => v.length <= 500)).toBe(true);
    expect(readDeferred(big).lines).toEqual(many);
    expect(readDeferred({})).toEqual({ deferred: false, coupon: null, lines: [] });
  });
  it('saves a plan only once the card is on it', () => {
    const deferred = { first_charge_deferred: 'yes' };
    expect(planConfirmed({ status: 'trialing', metadata: deferred, default_payment_method: null })).toBe(false);
    expect(planConfirmed({ status: 'trialing', metadata: deferred, default_payment_method: 'pm_1' })).toBe(true);
    expect(planConfirmed({ status: 'incomplete', metadata: {}, default_payment_method: 'pm_1' })).toBe(false);
    expect(planConfirmed({ status: 'active', metadata: {} })).toBe(true);
    expect(planConfirmed({ status: 'trialing', metadata: {} })).toBe(true);
  });
});

describe('owner labels', () => {
  it('says Booked and Card confirmed while the stored statuses stay the same', () => {
    expect(bookingStatusLabel('reserved')).toBe('Booked');
    expect(bookingStatusLabel('invited')).toBe('Card link sent');
    expect(bookingStatusLabel('converted')).toBe('Card confirmed');
  });
  it('shows a held first charge and offers its release once', () => {
    const base = { first_charge_deferred: true, card_confirmed_at: '2027-01-12T00:00:00Z', first_charge_at: null, first_charge_hold: null };
    expect(firstChargeLine(base)).toBe('First charge waits for the first completed visit');
    expect(firstChargeHeld(base)).toBe(false);
    expect(firstChargeLine({ ...base, first_charge_hold: 'low_rating' })).toContain('on hold: first visit rated 3 or lower');
    expect(firstChargeHeld({ ...base, first_charge_hold: 'low_rating' })).toBe(true);
    expect(firstChargeHeld({ ...base, first_charge_hold: 'released' })).toBe(false);
    expect(firstChargeLine({ ...base, first_charge_deferred: false })).toBe('');
  });
});

describe('card emails and the Stripe-hosted page (owner, Dec 22 2026)', () => {
  it('the card reminder email carries no "Do you have Tidy?" line', async () => {
    const { tidyEmailShell } = await import('../../supabase/functions/_shared/email-brand');
    for (const lang of ['en', 'es'] as const) {
      const base = { member: true, lang, heading: 'Confirm your Tidy visit', bodyHtml: '<p>x</p>' };
      expect(tidyEmailShell(base)).toMatch(/Do you have Tidy\?|¿Ya tienes Tidy\?/);
      expect(tidyEmailShell({ ...base, noAsk: true })).not.toMatch(/Do you have Tidy\?|¿Ya tienes Tidy\?/);
    }
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('supabase/functions/_shared/first-visit-run.ts', 'utf8')).toMatch(/tidyEmailShell\(\{ member: true, noAsk: true/);
  });

  it('no page sends a customer to a Stripe-hosted checkout, and the server refuses to build one', async () => {
    const { readFileSync } = await import('node:fs');
    for (const f of ['src/lib/checkout.ts', 'src/components/dashboard/steps/StepPayment.tsx']) {
      const src = readFileSync(f, 'utf8');
      expect(src).not.toMatch(/checkout_url|startCheckout\(/);
    }
    const fn = readFileSync('supabase/functions/stripe-create-checkout/index.ts', 'utf8');
    const refusal = fn.indexOf("if (!input.add_to_existing) return jsonResponse({ ok: false, error: 'hosted_checkout_retired' }, 410);");
    expect(refusal).toBeGreaterThan(-1);
    expect(refusal).toBeLessThan(fn.indexOf('checkout.sessions.create'));
  });
});
