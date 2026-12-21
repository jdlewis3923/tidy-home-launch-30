import '../_shared/http.ts';
// Tidy — Full Detail, anytime: a member orders one one-time full detail for their vehicle.
// Members only (any active paid plan: car care, cleaning or lawn). Never a free gift.
// The card on file is charged now on its own invoice; a paid order becomes its own car job
// (public.schedule_car_detail_jobs on the member-ops tick), paid to the car care Pro per job.
// POST { size: 1|2|3, preferred_date?: 'YYYY-MM-DD' }  ·  GET-like: POST { action: 'status' }
import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { z } from 'https://deno.land/x/zod@v3.23.8/mod.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { stripeModeConflictFor, stripeModeFor, stripeSecretKeyFor } from '../_shared/stripe-mode.ts';
import { CAR_DETAIL_ONCE_LOOKUP_KEYS, CAR_DETAIL_ONCE_PRICES, type CanonSize } from '../_shared/pricing-canon.ts';

const Body = z.object({
  action: z.enum(['order', 'status']).default('order'),
  size: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  preferred_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  if (req.method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: who, error: whoErr } = await admin.auth.getUser(auth.slice(7));
  if (whoErr || !who?.user?.id) return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
  const userId = who.user.id; const email = who.user.email ?? '';

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonResponse({ ok: false, error: 'validation_failed', details: parsed.error.flatten().fieldErrors }, 400);
  const { action, size, preferred_date } = parsed.data;

  const [{ data: sub }, { data: open }, { data: carOpen }] = await Promise.all([
    admin.from('subscriptions').select('id, services, stripe_customer_id, stripe_subscription_id, is_test, is_sample')
      .eq('user_id', userId).eq('status', 'active').not('stripe_subscription_id', 'is', null).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    admin.from('car_detail_orders').select('id, size, price_cents, status, preferred_date, visit_id, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(5),
    admin.rpc('launch_conversion_open', { _scope: 'car' }),
  ]);
  const eligible = !!sub?.stripe_customer_id && !sub.is_sample;
  if (action === 'status') return jsonResponse({ ok: true, eligible, car_open: carOpen === true, prices: CAR_DETAIL_ONCE_PRICES, orders: open ?? [] });

  if (!size) return jsonResponse({ ok: false, error: 'validation_failed', details: { size: ['required'] } }, 400);
  if (!eligible) return jsonResponse({ ok: false, error: 'members_only' }, 403);
  if (carOpen !== true) return jsonResponse({ ok: false, error: 'car_care_not_open' }, 409);
  if ((open ?? []).some((o) => o.status === 'pending' || o.status === 'paid')) return jsonResponse({ ok: false, error: 'order_in_progress' }, 409);
  if (preferred_date && preferred_date < new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)) return jsonResponse({ ok: false, error: 'preferred_date_too_soon' }, 400);

  const mode = stripeModeFor(email);
  if (stripeModeConflictFor(mode)) return jsonResponse({ ok: false, error: 'stripe_mode_mismatch' }, 409);
  const key = stripeSecretKeyFor(mode);
  if (!key) return jsonResponse({ ok: false, error: 'stripe_not_configured' }, 503);

  const lookup = CAR_DETAIL_ONCE_LOOKUP_KEYS[size as CanonSize];
  const { data: row } = await admin.from('stripe_catalog').select('stripe_price_id, stripe_price_id_test, price_cents, active').eq('lookup_key', lookup).maybeSingle();
  const priceId = mode === 'test' ? row?.stripe_price_id_test : row?.stripe_price_id;
  const cents = CAR_DETAIL_ONCE_PRICES[size as CanonSize] * 100;
  if (!row?.active || !priceId || row.price_cents !== cents) return jsonResponse({ ok: false, error: 'price_unavailable' }, 503);

  const { data: order, error: orderErr } = await admin.from('car_detail_orders')
    .insert({ user_id: userId, subscription_id: sub!.id, size, price_cents: cents, preferred_date: preferred_date ?? null, is_test: !!sub!.is_test || mode === 'test' })
    .select('id').single();
  if (orderErr || !order) return jsonResponse({ ok: false, error: 'order_not_saved' }, 500);

  const stripe = new Stripe(key, { apiVersion: '2024-12-18.acacia', httpClient: Stripe.createFetchHttpClient() });
  let invoiceId: string | null = null;
  try {
    const invoice = await stripe.invoices.create({
      customer: sub!.stripe_customer_id as string, auto_advance: false, collection_method: 'charge_automatically',
      pending_invoice_items_behavior: 'exclude', description: 'Full Detail, anytime (one-time)',
      metadata: { kind: 'car_detail_once', car_detail_order_id: order.id, user_id: userId, size: String(size) },
    }, { idempotencyKey: `car-detail-inv-${order.id}` });
    invoiceId = invoice.id;
    await stripe.invoiceItems.create({ customer: sub!.stripe_customer_id as string, invoice: invoice.id, price: priceId }, { idempotencyKey: `car-detail-item-${order.id}` });
    await stripe.invoices.finalizeInvoice(invoice.id);
    const paid = await stripe.invoices.pay(invoice.id);
    if (paid.status !== 'paid') throw new Error(`invoice_${paid.status}`);
    await admin.from('car_detail_orders').update({ status: 'paid', paid_at: new Date().toISOString(), stripe_invoice_id: invoice.id }).eq('id', order.id);
    await admin.rpc('notify_member', {
      _user: userId, _kind: 'car_detail_ordered', _title: 'Your full detail is confirmed',
      _body: 'Your one-time full detail is paid. We will confirm the day with you as soon as your car care Pro is scheduled.', _dedupe: `cd-order-${order.id}`,
    }).then(() => {}, () => {});
    return jsonResponse({ ok: true, order_id: order.id, status: 'paid', amount_cents: cents });
  } catch (error) {
    // Nothing stays owed: void the unpaid invoice and close the order.
    if (invoiceId) await stripe.invoices.voidInvoice(invoiceId).catch(() => stripe.invoices.del(invoiceId as string).catch(() => {}));
    await admin.from('car_detail_orders').update({ status: 'payment_failed', stripe_invoice_id: invoiceId }).eq('id', order.id);
    console.error('[car-detail-order] payment failed', error instanceof Error ? error.message : error);
    return jsonResponse({ ok: false, error: 'payment_failed' }, 402);
  }
});
