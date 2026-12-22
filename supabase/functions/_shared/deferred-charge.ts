// Card timing (owner, Dec 21 2026): the card is saved when the member confirms, and the first
// subscription charge happens only after the first visit is completed. Stripe holds the plan in a
// trial with a saved card; `first-charge-run` ends the trial once the visit qualifies.
// Pure rules only, shared by both checkout builders, the webhook and the hourly runner.

/** Sent by the booking pages that can confirm a card without a charge. Older pages omit it and keep charging at confirm. */
export const CARD_TIMING = 'after_first_visit';
/** The trial outlives the first visit by this long, so Stripe never charges on its own before the visit. */
export const TRIAL_BUFFER_DAYS = 30;
/** While a charge is still waiting, the runner pushes a trial that ends within this many days. */
export const TRIAL_EXTEND_WITHIN_DAYS = 7;
/** Hours after the first completed visit before the charge, the window for a low rating or a redo request. */
export const CHARGE_WAIT_HOURS = 24;
const DAY = 86_400;

/** Trial end in unix seconds. The same value all day, so a retried checkout sends identical parameters. */
export function deferredTrialEnd(firstVisitOn: string | null | undefined, now: Date): number {
  const today = now.toISOString().slice(0, 10);
  const base = firstVisitOn && firstVisitOn.slice(0, 10) > today ? firstVisitOn.slice(0, 10) : today;
  return Math.floor(Date.parse(`${base}T17:00:00Z`) / 1000) + TRIAL_BUFFER_DAYS * DAY;
}
/** True when a waiting trial should be pushed out again. */
export function trialNeedsExtension(trialEnd: number | null | undefined, now: Date): boolean {
  return !!trialEnd && trialEnd - Math.floor(now.getTime() / 1000) < TRIAL_EXTEND_WITHIN_DAYS * DAY;
}

export type DeferredLine = { price: string; quantity?: number; tax_rates?: string[] };
const KEY = 'deferred_items_';
/** Subscription metadata for a deferred first charge: one-time extras and the first-month coupon wait with it. */
export function deferredMetadata(coupon: string | null | undefined, lines: DeferredLine[]): Record<string, string> {
  const out: Record<string, string> = { first_charge_deferred: 'yes' };
  if (coupon) out.deferred_coupon = coupon;
  let chunk = '', n = 0;
  for (const l of lines) {
    const item = [l.price, String(l.quantity ?? 1), ...(l.tax_rates ?? [])].join('*');
    if (chunk && chunk.length + item.length + 1 > 480) { out[`${KEY}${n++}`] = chunk; chunk = ''; }
    chunk = chunk ? `${chunk},${item}` : item;
  }
  if (chunk) out[`${KEY}${n}`] = chunk;
  return out;
}
export function readDeferred(meta: Record<string, string> | null | undefined): { deferred: boolean; coupon: string | null; lines: DeferredLine[] } {
  const m = meta ?? {};
  const lines: DeferredLine[] = [];
  for (let n = 0; m[`${KEY}${n}`]; n++) {
    for (const item of m[`${KEY}${n}`].split(',')) {
      const [price, qty, ...tax] = item.split('*');
      if (price) lines.push({ price, quantity: Number(qty) || 1, ...(tax.length ? { tax_rates: tax } : {}) });
    }
  }
  return { deferred: m.first_charge_deferred === 'yes', coupon: m.deferred_coupon || null, lines };
}

type SubLike = { status: string; metadata?: Record<string, string> | null; default_payment_method?: unknown };
/**
 * A plan may be saved for the member only once money is collected, or, for a deferred first charge,
 * once the card is saved on the subscription. A trial with no card is an unfinished checkout.
 */
export function planConfirmed(sub: SubLike): boolean {
  if (sub.status === 'active') return true;
  if (sub.status !== 'trialing') return false;
  return readDeferred(sub.metadata).deferred ? !!sub.default_payment_method : true;
}

export type ChargeDecision = { action: 'wait' } | { action: 'charge' } | { action: 'hold'; reason: 'low_rating' | 'redo_requested' };
/**
 * When to take the first charge: 24 hours after the first completed visit, unless that visit was
 * rated 3 or lower or a redo was requested within those 24 hours. A held charge waits for the owner's release.
 */
export function firstChargeDecision(v: { completedAt: string | null; rating?: number | null; redoRequestedAt?: string | null; hold?: string | null; now: Date }): ChargeDecision {
  if (!v.completedAt) return { action: 'wait' };
  if (v.hold === 'released') return { action: 'charge' };
  const done = Date.parse(v.completedAt);
  if (v.rating != null && v.rating <= 3) return { action: 'hold', reason: 'low_rating' };
  if (v.redoRequestedAt) {
    const asked = Date.parse(v.redoRequestedAt);
    if (asked >= done && asked - done <= CHARGE_WAIT_HOURS * 3_600_000) return { action: 'hold', reason: 'redo_requested' };
  }
  return v.now.getTime() - done < CHARGE_WAIT_HOURS * 3_600_000 ? { action: 'wait' } : { action: 'charge' };
}
