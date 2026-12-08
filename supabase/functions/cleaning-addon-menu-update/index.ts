import '../_shared/http.ts';
import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';

// Dec 8 cleaning add-on menu → Stripe, driven by public.addon_catalog and lookup keys.
// Additive: creates missing prices (new add-ons and the larger-home tiers), renames
// products to the catalog name, and attaches lookup keys. It never changes an amount:
// a price whose amount disagrees with the catalog is reported and left alone.
// POST { mode?: 'live' | 'test', apply?: boolean }  (dry run by default)
const SUFFIX: Record<string, string> = { '2': 'size2', '3': 'size3', '4': 'estate', '5': 'estate_plus' };
const LABEL: Record<string, string> = { '2': 'Size 2', '3': 'Size 3', '4': 'Estate', '5': 'Estate Plus' };

Deno.serve(async req => {
  const pre = handleCors(req); if (pre) return pre;
  const auth = await requireServiceOrAdmin(req);
  if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
  const body = await req.json().catch(() => ({}));
  const mode = body.mode === 'test' ? 'test' : 'live';
  const apply = body.apply === true;
  const key = Deno.env.get(mode === 'test' ? 'STRIPE_TEST_SECRET_KEY' : 'STRIPE_SECRET_KEY');
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!key || !url || !serviceKey) return jsonResponse({ ok: false, mode, error: 'configuration_missing' }, 503);
  const stripe = new Stripe(key, { apiVersion: '2024-12-18.acacia', httpClient: Stripe.createFetchHttpClient() });
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const results: Record<string, unknown>[] = [];
  try {
    const balance = await stripe.balance.retrieve();
    if (balance.livemode !== (mode === 'live')) throw new Error('stripe_mode_mismatch');
    const { data: addons, error } = await db.from('addon_catalog')
      .select('addon_key,display_name,price_cents,size_prices,pro_pay_pct,lookup_key,stripe_product_id,stripe_price_id')
      .eq('is_active', true).contains('services', ['cleaning']).neq('addon_key', 'deep_clean').order('sort_order');
    if (error) throw new Error(error.message);
    for (const a of addons ?? []) {
      if (!a.lookup_key) { results.push({ addon_key: a.addon_key, problem: 'lookup_key_missing' }); continue; }
      const pay = (cents: number) => String(Math.round(cents * Number(a.pro_pay_pct) / 100) / 100);
      // Size 1 (or the flat price): the amount customers have already seen.
      let base = (await stripe.prices.list({ lookup_keys: [a.lookup_key], limit: 1 })).data[0];
      if (!base && mode === 'live' && a.stripe_price_id) {
        const saved = await stripe.prices.retrieve(a.stripe_price_id).catch(() => null);
        if (saved && saved.unit_amount === a.price_cents) {
          base = apply ? await stripe.prices.update(saved.id, { lookup_key: a.lookup_key, transfer_lookup_key: true, active: true }) : saved;
          results.push({ addon_key: a.addon_key, lookup_key: a.lookup_key, action: apply ? 'lookup_key_attached' : 'would_attach_lookup_key' });
        }
      }
      if (base && base.unit_amount !== a.price_cents) { results.push({ addon_key: a.addon_key, lookup_key: a.lookup_key, problem: 'amount_mismatch', stripe: base.unit_amount, catalog: a.price_cents }); continue; }
      let product = base ? (typeof base.product === 'string' ? base.product : base.product.id) : (mode === 'live' ? a.stripe_product_id : null);
      if (!product) {
        const found = await stripe.products.search({ query: `metadata['tidy_addon_key']:'${a.addon_key}'`, limit: 1 });
        product = found.data[0]?.id ?? null;
        if (!product && apply) product = (await stripe.products.create({ name: a.display_name, metadata: { tidy_addon_key: a.addon_key } }, { idempotencyKey: `tidy-addon-menu-v1:${mode}:product:${a.addon_key}` })).id;
      }
      if (product && apply) await stripe.products.update(product, { name: a.display_name, metadata: { tidy_addon_key: a.addon_key } });
      if (!base) {
        if (apply && product) base = await stripe.prices.create({ product, currency: 'usd', unit_amount: a.price_cents, lookup_key: a.lookup_key, nickname: a.display_name,
          metadata: { addon_key: a.addon_key, contractor_pay: pay(a.price_cents) } }, { idempotencyKey: `tidy-addon-menu-v1:${mode}:${a.lookup_key}` });
        results.push({ addon_key: a.addon_key, lookup_key: a.lookup_key, amount_cents: a.price_cents, action: apply ? 'created' : 'would_create' });
      } else {
        if (apply && !base.active) base = await stripe.prices.update(base.id, { active: true });
        results.push({ addon_key: a.addon_key, lookup_key: a.lookup_key, amount_cents: a.price_cents, action: 'exists', active: base.active });
      }
      if (apply && mode === 'live' && base && (a.stripe_price_id !== base.id || a.stripe_product_id !== product)) {
        const { error: writeError } = await db.from('addon_catalog').update({ stripe_price_id: base.id, stripe_product_id: product }).eq('addon_key', a.addon_key);
        if (writeError) throw new Error(`catalog_write:${a.addon_key}:${writeError.message}`);
      }
      // Larger homes step up; each tier is its own price on the same product.
      for (const [size, cents] of Object.entries((a.size_prices ?? {}) as Record<string, number>)) {
        if (size === '1') { if (cents !== a.price_cents) results.push({ addon_key: a.addon_key, problem: 'size1_differs_from_shown_price' }); continue; }
        const lookup = `${a.lookup_key}_${SUFFIX[size]}`;
        let tier = (await stripe.prices.list({ lookup_keys: [lookup], limit: 1 })).data[0];
        if (tier && tier.unit_amount !== cents) { results.push({ addon_key: a.addon_key, lookup_key: lookup, problem: 'amount_mismatch', stripe: tier.unit_amount, catalog: cents }); continue; }
        if (!tier && apply && product) tier = await stripe.prices.create({ product, currency: 'usd', unit_amount: cents, lookup_key: lookup, nickname: `${a.display_name} (${LABEL[size]})`,
          metadata: { addon_key: a.addon_key, size, contractor_pay: pay(cents) } }, { idempotencyKey: `tidy-addon-menu-v1:${mode}:${lookup}` });
        else if (tier && apply && !tier.active) tier = await stripe.prices.update(tier.id, { active: true });
        results.push({ addon_key: a.addon_key, lookup_key: lookup, amount_cents: cents, action: tier ? (apply ? 'ready' : 'exists') : 'would_create' });
      }
    }
    const problems = results.filter(r => r.problem);
    return jsonResponse({ ok: problems.length === 0, mode, apply, replaced_prices_archived: 0, results, problems });
  } catch (e) {
    return jsonResponse({ ok: false, mode, apply, results, error: e instanceof Error ? e.message : 'addon_menu_update_failed' }, 500);
  }
});
