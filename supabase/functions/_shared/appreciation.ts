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
  const subId = await memberSubscriptionId(db, userId);
  if (!subId) return null;
  const sub = await stripe.subscriptions.retrieve(subId);
  const state = (sub.metadata as any)?.appreciation;
  if (state === 'on' || state === 'month_2') return state === 'on' ? 'month_1' : 'month_2';
  const start = await applyToSubscription(stripe, sub);
  await markApplied(db, userId, start, start === 'month_1');
  return start;
}

async function memberSubscriptionId(db: any, userId: string): Promise<string | null> {
  const { data: subRow } = await db.from('subscriptions').select('stripe_subscription_id').eq('user_id', userId)
    .in('status', ['active', 'past_due', 'trialing', 'paused']).not('stripe_subscription_id', 'is', null)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  return subRow?.stripe_subscription_id ?? null;
}

/** Puts the 10% on one subscription (also used to restore a benefit): the next invoice, or month two if the intro credit is unused. */
export async function applyToSubscription(stripe: Stripe, sub: Stripe.Subscription): Promise<AppreciationStart> {
  const paid = await stripe.invoices.list({ subscription: sub.id, status: 'paid', limit: 10 });
  const hasPaid = paid.data.some((i: any) => (i.amount_paid ?? 0) > 0);
  const md = (sub.metadata ?? {}) as Record<string, string>;
  const introPending = !hasPaid && (((sub as any).discounts ?? []).length > 0 || md.first_charge_coupon || md.founding_credit);
  if (introPending) {
    await stripe.subscriptions.update(sub.id, { metadata: { appreciation: 'month_2' } });
    return 'month_2';
  }
  const coupon = await ensureAppreciationCoupon(stripe);
  await stripe.subscriptions.update(sub.id, { discounts: [{ coupon }], metadata: { appreciation: 'on' } });
  return 'month_1';
}

/**
 * Ends the 10% on one subscription from its next invoice (never retroactive). Keeps every other discount;
 * a plan still waiting for month two simply stops waiting. Safe to repeat.
 */
export async function endOnSubscription(stripe: Stripe, subId: string): Promise<'removed' | 'cancelled_month_2' | 'none'> {
  const sub: any = await stripe.subscriptions.retrieve(subId, { expand: ['discounts'] });
  const state = sub.metadata?.appreciation;
  const all: any[] = sub.discounts ?? [];
  const keep = all.filter((d: any) => typeof d === 'string' || d?.coupon?.id !== APPRECIATION_COUPON_ID);
  const had = keep.length !== all.length;
  if (!had && state !== 'on' && state !== 'month_2') return 'none';
  await stripe.subscriptions.update(subId, {
    ...(had ? { discounts: keep.length ? keep.map((d: any) => ({ discount: typeof d === 'string' ? d : d.id })) : '' as any } : {}),
    metadata: { appreciation: 'off' },
  });
  return had || state === 'on' ? 'removed' : 'cancelled_month_2';
}

/**
 * What billing should do for a member's appreciation record right now. Pure.
 * An open review never changes billing. A not-eligible / removed decision ends the 10% only after its notice date.
 * A benefit restored after removal is re-applied.
 */
export function appreciationBillingAction(row: { status: string; end_due_at?: string | null; stripe_removed_at?: string | null }, now = new Date()): 'keep' | 'wait' | 'end' | 'restore' {
  if (['attested', 'verified', 'review_required'].includes(row.status)) return row.stripe_removed_at ? 'restore' : 'keep';
  if (row.stripe_removed_at) return 'keep';
  if (!row.end_due_at || new Date(row.end_due_at) > now) return 'wait';
  return 'end';
}

/** Daily: end benefits whose notice period has passed; re-apply benefits restored after removal. */
export async function appreciationStatusSweep(stripe: Stripe, db: any): Promise<{ ended: number; restored: number }> {
  const { data: rows } = await db.from('member_appreciation').select('user_id,status,end_due_at,stripe_removed_at')
    .or('stripe_removed_at.not.is.null,end_due_at.not.is.null').limit(200);
  let ended = 0, restored = 0;
  for (const r of rows ?? []) {
    const action = appreciationBillingAction(r);
    if (action !== 'end' && action !== 'restore') continue;
    try {
      const subId = await memberSubscriptionId(db, r.user_id);
      if (action === 'end') {
        if (subId) await endOnSubscription(stripe, subId);
        await db.from('member_appreciation').update({ stripe_removed_at: new Date().toISOString(), stripe_applied_at: null, updated_at: new Date().toISOString() }).eq('user_id', r.user_id);
        ended++;
      } else {
        let start: AppreciationStart | null = null;
        if (subId) start = await applyToSubscription(stripe, await stripe.subscriptions.retrieve(subId));
        await db.from('member_appreciation').update({ stripe_removed_at: null, end_due_at: null, ...(start ? { starts: start, stripe_applied_at: start === 'month_1' ? new Date().toISOString() : null } : {}), updated_at: new Date().toISOString() }).eq('user_id', r.user_id);
        restored++;
      }
    } catch (_) { /* next run retries */ }
  }
  return { ended, restored };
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
