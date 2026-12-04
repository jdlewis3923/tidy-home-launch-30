import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { stripeSecretKeyForUser } from './stripe-mode.ts';
import { savePlanLines, type PlanLine } from './plan-lines.ts';
import { resyncSubscription } from './subscription-resync.ts';
import { visitsPerMonthFor, type CanonCadence } from './pricing-canon.ts';

/** Only call with a server-verified proposal/consent, never a browser-supplied price. */
export async function applyMemberSize(db: any, sub: any, service: string, size: number, lookupKey: string, operationId: string, opts: { skipConnecteam?: boolean } = {}) {
  const key = await stripeSecretKeyForUser(db, sub.user_id);
  if (!key || !sub.stripe_subscription_id) throw new Error('billing_not_configured');
  const stripe = new Stripe(key, { apiVersion: '2024-12-18.acacia', httpClient: Stripe.createFetchHttpClient() });
  const current = await stripe.subscriptions.retrieve(sub.stripe_subscription_id);
  const lines: PlanLine[] = Array.isArray(sub.plan_lines) ? sub.plan_lines : [];
  const old = lines.find(l => l.service === service);
  if (!old) throw new Error('service_not_on_plan');
  const item = current.items.data.find(i => i.price.id === old.stripe_price_id || i.price.lookup_key === old.lookup_key);
  if (!item) throw new Error('billing_item_missing');
  const prices = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  const price = prices.data[0]; if (!price) throw new Error('verified_price_missing');
  const yearly = price.recurring?.interval === 'year';
  const monthly = yearly ? Math.round((price.unit_amount ?? 0) / 10.8) : price.unit_amount ?? 0;
  const vpm = service === 'detailing' ? old.visits_per_month : visitsPerMonthFor(service as 'cleaning' | 'lawn', old.cadence as CanonCadence);
  const next = lines.map(l => l.service === service ? { ...l, size_tier: size, lookup_key: lookupKey, stripe_price_id: price.id, monthly_cents: monthly, per_visit_cents: Math.round(monthly / vpm), visits_per_month: vpm } : l);
  const snapshotId = await savePlanLines(db, { userId: sub.user_id, lines: next, source: 'member-size-change', snapshotId: operationId });
  if (!snapshotId) throw new Error('snapshot_write_failed');
  const sizes = { ...sub.sizes_json, [service]: size };
  await stripe.subscriptions.update(current.id, {
    items: [{ id: item.id, price: price.id }], proration_behavior: 'none',
    metadata: { ...current.metadata, plan_lines_id: snapshotId, sizes_json: JSON.stringify(sizes), services_json: JSON.stringify(next.map(l => ({ service: l.service, size: l.size_tier, frequency: l.cadence }))) },
  }, { idempotencyKey: `size:${operationId}` });
  const { error } = await db.from('subscriptions').update({ plan_lines: next, sizes_json: sizes, monthly_total_cents: next.reduce((s,l) => s+l.monthly_cents,0) }).eq('id',sub.id);
  if (error) throw error;
  await resyncSubscription(sub.id, sub.is_test === true, sub.is_test === true && opts.skipConnecteam === true);
  return { snapshot_id: snapshotId, price_id: price.id, monthly_cents: monthly, proration: 'none' };
}