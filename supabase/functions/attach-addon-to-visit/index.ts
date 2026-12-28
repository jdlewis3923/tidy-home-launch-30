// Tidy — Attach an add-on to the customer's upcoming visit.
//
// Steps:
//   1. Validate add-on key against server-side catalog
//   2. Look up Stripe customer + create draft invoice item
//   3. Add line item to Jobber visit (best-effort; logs error on fail)
//   4. Insert addon_attaches row
//   5. Update profiles.last_addon_attached_at + Brevo attrs (best-effort)
//   6. Trigger ADDON-CONFIRMED Brevo email (best-effort)
//
// Auth: signed-in customer (uses their JWT). They can only attach for themselves.

import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { resyncJobberVisit } from '../_shared/visit-resync.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { sendBrevoEmail as sendViaBrevo } from '../_shared/brevo-send.ts';
import { vendorFetch } from '../_shared/http.ts';
import { stripeSecretKey, stripeModeConflict, stripeSecretKeyForUser } from '../_shared/stripe-mode.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const STRIPE_SECRET_KEY = stripeSecretKey();
const BREVO_API_KEY = Deno.env.get('BREVO_API_KEY');
const ADDON_CONFIRMED_TEMPLATE_ID = 60;

const BodySchema = z.object({
  addon_key: z.string().min(1),
  visit_id: z.string().uuid().optional(),
  jobber_visit_id: z.string().optional(),
  visit_date: z.string().optional(),
  /** Redeem the bundle gift: one free premium add-on per month. Never a discount. */
  redeem_free: z.boolean().optional(),
});

/** Calendar month key used to cap free redemptions, e.g. "2026-09". */
function currentPeriod(): string {
  return new Date().toISOString().slice(0, 7);
}

Deno.serve(async (req) => {
  const pre = handleCors(req);
  if (pre) return pre;
  if (req.method !== 'POST') return jsonResponse({ ok: false, error: 'method not allowed' }, 405);

  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return jsonResponse({ ok: false, error: 'unauthorized' }, 401);

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: auth } },
  });
  const { data: claims, error: claimsErr } = await userClient.auth.getClaims(auth.slice(7));
  if (claimsErr || !claims?.claims?.sub) return jsonResponse({ ok: false, error: 'invalid_jwt' }, 401);
  const userId = claims.claims.sub as string;
  const userEmail = (claims.claims.email as string) ?? '';

  let raw: unknown;
  try { raw = await req.json(); } catch { return jsonResponse({ ok: false, error: 'invalid_json' }, 400); }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return jsonResponse({ ok: false, error: 'validation_failed', details: parsed.error.flatten().fieldErrors }, 400);
  }
  const { addon_key, visit_id, jobber_visit_id, visit_date, redeem_free } = parsed.data;
  if (stripeModeConflict()) return jsonResponse({ok:false,error:'stripe_mode_mismatch'},409);

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const accountKey = await stripeSecretKeyForUser(admin, userId);

  // Look up addon from catalog (single source of truth)
  const { data: addon, error: addonErr } = await admin
    .from('addon_catalog')
    .select('addon_key, display_name, price_cents, services, lookup_key, is_active, is_specialist, gift_eligible, estate_bundle_only, size_prices')
    .eq('addon_key', addon_key)
    .maybeSingle();
  if (addonErr) return jsonResponse({ ok: false, error: 'catalog_fetch_failed', detail: addonErr.message }, 500);
  if (!addon || !addon.is_active) return jsonResponse({ ok: false, error: 'unknown_addon' }, 404);
  if (!addon.lookup_key) {
    return jsonResponse({ ok: false, error: 'addon_missing_lookup_key', detail: 'Run reconcile-addon-catalog' }, 409);
  }
  let addonName = addon.display_name as string;
  let addonPriceDollars = (addon.price_cents as number) / 100;
  let payCents = Math.round(addon.price_cents * 0.4);
  let resolvedVisitId: string | null = null;
  // Deep Clean and the add-ons priced by home size are quoted from the visit's own size.
  const sized = Object.keys((addon.size_prices ?? {}) as Record<string, unknown>).length > 0;
  if (addon_key === 'deep_clean' || addon.estate_bundle_only || sized) {
    if (!visit_id) return jsonResponse({ok:false,error:'choose_upcoming_cleaning_visit'},400);
    const {data:visit} = await admin.from('visits').select('id,user_id,service,size_tier,visit_kind,status').eq('id',visit_id).maybeSingle();
    if (!visit || visit.user_id !== userId || visit.service !== 'cleaning' || !['scheduled','on_the_way'].includes(visit.status)) return jsonResponse({ok:false,error:'not_your_upcoming_cleaning_visit'},403);
    const {data:q,error:qError} = await admin.rpc('deep_clean_catalog_quote',{_addon_key:addon_key,_size:visit.size_tier,_quarterly:visit.visit_kind === 'quarterly_deep_clean'});
    if (qError || !q) return jsonResponse({ok:false,error:qError?.message ?? 'quote_unavailable'},409);
    addonName=q.display_name; addonPriceDollars=q.price_cents/100; addon.price_cents=q.price_cents; addon.lookup_key=q.lookup_key;
    payCents=q.pro_pay_cents; resolvedVisitId=visit.id;
    if(addon_key==='deep_clean') {
      const {error:fitError} = await admin.rpc('deep_clean_capacity_check',{_visit:visit.id,_minutes:q.added_minutes});
      if(fitError) return jsonResponse({ok:false,error:fitError.message},409);
    }
  }
  // One task, one charge: checked before any Stripe item is created (the DB trigger is the backstop).
  if (visit_id && !resolvedVisitId) {
    const {data:own} = await admin.from('visits').select('id,user_id,status').eq('id',visit_id).maybeSingle();
    if (!own || own.user_id !== userId || !['scheduled','on_the_way'].includes(own.status)) return jsonResponse({ok:false,error:'not_your_upcoming_visit'},403);
  }
  {
    const {data:conflict,error:conflictErr} = await admin.rpc('addon_overlap_conflict',{_key:addon_key,_visit:resolvedVisitId ?? visit_id ?? null,_user:userId});
    if (conflictErr) return jsonResponse({ok:false,error:'overlap_check_failed',detail:conflictErr.message},500);
    if (conflict) return jsonResponse({ok:false,error:conflict},409);
  }
  const addonService = (addon.services?.[0] as string | undefined) ?? null;

  // Look up subscription for stripe_customer_id + the monthly gift allowance.
  const { data: sub } = await admin
    .from('subscriptions')
    .select('stripe_customer_id, free_addons_per_month')
    .eq('user_id', userId)
    .maybeSingle();

  // --- Gift path: one free premium add-on per month for bundled plans. -------
  const period = currentPeriod();
  let isFree = false;
  if (redeem_free) {
    // Free add-ons now live in the entitlement ledger (choose_free_addon), which
    // pays the Pro and enforces monthly expiry. This legacy path is closed.
    return jsonResponse({ ok: false, error: 'use_free_addon_picker' }, 409);
  }
  if (false) {
    const allowance = Number(sub?.free_addons_per_month ?? 0);
    if (allowance < 1) {
      return jsonResponse({ ok: false, error: 'no_free_addon_allowance' }, 409);
    }
    if (!addon.gift_eligible) {
      // Only the $55-and-under pool is ever the gift.
      return jsonResponse({ ok: false, error: 'addon_not_gift_eligible' }, 409);
    }
    const { count: usedThisMonth } = await admin
      .from('addon_attaches')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_free', true)
      .eq('free_period', period)
      .is('removed_at', null);
    if ((usedThisMonth ?? 0) >= allowance) {
      return jsonResponse({ ok: false, error: 'free_addon_already_used', period }, 409);
    }
    isFree = true;
  }

  let stripeInvoiceItemId: string | null = null;
  let stripeError: string | null = null;

  if (isFree) {
    // Nothing is charged — no Stripe invoice item at all.
  } else if (accountKey && sub?.stripe_customer_id) {
    try {
      // Integrations reference lookup_key, never a stored price id.
      const lk = await vendorFetch(
        `https://api.stripe.com/v1/prices?active=true&limit=1&lookup_keys[]=${encodeURIComponent(addon.lookup_key as string)}`,
        { headers: { 'Authorization': `Bearer ${accountKey}` } },
      );
      const lkJson = await lk.json();
      const resolvedPriceId = lkJson?.data?.[0]?.id as string | undefined;
      if (!resolvedPriceId) throw new Error(`no active Stripe price for ${addon.lookup_key}`);
      const form = new URLSearchParams({
        customer: sub.stripe_customer_id,
        price: resolvedPriceId,
        description: `${addonName} — add-on for visit ${visit_date ?? ''}`.trim(),
      });
      const resp = await vendorFetch('https://api.stripe.com/v1/invoiceitems', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accountKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          ...(addon_key==='deep_clean' ? {'Idempotency-Key':`deep-clean:${userId}:${resolvedVisitId}:${addon.lookup_key}`} : {}),
        },
        body: form.toString(),
      });
      const json = await resp.json();
      if (!resp.ok) {
        stripeError = (json.error?.message ?? `stripe_${resp.status}`) as string;
      } else {
        stripeInvoiceItemId = json.id as string;
      }
    } catch (err) {
      stripeError = err instanceof Error ? err.message : 'stripe_failed';
    }
  } else if (!sub?.stripe_customer_id) {
    stripeError = 'no_stripe_customer';
  }

  // Insert addon_attaches row regardless of Stripe (so admin can see failures)
  const status = isFree || stripeInvoiceItemId ? 'pending_visit' : 'failed';
  const { data: attachRow, error: insErr } = await admin.from('addon_attaches').insert({
    user_id: userId,
    visit_id: resolvedVisitId ?? visit_id ?? null,
    contractor_pay_cents: payCents,
    jobber_visit_id: jobber_visit_id ?? null,
    stripe_invoice_item_id: stripeInvoiceItemId,
    stripe_addon_price_id: addon.lookup_key,
    addon_key,
    addon_name: addonName,
    addon_price_cents: addon.price_cents,
    service_type: addonService,
    status,
    is_free: isFree,
    free_period: isFree ? period : null,
  }).select('id').single();

  if (insErr) {
    if(addon_key==='deep_clean' && stripeInvoiceItemId && accountKey) {
      const {data:existing}=await admin.from('addon_attaches').select('id').eq('stripe_invoice_item_id',stripeInvoiceItemId).maybeSingle();
      if(existing)return jsonResponse({ok:true,attach_id:existing.id,status:'pending_visit'});
      const reversal=await vendorFetch(`https://api.stripe.com/v1/invoiceitems/${stripeInvoiceItemId}`,{method:'DELETE',headers:{Authorization:`Bearer ${accountKey}`}});
      if(!reversal.ok)await admin.from('admin_alerts').insert({alert_type:'deep_clean_billing_reconcile',level:'critical',category:'operations',title:'Deep Clean billing needs reconciliation',body:'The booking could not be saved and its invoice item could not be removed.',context:{user_id:userId,visit_id:resolvedVisitId,stripe_invoice_item_id:stripeInvoiceItemId}});
    }
    return jsonResponse({ ok: false, error: 'insert_failed', detail: insErr.message }, 500);
  }

  // Best-effort follow-ups (don't fail the request if these fail)
  if (status === 'pending_visit') {
    await admin.from('profiles').update({ last_addon_attached_at: new Date().toISOString() }).eq('user_id', userId);

    // Push the add-on onto the Jobber visit and its Connecteam shift.
    await resyncJobberVisit(jobber_visit_id);


    // Brevo contact attrs + transactional email
    if (BREVO_API_KEY && userEmail) {
      try {
        await vendorFetch(`https://api.brevo.com/v3/contacts/${encodeURIComponent(userEmail)}`, {
          method: 'PUT',
          headers: { 'api-key': BREVO_API_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            attributes: {
              LAST_ADDON_DATE: new Date().toISOString().slice(0, 10),
              LAST_ADDON_TYPE: addonName,
            },
          }),
        });
        // Add-on purchase confirmation receipt — transactional, marketing: false.
        await sendViaBrevo({
          to: [{ email: userEmail }],
          templateId: ADDON_CONFIRMED_TEMPLATE_ID,
          params: {
            addon_name: addonName,
            addon_price: isFree ? 0 : addonPriceDollars,
            visit_date: visit_date ?? '',
          },
          marketing: false,
          label: 'attach-addon-to-visit',
        });
      } catch (err) { console.error('[attach-addon] brevo failed', err); }
    }
  }

  return jsonResponse({
    ok: status === 'pending_visit',
    attach_id: attachRow.id,
    stripe_invoice_item_id: stripeInvoiceItemId,
    stripe_error: isFree ? null : stripeError,
    addon_name: addonName,
    addon_price: isFree ? 0 : addonPriceDollars,
    is_free: isFree,
    free_period: isFree ? period : null,
    status,
  });
});
