import '../_shared/http.ts';
// Public, read-only: monthly plan prices for /founding.
// Answers immediately from the saved price list (memo → stripe_catalog) and refreshes from Stripe
// in the background. Only a cold start with an empty saved list waits for Stripe.
// Never returns a zero or blank price: a key with no amount is simply omitted.
import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { ALL_RECURRING_LOOKUP_KEYS } from '../_shared/pricing-canon.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
let memo: { at: number; prices: Record<string, number> } | null = null;
let refreshing: Promise<void> | null = null;
const FRESH_MS = 10 * 60_000;

async function fromStripe(): Promise<Record<string, number>> {
  const key = Deno.env.get('STRIPE_SECRET_KEY');
  if (!key) throw new Error('stripe key missing');
  const stripe = new Stripe(key, { apiVersion: '2024-06-20' });
  const batches: string[][] = [];
  for (let i = 0; i < ALL_RECURRING_LOOKUP_KEYS.length; i += 10) batches.push(ALL_RECURRING_LOOKUP_KEYS.slice(i, i + 10));
  const out: Record<string, number> = {};
  const lists = await Promise.all(batches.map((b) => stripe.prices.list({ lookup_keys: b, active: true, limit: 10 })));
  for (const r of lists) for (const p of r.data) if (p.lookup_key && p.unit_amount && p.unit_amount > 0) out[p.lookup_key] = p.unit_amount;
  if (Object.keys(out).length < ALL_RECURRING_LOOKUP_KEYS.length) throw new Error(`stripe returned ${Object.keys(out).length}/${ALL_RECURRING_LOOKUP_KEYS.length} prices`);
  return out;
}

async function fromSaved(): Promise<Record<string, number>> {
  const { data, error } = await admin.from('stripe_catalog').select('lookup_key, price_cents').in('lookup_key', ALL_RECURRING_LOOKUP_KEYS).gt('price_cents', 0);
  if (error) throw new Error(`saved list: ${error.message}`);
  const prices: Record<string, number> = {};
  for (const r of data ?? []) if (r.lookup_key) prices[r.lookup_key] = r.price_cents;
  return prices;
}

function refresh(): Promise<void> {
  if (refreshing) return refreshing;
  const t0 = Date.now();
  refreshing = fromStripe().then((prices) => { memo = { at: Date.now(), prices }; }).catch(async (e) => {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('[founding-prices] background stripe refresh failed', msg);
    await admin.from('integration_logs').insert({ source: 'stripe', event: 'founding_prices.stripe_refresh_failed', status: 'error', error_message: msg, detail: { ms: Date.now() - t0 } }).then(() => {}, () => {});
  }).finally(() => { refreshing = null; });
  return refreshing;
}

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  const t0 = Date.now();
  if (memo && Date.now() - memo.at < FRESH_MS) return jsonResponse({ ok: true, source: 'memo', prices: memo.prices, ms: Date.now() - t0 });
  let prices: Record<string, number> = {};
  let source = 'saved';
  try { prices = await fromSaved(); } catch (e) { console.error('[founding-prices]', e instanceof Error ? e.message : e); }
  if (memo) { prices = { ...prices, ...memo.prices }; source = 'memo_stale'; }
  const bg = refresh();
  if (Object.keys(prices).length === 0) {
    await bg; // cold start with nothing saved: wait for Stripe once
    if (memo) { prices = memo.prices; source = 'stripe'; }
  } else {
    // deno-lint-ignore no-explicit-any
    (globalThis as any).EdgeRuntime?.waitUntil?.(bg);
  }
  return jsonResponse({ ok: Object.keys(prices).length > 0, source, prices, ms: Date.now() - t0 });
});
