import '../_shared/http.ts';
// Tidy — Car care lineup of 21 Dec 2026, in Stripe and stripe_catalog. Service-role / admin only.
// POST { mode?: 'live' | 'test', apply?: boolean }  (default: live, dry run)
//  - Shine Wash (the only car plan): one monthly price per vehicle size, lookup keys car_wash_plan_*.
//  - Full Detail, anytime: one one-time price per vehicle size, lookup keys car_detail_once_*.
//  - Shine Complete (shine_1..3): archived in Stripe (never deleted) and switched off in stripe_catalog.
// Idempotent: an existing price is verified, never recreated; an amount that disagrees is reported, never changed.
// Run live first: the test run only fills stripe_price_id_test on the rows the live run created.
import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import {
  CAR_BUDGET_HOURS, CAR_DETAIL_ONCE_LOOKUP_KEYS, CAR_DETAIL_ONCE_PRICES, CAR_PLAN_CODE, CONTRACTOR_SHINE_PAY,
  RETIRED_CAR_LOOKUP_KEYS, SHINE_MONTHLY, SHINE_WASHES_PER_MONTH, SIZES, lookupKeyFor, type CanonSize,
} from '../_shared/pricing-canon.ts';

const VEHICLE: Record<CanonSize, string> = { 1: 'Sedan / coupe', 2: 'SUV / crossover', 3: 'Truck / 3-row / van' };

type Spec = { key: string; cents: number; recurring: boolean; product: string; description: string; metadata: Record<string, string>; row: Record<string, unknown> };

function specs(): Spec[] {
  const out: Spec[] = [];
  for (const size of SIZES) {
    const pay = CONTRACTOR_SHINE_PAY[size];
    const planKey = lookupKeyFor('detailing', size, 'monthly');
    out.push({
      key: planKey, cents: SHINE_MONTHLY[size] * 100, recurring: true,
      product: `Shine Wash — ${VEHICLE[size]}`,
      description: '2 at-home maintenance hand washes a month, inside and out.',
      metadata: {
        service_type: 'detailing', plan: CAR_PLAN_CODE, size_tier: String(size),
        washes_per_month: String(SHINE_WASHES_PER_MONTH), wash_pay: String(pay.maintenanceWash),
        contractor_pay: String(pay.maintenanceWash * SHINE_WASHES_PER_MONTH),
        budget_hours: String(CAR_BUDGET_HOURS.wash[size] * SHINE_WASHES_PER_MONTH),
        budget_hours_per_wash: String(CAR_BUDGET_HOURS.wash[size]),
      },
      row: {
        service_type: 'detailing', frequency: 'monthly', is_addon: false, addon_name: null, price_cents: SHINE_MONTHLY[size] * 100,
        description: `Shine Wash — ${VEHICLE[size]} — 2 washes a month ($${SHINE_MONTHLY[size]}/mo billed)`, sort_order: 47 + size,
        active: true, per_visit: false, size, unit: 'per_month', quantity_rule: 'always_1', canon_key: planKey, rate_card_version: 1, billing_period: 'monthly',
      },
    });
    const detailKey = CAR_DETAIL_ONCE_LOOKUP_KEYS[size];
    out.push({
      key: detailKey, cents: CAR_DETAIL_ONCE_PRICES[size] * 100, recurring: false,
      product: `Full Detail, anytime — ${VEHICLE[size]}`,
      description: 'One-time full detail for members. Everything in the wash plus carpets, seats, vents and trim, wheel wells and spray wax.',
      metadata: {
        service_type: 'detailing', visit_kind: 'full_detail', size_tier: String(size), gift_eligible: 'false',
        contractor_pay: String(pay.fullDetail), budget_hours: String(CAR_BUDGET_HOURS.detail[size]),
      },
      row: {
        service_type: 'detailing', frequency: null, is_addon: true, addon_name: `carDetailOnce${size}`, price_cents: CAR_DETAIL_ONCE_PRICES[size] * 100,
        description: `Full Detail, anytime — ${VEHICLE[size]} (one-time, members only)`, sort_order: 50 + size,
        active: true, per_visit: false, size, unit: 'one_time', quantity_rule: 'always_1', canon_key: detailKey, rate_card_version: 1, billing_period: 'monthly',
      },
    });
  }
  return out;
}

async function byKey(stripe: Stripe, key: string): Promise<Stripe.Price | null> {
  const r = await stripe.prices.list({ lookup_keys: [key], limit: 1, expand: ['data.product'] });
  return r.data[0] ?? null;
}

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  const auth = await requireServiceOrAdmin(req);
  if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
  const body = await req.json().catch(() => ({}));
  const mode = body?.mode === 'test' ? 'test' : 'live';
  const apply = body?.apply === true;
  const key = Deno.env.get(mode === 'test' ? 'STRIPE_TEST_SECRET_KEY' : 'STRIPE_SECRET_KEY');
  if (!key) return jsonResponse({ ok: false, mode, error: 'missing_stripe_key' }, 503);
  const stripe = new Stripe(key, { apiVersion: '2024-12-18.acacia', httpClient: Stripe.createFetchHttpClient() });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
  const problems: string[] = [];
  const prices: Record<string, unknown>[] = [];
  const retired: Record<string, unknown>[] = [];
  try {
    for (const s of specs()) {
      let price = await byKey(stripe, s.key);
      let created = false;
      if (!price && apply) {
        const product = await stripe.products.create({ name: s.product, description: s.description, metadata: s.metadata });
        price = await stripe.prices.create({
          product: product.id, currency: 'usd', unit_amount: s.cents, lookup_key: s.key, metadata: s.metadata,
          ...(s.recurring ? { recurring: { interval: 'month', interval_count: 1 } } : {}), expand: ['product'],
        });
        created = true;
      }
      if (!price) { problems.push(`${s.key}: not in Stripe`); prices.push({ key: s.key, found: false }); continue; }
      if (price.unit_amount !== s.cents) problems.push(`${s.key}: Stripe ${price.unit_amount} vs list ${s.cents}`);
      if ((price.type === 'recurring') !== s.recurring) problems.push(`${s.key}: Stripe price is ${price.type}`);
      if (s.recurring && price.recurring?.interval !== 'month') problems.push(`${s.key}: interval ${price.recurring?.interval}`);
      const md = price.metadata ?? {};
      const metaOk = Object.entries(s.metadata).every(([k, v]) => md[k] === v);
      if (apply && (!metaOk || !price.active)) price = await stripe.prices.update(price.id, { active: true, metadata: { ...md, ...s.metadata }, expand: ['product'] });
      else if (!metaOk) problems.push(`${s.key}: metadata differs`);
      if (apply && price.unit_amount === s.cents) {
        if (mode === 'live') {
          const { data: have } = await db.from('stripe_catalog').select('id').eq('lookup_key', s.key).maybeSingle();
          const write = have
            ? await db.from('stripe_catalog').update({ ...s.row, stripe_price_id: price.id }).eq('id', have.id)
            : await db.from('stripe_catalog').insert({ ...s.row, lookup_key: s.key, stripe_price_id: price.id });
          if (write.error) problems.push(`${s.key}: catalog ${write.error.message}`);
        } else {
          const { data: updated, error } = await db.from('stripe_catalog').update({ stripe_price_id_test: price.id }).eq('lookup_key', s.key).select('id');
          if (error || !updated?.length) problems.push(`${s.key}: catalog row missing — run live first`);
        }
      }
      prices.push({ key: s.key, price_id_tail: price.id.slice(-6), amount: price.unit_amount, type: price.type, active: price.active, created, contractor_pay: price.metadata?.contractor_pay ?? null, budget_hours: price.metadata?.budget_hours ?? null });
    }
    // Shine Complete: archive, never delete.
    for (const k of RETIRED_CAR_LOOKUP_KEYS) {
      const price = await byKey(stripe, k);
      if (!price) { retired.push({ key: k, found: false }); continue; }
      const was = price.active;
      let productArchived = false;
      if (apply) {
        const product = price.product as Stripe.Product;
        const isDefault = (typeof product.default_price === 'string' ? product.default_price : product.default_price?.id) === price.id;
        // Stripe refuses to archive a product's default price: clear the default first.
        if (isDefault) await stripe.products.update(product.id, { default_price: '' }).catch(() => {});
        if (price.active) {
          try { await stripe.prices.update(price.id, { active: false }); }
          catch (e) { problems.push(`${k}: price not archived (${e instanceof Error ? e.message : 'error'})`); }
        }
        // Archive the product too when nothing else on it is still sold.
        const others = await stripe.prices.list({ product: product.id, active: true, limit: 5 });
        if (product.active && others.data.every((o) => o.id === price.id)) {
          try { await stripe.products.update(product.id, { active: false }); productArchived = true; }
          catch (e) { problems.push(`${k}: product not archived (${e instanceof Error ? e.message : 'error'})`); }
        }
      }
      if (apply && mode === 'live') {
        const { error } = await db.from('stripe_catalog').update({ active: false }).eq('lookup_key', k);
        if (error) problems.push(`${k}: catalog ${error.message}`);
      }
      const now = apply ? (await stripe.prices.retrieve(price.id)).active : was;
      retired.push({ key: k, price_id_tail: price.id.slice(-6), was_active: was, now_active: now, product_archived: productArchived });
    }
    return jsonResponse({ ok: problems.length === 0, mode, apply, prices, retired, problems });
  } catch (error) {
    return jsonResponse({ ok: false, mode, apply, prices, retired, problems, error: error instanceof Error ? error.message : 'lineup_failed' }, 500);
  }
});
