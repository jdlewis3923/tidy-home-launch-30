// Tidy Appreciation Benefits (owner decision 2026-12-27): 10% off recurring membership charges for seniors 55+,
// U.S. veterans and active-duty military. One per member (member_appreciation, primary key user_id).
// Starts month one with no introductory credit; with the $50 founding / partner / referral credit (or an
// owner-approved first-month price correction) it starts month two. Earned referral credits still apply.
// Bundles stay gifts. Pro pay never reads the invoice, so it is untouched.
// Live only when the roadmap switch `appreciation_benefits` is on; isolated agent-test accounts always run it
// (they transact in Stripe TEST mode), so every billing case can be proven before the owner launches it.
// deno-lint-ignore-file no-explicit-any
// Typed loosely so the pure rules can be imported by the site's tests (no Deno URL imports).
type Stripe = any; // eslint-disable-line @typescript-eslint/no-explicit-any
declare namespace Stripe { type Subscription = any; } // eslint-disable-line @typescript-eslint/no-explicit-any
import { isIsolatedTestAccount } from './stripe-mode.ts';

export const APPRECIATION_PERCENT = 10;
export const APPRECIATION_COUPON_ID = 'tidy_appreciation_10';
export const APPRECIATION_SWITCH = 'appreciation_benefits';
export type AppreciationStart = 'month_1' | 'month_2';

/** Pure: where the 10% starts. Null = not applied. */
export function appreciationStart(a: { live: boolean; eligible: boolean; introCredit: boolean }): AppreciationStart | null {
  if (!a.live || !a.eligible) return null;
  return a.introCredit ? 'month_2' : 'month_1';
}

/** Pure: the member's recurring charge with the appreciation discount, in cents (Stripe rounds percent coupons the same way). */
export function appreciationCents(recurringCents: number): number {
  return Math.round(recurringCents * APPRECIATION_PERCENT / 100);
}

export async function appreciationLive(db: any, email: string | null | undefined): Promise<boolean> {
  if (isIsolatedTestAccount(email)) return true;
  const { data, error } = await db.rpc('feature_enabled', { _key: APPRECIATION_SWITCH });
  return !error && data === true;
}

/** Eligible = attested, verified or review_required (an open review never changes a price until it is resolved).
 * not_eligible / revoked end it going forward. A booking's attestation is copied to the member on first checkout. */
export async function appreciationEligible(db: any, userId: string, email?: string | null): Promise<boolean> {
  const { data } = await db.from('member_appreciation').select('status').eq('user_id', userId).maybeSingle();
  if (data) return ['attested', 'verified', 'review_required'].includes(data.status);
  if (!email) return false;
  const { data: res } = await db.from('reservations').select('appreciation_category')
    .eq('email', String(email).toLowerCase()).not('appreciation_category', 'is', null)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!res?.appreciation_category) return false;
  await db.from('member_appreciation').upsert({ user_id: userId, category: res.appreciation_category }, { onConflict: 'user_id', ignoreDuplicates: true });
  return true;
}

/** The one recurring coupon. Created on first use (TEST and LIVE each hold their own). */
export async function ensureAppreciationCoupon(stripe: Stripe): Promise<string> {
  try {
    const c = await stripe.coupons.retrieve(APPRECIATION_COUPON_ID);
    if (c && !(c as any).deleted && c.percent_off === APPRECIATION_PERCENT && c.duration === 'forever') return c.id;
  } catch (_) { /* not created yet */ }
  const c = await stripe.coupons.create({ id: APPRECIATION_COUPON_ID, percent_off: APPRECIATION_PERCENT, duration: 'forever', name: 'Tidy Appreciation (10%)', metadata: { kind: 'appreciation' } });
  return c.id;
}

export async function markApplied(db: any, userId: string, starts: AppreciationStart, applied: boolean) {
  await db.from('member_appreciation').update({ starts, ...(applied ? { stripe_applied_at: new Date().toISOString() } : {}), updated_at: new Date().toISOString() }).eq('user_id', userId);
}

/**
 * After a member's first paid invoice: a subscription waiting for month two gets the 10% from the next invoice.
 * Replacing `discounts` is safe — the introductory coupon is duration "once" and already used by that invoice;
 * earned referral credits are customer-balance credits, not coupons, so they are untouched.
 */
// A $0 first invoice (the $50 credit covering a $45 plan) still counts as month one; the deferred trial's $0 sign-up
// invoice never reaches this (the webhook skips it before), so the 10% starts on the first real month two.
// Only plan invoices move it (a one-time Deep Clean or add-on invoice never does). Safe on duplicate or retried events:
// the subscription's discounts are replaced (never appended) with the one fixed coupon, and the state moves to 'on'.
export const PLAN_INVOICE_REASONS = ['subscription_create', 'subscription_cycle', 'subscription_update'];
export async function appreciationAfterPaid(stripe: Stripe, db: any, sub: Stripe.Subscription, userId: string, billingReason?: string | null): Promise<boolean> {
  if ((sub.metadata as any)?.appreciation !== 'month_2') return false;
  if (billingReason && !PLAN_INVOICE_REASONS.includes(billingReason)) return false;
  const coupon = await ensureAppreciationCoupon(stripe);
  // No idempotency key: the update always sets the same end state, so a retry (or the sweep after a failure) can safely re-apply it.
  await stripe.subscriptions.update(sub.id, { discounts: [{ coupon }], metadata: { appreciation: 'on' } });
  await markApplied(db, userId, 'month_2', true);
  return true;
}

/**
 * A member who confirms eligibility after joining: the 10% starts on the next invoice, or month two if the
 * introductory credit has not been used yet. Returns where it starts, or null if not applied.
 */
export async function applyToExistingPlan(stripe: Stripe, db: any, userId: string): Promise<AppreciationStart | null> {
  const { data: subRow } = await db.from('subscriptions').select('stripe_subscription_id').eq('user_id', userId)
    .in('status', ['active', 'past_due', 'trialing', 'paused']).not('stripe_subscription_id', 'is', null)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!subRow?.stripe_subscription_id) return null;
  const sub = await stripe.subscriptions.retrieve(subRow.stripe_subscription_id);
  const state = (sub.metadata as any)?.appreciation;
  if (state === 'on' || state === 'month_2') return state === 'on' ? 'month_1' : 'month_2';
  const paid = await stripe.invoices.list({ subscription: sub.id, status: 'paid', limit: 10 });
  const hasPaid = paid.data.some((i: any) => (i.amount_paid ?? 0) > 0);
  const md = (sub.metadata ?? {}) as Record<string, string>;
  const introPending = !hasPaid && (((sub as any).discounts ?? []).length > 0 || md.first_charge_coupon || md.founding_credit);
  if (introPending) {
    await stripe.subscriptions.update(sub.id, { metadata: { appreciation: 'month_2' } });
    await markApplied(db, userId, 'month_2', false);
    return 'month_2';
  }
  const coupon = await ensureAppreciationCoupon(stripe);
  await stripe.subscriptions.update(sub.id, { discounts: [{ coupon }], metadata: { appreciation: 'on' } });
  await markApplied(db, userId, 'month_1', true);
  return 'month_1';
}

/**
 * Daily catch-up for a missed or failed webhook: any plan still waiting for month two whose first plan invoice is
 * already paid gets the 10% now — normally weeks before the next renewal invoice is drafted.
 */
export async function appreciationSweep(stripe: Stripe, db: any): Promise<{ checked: number; attached: number }> {
  const { data: rows } = await db.from('member_appreciation').select('user_id').eq('starts', 'month_2').is('stripe_applied_at', null).in('status', ['attested', 'verified', 'review_required']).limit(200);
  let attached = 0;
  for (const r of rows ?? []) {
    const { data: s } = await db.from('subscriptions').select('stripe_subscription_id,is_test').eq('user_id', r.user_id)
      .not('stripe_subscription_id', 'is', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!s?.stripe_subscription_id) continue;
    try {
      const sub = await stripe.subscriptions.retrieve(s.stripe_subscription_id);
      if (sub.livemode === false && !s.is_test) continue;
      const paid = await stripe.invoices.list({ subscription: sub.id, status: 'paid', limit: 5 });
      if (!paid.data.some((i: any) => PLAN_INVOICE_REASONS.includes(i.billing_reason))) continue;
      if (await appreciationAfterPaid(stripe, db, sub, r.user_id)) attached++;
    } catch (_) { /* next run retries */ }
  }
  return { checked: rows?.length ?? 0, attached };
}
