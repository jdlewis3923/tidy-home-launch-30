import '../_shared/http.ts';
import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { CONTRACTOR_SHINE_PAY, type CanonSize } from '../_shared/pricing-canon.ts';

// Metadata-only audit across active AND archived prices, in live and test.
// Never creates prices, changes amounts/activation, or sends notifications.
/** Shine Wash monthly Pro pay = 2 washes. (Retired Shine Complete prices are archived and keep their old metadata.) */
function shineMonthly(p: { maintenanceWash: number; fullDetail: number }) {
  return String(p.maintenanceWash * 2);
}
const SIZE_WORD: Record<string, string> = { sedan: '1', suv: '2', truck: '3' };

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  const auth = await requireServiceOrAdmin(req);
  if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
  const body = await req.json().catch(() => ({}));
  if (body.action === 'verify_scheduler') {
    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !serviceKey) return jsonResponse({ ok: false, error: 'database_not_configured' }, 503);
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const results = [];
    for (const size of [1, 2, 3] as const) for (const cadence of ['monthly', 'biweekly', 'weekly']) for (const kind of ['maintenance_wash', 'full_detail']) {
      const { data, error } = await db.rpc('contractor_visit_pay_cents', { _service: 'detailing', _size: size, _cadence: cadence, _tier: null, _surcharge: false, _visit_kind: kind });
      const expected = (kind === 'full_detail' ? CONTRACTOR_SHINE_PAY[size].fullDetail : CONTRACTOR_SHINE_PAY[size].maintenanceWash) * 100;
      results.push({ size, cadence, kind, pay_cents: data, expected, ok: !error && data === expected, error: error?.message });
    }
    return jsonResponse({ ok: results.every((r) => r.ok), results });
  }
  const mode = body.mode === 'test' ? 'test' : 'live';
  const key = Deno.env.get(mode === 'test' ? 'STRIPE_TEST_SECRET_KEY' : 'STRIPE_SECRET_KEY');
  if (!key) return jsonResponse({ ok: false, mode, error: 'missing_stripe_key' }, 503);
  const apply = body.apply === true;
  const stripe = new Stripe(key, { apiVersion: '2024-12-18.acacia', httpClient: Stripe.createFetchHttpClient() });
  const changed = []; const verified = []; const unresolved = [];
  let scanned = 0;
  try {
    for await (const price of stripe.prices.list({ limit: 100, expand: ['data.product'] })) {
      scanned++;
      const product = price.product as Stripe.Product;
      const md = price.metadata ?? {};
      const combined = { ...(product.metadata ?? {}), ...md };
      const lookup = price.lookup_key ?? '';
      const named = /^car_(wash_plan|detail_once)_(sedan|suv|truck)$/.exec(lookup);
      const keyMatch = named ? [lookup, named[1] === 'wash_plan' ? 'plan' : 'detail', SIZE_WORD[named[2]], undefined] : /^(wash)_([123])(?:_x([12]))?$/.exec(lookup);
      // Retired Shine Complete prices (shine_1..3) are archived: leave their metadata alone.
      if (/^shine_[123]$/.test(lookup)) continue;
      const service = combined.service_type ?? combined.service ?? '';
      const name = product.name ?? '';
      const car = !!keyMatch || /^(detailing|car_care|car_wash)$/.test(service) || /shine wash|car wash|full detail|car care/i.test(name);
      if (!car || lookup.startsWith('addon_') || combined.addon_key) continue;
      const tier = keyMatch?.[2] ?? combined.size_tier ?? combined.size;
      const size = Number(tier);
      const pay = size === 1 || size === 2 || size === 3 ? CONTRACTOR_SHINE_PAY[size as CanonSize] : null;
      if (!pay) {
        const oldPay = Object.fromEntries(Object.entries(md).filter(([k]) => /^(contractor_pay|wash_pay|detail_pay)/.test(k)));
        if (!price.active && Object.keys(oldPay).length) {
          const remove = Object.fromEntries(Object.keys(oldPay).map((k) => [k, '']));
          if (apply) {
            const after = await stripe.prices.update(price.id, { metadata: remove });
            if (after.unit_amount !== price.unit_amount || after.active !== price.active || Object.keys(oldPay).some((k) => after.metadata[k] != null)) throw new Error(`retired_verification_failed:${price.id}`);
          }
          changed.push({ price_id: price.id, lookup_key: lookup, active: false, before: oldPay, after: remove, reason: 'remove_retired_unmapped_pay', applied: apply });
        } else if (price.active && Object.keys(oldPay).length) {
          unresolved.push({ price_id: price.id, lookup_key: lookup, name, reason: 'vehicle_size_not_identified', pay_metadata: oldPay });
        }
        continue;
      }
      const kind = combined.visit_kind ?? combined.visit_type ?? '';
      const plan = keyMatch?.[1] === 'plan' || /shine wash/i.test(name);
      const detail = keyMatch?.[1] === 'detail' || kind === 'full_detail' || /full detail/i.test(name);
      const count = Number(keyMatch?.[3] ?? combined.washes_per_month ?? 1);
      const wanted: Record<string, string> = plan
        ? { wash_pay: String(pay.maintenanceWash), contractor_pay: shineMonthly(pay) }
        : { contractor_pay: String(detail ? pay.fullDetail : pay.maintenanceWash * (count === 2 ? 2 : 1)) };
      // Existing per-job fields must agree; x2 contractor_pay remains monthly total.
      const perJob = detail && !plan ? pay.fullDetail : pay.maintenanceWash;
      for (const field of Object.keys(md)) {
        if (/^contractor_pay/.test(field)) {
          if (plan && (field === 'contractor_pay' || field === 'contractor_pay_month')) continue; // monthly: 2 washes
          wanted[field] = String((!plan && (field === 'contractor_pay' || field === 'contractor_pay_month') ? Number(wanted.contractor_pay) : perJob) * (field.endsWith('_cents') ? 100 : 1));
        }
        if (/^(wash_pay|detail_pay)(?:_cents)?$/.test(field)) wanted[field] = String((field.startsWith('detail') ? pay.fullDetail : pay.maintenanceWash) * (field.endsWith('_cents') ? 100 : 1));
      }
      const before = Object.fromEntries(Object.keys(wanted).map((k) => [k, md[k] ?? null]));
      const needs = Object.entries(wanted).some(([k, v]) => md[k] !== v);
      if (needs) {
        if (apply) {
          const after = await stripe.prices.update(price.id, { metadata: wanted });
          if (after.unit_amount !== price.unit_amount || after.active !== price.active || Object.entries(wanted).some(([k,v]) => after.metadata[k] !== v)) throw new Error(`verification_failed:${price.id}`);
        }
        changed.push({ price_id: price.id, lookup_key: lookup, active: price.active, before, after: wanted, applied: apply });
      } else verified.push({ price_id: price.id, lookup_key: lookup, pay: wanted });
    }
    return jsonResponse({ ok: unresolved.length === 0, mode, apply, scanned, changed, verified, unresolved });
  } catch (error) {
    return jsonResponse({ ok: false, mode, changed, error: error instanceof Error ? error.message : 'pay_audit_failed' }, 500);
  }
});