// Tidy — Stripe Webhook Handler (full lifecycle + dunning)
//
// Verifies Stripe signature using STRIPE_WEBHOOK_SECRET, then enforces
// idempotency through public.stripe_events (unique on stripe_event_id).
// All DB writes use service role.
//
// Failed persistence returns 500 so Stripe retries; unfinished event rows and
// send-time ledgers allow recovery without duplicate notifications.
//
// Event coverage:
//   checkout.session.completed         → seed subscription + visits (legacy redirect Checkout)
//   customer.subscription.created      → seed subscription + visits (embedded Payment Element flow)
//   customer.subscription.updated      → status, pause_collection, cancel_at_period_end
//   customer.subscription.deleted      → mark canceled
//   invoice.paid                       → record invoice, push next_billing_date, capture card
//   invoice.payment_failed             → dunning ladder (1st/2nd → recovery, 3rd → mark uncollectible + pause)
//   invoice.payment_action_required    → SCA notice via Zap
//   payment_method.attached            → card details refresh + auto-unpause if paused
//
// Dunning thresholds keyed off invoice.attempt_count (1-indexed).

import { renderV3 } from '../_shared/email-v3-kinds.ts';
import { appreciationAfterPaid } from '../_shared/appreciation.ts';
import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { resolveStripeSubscriptionId } from '../_shared/resolve-stripe-subscription-id.ts';
import { resolveStripeCurrentPeriodEnd, resolveStripeCurrentPeriodStart } from '../_shared/resolve-stripe-current-period-end.ts';
import { loadPlanLines } from '../_shared/plan-lines.ts';
import { stripeSecretKey, stripeSecretKeyFor, isIsolatedTestAccount } from '../_shared/stripe-mode.ts';
import { vendorFetch } from '../_shared/http.ts';
import { groupsFor, scopeEmailHtml } from '../_shared/scope.ts';
import { sendBrevoEmail } from '../_shared/brevo-send.ts';
import { tidyEmailShell } from '../_shared/email-brand.ts';
import { writeAlert } from '../_shared/alerts.ts';
import { MEMBER_GUIDE, MEMBER_GUIDE_INTRO } from '../_shared/member-guide.ts';
import { persistPaidInvoice, ownerRefundCandidate } from '../_shared/paid-invoice.ts';
import { decideFirstCredit, decideMonthlyCredit } from '../_shared/referral-rewards.ts';
import { applyMemberCredit } from '../_shared/member-credits.ts';
import { confirmationPhone } from '../_shared/customer-confirmation.ts';
import { webhookSigningSecrets, verifyWebhookWithSecrets, signatureFailureLog } from '../_shared/stripe-webhook-verification.ts';
import { transitionPaymentSchedule } from '../_shared/payment-schedule-transition.ts';
import { planConfirmed, readDeferred } from '../_shared/deferred-charge.ts';

const STRIPE_SECRET_KEY = stripeSecretKey();
// Live and test endpoints have different signing secrets. Try test first, then live,
// so a test-mode run can be verified without disturbing the live endpoint.
const WEBHOOK_SECRETS = webhookSigningSecrets(
  Deno.env.get('STRIPE_TEST_WEBHOOK_SECRET'),
  Deno.env.get('STRIPE_WEBHOOK_SECRET'),
  Deno.env.get('STRIPE_LIVE_WEBHOOK_SECRET'),
);
const STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRETS[0];
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

async function reportSignatureFailure(reason: string) {
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: logError } = await admin.from('integration_logs').insert(signatureFailureLog(reason));
  if (logError) console.error('[stripe-webhook] signature failure log failed', logError.message);
  await writeAlert(admin, { level: 'critical', category: 'money', tier: 'dashboard',
    title: 'Stripe webhook signature verification failed', body: reason,
    dedupe_key: 'stripe_webhook_signature_failed', action_label: 'Check payment health', action_url: '/admin/health',
    context: { function: 'stripe-webhook', reason } });
}

async function fireZap(eventName: string, payload: unknown) {
  // Reserved test addresses never reach the customer automation (texts/emails).
  const email = (payload as { email?: string } | null)?.email;
  if (email && (isIsolatedTestAccount(email) || /@(example\.com|test\.jointidy\.co)$/i.test(email))) {
    console.log('[stripe-webhook] zap suppressed for test address', eventName);
    return;
  }
  try {
    await vendorFetch(`${SUPABASE_URL}/functions/v1/send-zapier-event`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
      body: JSON.stringify({ event_name: eventName, payload }),
    });
  } catch (err) {
    console.error('[stripe-webhook] zap dispatch failed', eventName, err);
  }
}

// Jobber decommissioned (Sep 2026): dispatch is the Tidy Pro Portal. The
// former blocking jobber-sync-customer / jobber-create-job calls were removed
// from provisioning — job creation had never once succeeded.


/** wash_{size}_x{washes} from the checkout metadata, or null. */
function carWashKeyFromMeta(raw?: string): string | null {
  if (!raw) return null;
  try {
    const cw = JSON.parse(raw);
    const key = `wash_${cw.size}_x${cw.washes}`;
    return /^wash_[123]_x[12]$/.test(key) ? key : null;
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok');
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });

  if (!STRIPE_SECRET_KEY || !STRIPE_WEBHOOK_SECRET) {
    console.error('[stripe-webhook] STRIPE_SECRET_KEY or STRIPE_WEBHOOK_SECRET missing');
    return new Response('not configured', { status: 503 });
  }

  let event: Stripe.Event | null = null;
  const stripeForReplay = new Stripe(STRIPE_SECRET_KEY, {
    apiVersion: '2024-12-18.acacia',
    httpClient: Stripe.createFetchHttpClient(),
  });



  // ---------- Internal replay path (admin recovery) ----------
  // Requires the literal service-role key, constant-time compared. The event
  // itself is re-fetched FROM STRIPE by id, so the caller cannot inject a
  // forged payload — only name an event Stripe already has.
  const replayHeader = req.headers.get('x-internal-replay');
  if (replayHeader) {
    const presented = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    let match = presented.length === SUPABASE_SERVICE_ROLE_KEY.length && presented.length > 0;
    for (let i = 0; i < presented.length && match; i++) {
      if (presented.charCodeAt(i) !== SUPABASE_SERVICE_ROLE_KEY.charCodeAt(i)) match = false;
    }
    if (!match) return new Response('unauthorized', { status: 401 });
    try {
      const replayed = await stripeForReplay.events.retrieve(replayHeader);
      event = replayed as unknown as Stripe.Event;
    } catch (err) {
      return new Response(
        `replay retrieve failed: ${err instanceof Error ? err.message : 'unknown'}`,
        { status: 400 },
      );
    }
  }

  if (!event) {
    const sig = req.headers.get('stripe-signature');
    if (!sig) {
      await reportSignatureFailure('Missing Stripe-Signature header');
      return new Response('missing signature', { status: 400 });
    }

    const rawBody = await req.text();
    const verification = await verifyWebhookWithSecrets(WEBHOOK_SECRETS,
      secret => stripeForReplay.webhooks.constructEventAsync(rawBody, sig, secret));
    event = verification.event;
    if (!event) {
      const lastErr = verification.reason ?? 'verify failed';
      console.error('[stripe-webhook] signature verification failed', lastErr);
      await reportSignatureFailure(lastErr);
      return new Response('signature verification failed', { status: 400 });
    }
  }
  // Test-mode events (isolated test accounts) are read back with the test key;
  // every live event keeps the live client exactly as before.
  const testKey = event.livemode === false ? stripeSecretKeyFor('test') : null;
  const stripe = testKey && /^(sk|rk)_test_/.test(testKey)
    ? new Stripe(testKey, { apiVersion: '2024-12-18.acacia', httpClient: Stripe.createFetchHttpClient() })
    : stripeForReplay;


  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // ---------- Idempotency: stripe_events table (unique on stripe_event_id) ----------
  //
  // Phase 4: a duplicate is only "already done" when the earlier attempt
  // actually finished. If the stored row is still 'received' or ended in
  // 'error', a resend from the Stripe dashboard (or admin-stripe-event-replay)
  // MUST reprocess — otherwise a charged customer with no subscription can
  // never be recovered.
  let eventRowId: string | null = null;
  const { data: insertedEvt, error: insErr } = await supabase
    .from('stripe_events')
    .insert({
      stripe_event_id: event.id,
      event_type: event.type,
      livemode: event.livemode,
      status: 'received',
      payload_summary: { type: event.type, livemode: event.livemode },
    })
    .select('id')
    .maybeSingle();

  if (insErr) {
    if ((insErr as { code?: string }).code === '23505') {
      const { data: prior } = await supabase
        .from('stripe_events')
        .select('id, status, replay_count')
        .eq('stripe_event_id', event.id)
        .maybeSingle();
      if (prior && prior.status === 'processed') {
        return new Response('replay: already processed', { status: 200 });
      }
      if (prior) {
        await supabase
          .from('stripe_events')
          .update({
            status: 'received',
            replay_count: ((prior.replay_count as number) ?? 0) + 1,
            last_replay_at: new Date().toISOString(),
            error_message: null,
          })
          .eq('id', prior.id);
        eventRowId = prior.id as string;
        console.log('[stripe-webhook] replaying unfinished event', event.id, event.type);
      }
    } else {
      console.error('[stripe-webhook] idempotency insert failed', insErr.message);
      // Fall through and try to process anyway.
    }
  }

  if (!eventRowId) eventRowId = insertedEvt?.id ?? null;

  const start = performance.now();

  try {
    // A flagged owner test must never generate dunning/cancellation/win-back sends or reactivate after cleanup.
    const object = event.data.object as unknown as { id?: string; subscription?: string | { id?: string }; metadata?: Record<string,string> };
    const eventSubscription = event.type.startsWith('customer.subscription.') ? object.id : event.type.startsWith('invoice.') ? resolveStripeSubscriptionId(event.data.object as Stripe.Invoice) : null;
    const { data: flagged, error: flagError } = eventSubscription ? await supabase.from('subscriptions').select('id,user_id,is_test,is_sample').eq('stripe_subscription_id',eventSubscription).maybeSingle() : {data:null,error:null};
    if(flagError) throw new Error(`subscription test guard failed: ${flagError.message}`);
    // An isolated test account's own test-mode plan keeps processing (outbound sends stay suppressed for it).
    let isolatedTestPlan = false;
    if (flagged?.is_test && !flagged.is_sample && event.livemode === false && flagged.user_id) {
      const { data: who } = await supabase.auth.admin.getUserById(flagged.user_id as string);
      isolatedTestPlan = isIsolatedTestAccount(who?.user?.email);
    }
    // Dunning notices text the member, so test plans never run them, isolated or not.
    if (isolatedTestPlan && (event.type === 'invoice.payment_failed' || event.type === 'invoice.payment_action_required')) isolatedTestPlan = false;
    if(flagged && (flagged.is_test || flagged.is_sample) && event.type !== 'charge.refunded' && !isolatedTestPlan) {
      if(eventRowId) await supabase.from('stripe_events').update({status:'processed',processed_at:new Date().toISOString(),payload_summary:{type:event.type,livemode:event.livemode,suppressed:'test_subscription'}}).eq('id',eventRowId);
      return new Response('ok: test subscription suppressed',{status:200});
    }
    switch (event.type) {
      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge;
        if(!ownerRefundCandidate(charge)) break;
        const invoiceId = typeof charge.invoice === 'string' ? charge.invoice : charge.invoice?.id;
        if(!invoiceId) break;
        const invoice = await stripe.invoices.retrieve(invoiceId);
        const verified = resolveStripeSubscriptionId(invoice);
        if(verified !== 'sub_1UiP3ZD7AxvAjJGvkeDKTuxj') break;
        const {error:cleanupError} = await supabase.rpc('cleanup_owner_refunded_test',{_charge:{...charge,verified_subscription_id:verified}});
        if(cleanupError) throw new Error(`owner refund cleanup failed: ${cleanupError.message}`);
        break;
      }
      case 'checkout.session.completed':
        await handleCheckoutCompleted(stripe, supabase, event);
        break;
      case 'checkout.session.expired':
      case 'checkout.session.async_payment_failed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const uid = session.metadata?.user_id;
        if (uid) await supabase.rpc('lifecycle_emit_user', { _user_id: uid, _event: 'CHECKOUT_ABANDONED', _key: `stripe:${event.id}` });
        else if (session.customer_details?.email || session.customer_email) {
          const { data: cid } = await supabase.rpc('lifecycle_capture_contact', { _email: session.customer_details?.email ?? session.customer_email, _phone: session.customer_details?.phone ?? null, _first: null, _last: null, _zip: null, _lang: 'en', _sms: false });
          if (cid) await supabase.rpc('lifecycle_dispatch', { _contact_id: cid, _event: 'CHECKOUT_ABANDONED', _key: `stripe:${event.id}` });
        }
        break;
      }
      case 'customer.subscription.created':
        await handleSubscriptionCreated(stripe, supabase, event);
        break;
      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(stripe, supabase, event);
        break;
      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(supabase, event);
        break;
      case 'invoice.paid':
        await handleInvoicePaid(stripe, supabase, event);
        break;
      case 'invoice.payment_failed':
        await handleInvoicePaymentFailed(stripe, supabase, event);
        break;
      case 'invoice.payment_action_required':
        await handleInvoicePaymentActionRequired(supabase, event);
        break;
      case 'payment_method.attached':
        await handlePaymentMethodAttached(stripe, supabase, event);
        break;
      case 'customer.updated':
        // Refresh only card expiry metadata, never the card number.
        {
          const customer = event.data.object as Stripe.Customer;
          const pmId = typeof customer.invoice_settings?.default_payment_method === 'string' ? customer.invoice_settings.default_payment_method : customer.invoice_settings?.default_payment_method?.id;
          if (pmId) {
            const pm = await stripe.paymentMethods.retrieve(pmId);
            if (pm.card) await supabase.from('subscriptions').update({ card_exp_month: pm.card.exp_month, card_exp_year: pm.card.exp_year }).eq('stripe_customer_id', customer.id);
          }
        }
        break;
      case 'charge.dispute.created': {
        const d = event.data.object as Stripe.Dispute;
        const due = d.evidence_details?.due_by ? new Date(d.evidence_details.due_by * 1000) : null;
        const hoursLeft = due ? (due.getTime() - Date.now()) / 3_600_000 : null;
        await writeAlert(supabase, {
          level: 'critical', category: 'money', tier: 'urgent', night_ok: hoursLeft != null && hoursLeft < 24,
          title: `Chargeback opened · $${(d.amount / 100).toFixed(2)}`,
          what: `Chargeback opened · $${(d.amount / 100).toFixed(2)} · ${d.reason}`,
          why_today: due ? `Evidence due ${due.toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' })} ET` : 'Evidence deadline set by the bank',
          if_ignored: 'The money is lost automatically and the dispute counts against the account',
          action_label: 'Build evidence pack', action_url: '/admin/evidence-pack',
          due_date: due ? due.toISOString().slice(0, 10) : null,
          dedupe_key: `dispute:${d.id}`, context: { dispute_id: d.id, charge: d.charge },
        });
        break;
      }
      case 'payout.failed': {
        const p = event.data.object as Stripe.Payout;
        await writeAlert(supabase, {
          level: 'critical', category: 'money', tier: 'urgent', night_ok: true,
          title: `Stripe payout failed · $${(p.amount / 100).toFixed(2)}`,
          what: `Stripe payout to the bank failed · $${(p.amount / 100).toFixed(2)}`,
          why_today: p.failure_message ?? 'The bank refused the transfer',
          if_ignored: 'Money stays stuck in Stripe and Pro payouts can fail',
          action_label: 'Open payouts', action_url: '/admin/costs',
          dedupe_key: `payout_failed:${p.id}`, context: { payout_id: p.id, code: p.failure_code },
        });
        break;
      }
      default:
        break;
    }

    const duration = Math.round(performance.now() - start);
    if (eventRowId) {
      await supabase
        .from('stripe_events')
        .update({ status: 'processed', processed_at: new Date().toISOString(), duration_ms: duration })
        .eq('id', eventRowId);
    }
    // Mirror to integration_logs for /admin/health rollups (non-fatal).
    await supabase.from('integration_logs').insert({
      source: 'stripe', event: event.id, status: 'success',
      latency_ms: duration, payload_hash: event.type,
    });

    return new Response('ok', { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown';
    const duration = Math.round(performance.now() - start);
    console.error('[stripe-webhook] handler failed', event.type, message);
    if (eventRowId) {
      await supabase
        .from('stripe_events')
        .update({ status: 'error', error_message: message.slice(0, 1000), duration_ms: duration })
        .eq('id', eventRowId);
    }
    await supabase.from('integration_logs').insert({
      source: 'stripe', event: event.id, status: 'error',
      latency_ms: duration, payload_hash: event.type, error_message: message.slice(0, 1000),
    });
    // Send-time ledgers make retries safe. Never acknowledge failed persistence as success.
    return new Response('payment event processing failed', { status: 500 });
  }
});

// =====================================================================
// Shared seed routine — used by both checkout.session.completed (legacy)
// and customer.subscription.created (embedded Payment Element).
// =====================================================================

// deno-lint-ignore no-explicit-any
async function seedSubscriptionAndVisits(stripe: Stripe, supabase: any, opts: {
  userId: string;
  meta: Record<string, string>;
  stripeSubscriptionId: string | null;
  stripeCustomerId: string | null;
}) {
  const { userId, meta, stripeSubscriptionId, stripeCustomerId } = opts;

  // Skip if we've already seeded for this Stripe subscription.
  if (stripeSubscriptionId) {
    const { data: dup } = await supabase
      .from('subscriptions')
      .select('id')
      .eq('stripe_subscription_id', stripeSubscriptionId)
      .maybeSingle();
    if (dup) return;
  }

  const services: Array<{
    service: 'cleaning' | 'lawn' | 'detailing';
    frequency: 'monthly' | 'biweekly' | 'weekly';
    size?: 1 | 2 | 3;
  }> = meta.services_json ? JSON.parse(meta.services_json) : [];
  if (services.length === 0) {
    console.warn('[stripe-webhook] seed skipped — no services_json in metadata for', stripeSubscriptionId);
    return;
  }

  const freqs = services.map((s) => s.frequency);
  const dominantFrequency: 'weekly' | 'biweekly' | 'monthly' =
    freqs.includes('weekly') ? 'weekly' : freqs.includes('biweekly') ? 'biweekly' : 'monthly';

  let nextBillingDate: string | null = null;
  let isTest = false;
  let monthlyTotalCents = 0;
  if (stripeSubscriptionId) {
    const sub: any = await stripe.subscriptions.retrieve(stripeSubscriptionId);
    isTest = sub.livemode === false;
    const currentPeriodEnd = resolveStripeCurrentPeriodEnd(sub);
    if (currentPeriodEnd) {
      nextBillingDate = new Date(currentPeriodEnd * 1000).toISOString().slice(0, 10);
    }
    // Every plan price is a flat monthly amount, so the sum of the line amounts
    // IS the monthly bill. No percentage discounts exist in this model —
    // bundling earns one free premium add-on the customer chooses.
    for (const item of sub.items.data) {
      const amt = item.price.unit_amount ?? 0;
      monthlyTotalCents += amt * (item.quantity ?? 1);
    }
  }

  // Sizes the customer selected, plus the founding-offer fulfilment promises.
  // These are promises, not coupons: if they are not written here they silently
  // never happen.
  const sizesJson = meta.sizes_json ? JSON.parse(meta.sizes_json) : {};
  const freeAddons = parseInt(meta.free_addons_per_month ?? '0', 10) || 0;
  // service / size_tier / cadence / surcharge_applied / contractor_pay_cents per line.
  const planLines = await loadPlanLines(supabase, meta);
  const lineFor = (service: string) => planLines.find((l) => l.service === service);
  if (planLines.length === 0) {
    console.error('[stripe-webhook] no plan snapshot for', stripeSubscriptionId, '— visit pay would be null');
  }


  const { data: insertedRow, error: subErr } = await supabase
    .from('subscriptions')
    .insert({
      user_id: userId,
      services: services.map((s) => s.service),
      frequency: dominantFrequency,
      monthly_total_cents: monthlyTotalCents,
      status: 'active',
      stripe_status: 'active',
      stripe_subscription_id: stripeSubscriptionId,
      stripe_customer_id: stripeCustomerId,
      next_billing_date: nextBillingDate,
      bundle_discount_pct: 0,
      size: services[0]?.size ?? null,
      sizes_json: sizesJson,
      plan_lines: planLines,
      size_tier: planLines[0]?.size_tier ?? services[0]?.size ?? null,
      cadence: planLines[0]?.cadence ?? dominantFrequency,
      surcharge_applied: planLines.some((l) => l.surcharge_applied),
      surcharge_cents: planLines.reduce((sum, l) => sum + (l.surcharge_cents ?? 0), 0),
      free_addons_per_month: freeAddons,
      heard_from: meta.heard_from || null,
      is_test: isTest,
      founding_zip: meta.founding_zip ?? meta.zip ?? null,
      founding_rate_locked: meta.founding_rate_locked === 'yes',
      founding_free_addon_first_visit: meta.founding_free_addon_first_visit === 'yes',
      founding_review_promised: meta.founding_review_promised === 'yes',
      has_water_spigot: meta.access_water_spigot === 'yes' ? true : meta.access_water_spigot === 'no' ? false : null,
      has_electrical_outlet: meta.access_electrical_outlet === 'yes' ? true : meta.access_electrical_outlet === 'no' ? false : null,
      washing_allowed: meta.access_washing_allowed === 'yes' ? true : meta.access_washing_allowed === 'no' ? false : null,
      // The Car Wash Add-On becomes its own car_wash job for a car care Pro, never a line on the base visit.
      car_wash_key: carWashKeyFromMeta(meta.car_wash_json),
      // Deferred first charge: this row is written only once the card is saved, so the card is confirmed now.
      ...(readDeferred(meta).deferred ? { first_charge_deferred: true, card_confirmed_at: new Date().toISOString() } : {}),
    })
    .select('id')
    .single();

  // Two Stripe events (invoice.paid and customer.subscription.*) can arrive at
  // the same instant, so the unique index on stripe_subscription_id may reject
  // the loser of that race. That is NOT an error: the row exists. Adopt it and
  // continue — throwing here silently skipped the invoice row, the billing
  // fields and the referral credit.
  let subRow = insertedRow;
  if (subErr && (subErr.code === '23505' || /duplicate key/i.test(subErr.message ?? '')) && stripeSubscriptionId) {
    const { data: existing } = await supabase
      .from('subscriptions')
      .select('id')
      .eq('stripe_subscription_id', stripeSubscriptionId)
      .maybeSingle();
    if (existing) {
      console.log('[stripe-webhook] subscription already seeded, adopting', existing.id);
      subRow = existing;
    }
  }

  if (!subRow) {
    throw new Error(`subscriptions insert failed: ${subErr?.message ?? 'no row returned'}`);
  }





  // Mirror service_tier + signup_source onto profile (best-effort).
  const dominantService = services[0]?.service ?? null;
  if (dominantService) {
    await supabase
      .from('profiles')
      .update({
        service_tier: dominantService,
        signup_source: meta.signup_source || null,
      })
      .eq('user_id', userId);
  }

  // Keep the profile's scheduling preferences current — the generator reads them.
  if (meta.preferred_day || meta.preferred_time) {
    await supabase
      .from('profiles')
      .update({
        ...(meta.preferred_day ? { preferred_day: meta.preferred_day } : {}),
        ...(meta.preferred_time ? { preferred_time: meta.preferred_time } : {}),
      })
      .eq('user_id', userId);
  }

  // Seed the first billing month(s) of visits per plan line. The generator is
  const { data: memberAuth } = await supabase.auth.admin.getUserById(userId);
  const memberEmail = memberAuth?.user?.email;
  const { data: memberProfile } = await supabase.from('profiles').select('phone, first_name, language').eq('user_id', userId).maybeSingle();
  let memberReservation = null;
  if (memberEmail) {
    let query = supabase.from('reservations').select('phone, first_name, sms_consent').eq('email', memberEmail.toLowerCase()).eq('is_test_row', false);
    if (meta.reservation_id) query = query.eq('id', meta.reservation_id);
    const { data } = await query.order('created_at', { ascending: false }).limit(1).maybeSingle();
    memberReservation = data;
  }
  const memberPhone = confirmationPhone(memberReservation?.phone, memberProfile?.phone);
  if (memberEmail && services.some((s: {service:string})=>s.service==='cleaning')) {
    const {data:reservation}=await supabase.from('reservations').select('cleaning_team_id').eq('email',memberEmail.toLowerCase()).not('cleaning_team_id','is',null).order('created_at',{ascending:false}).limit(1).maybeSingle();
    if(reservation?.cleaning_team_id) await supabase.from('subscriptions').update({cleaning_team_id:reservation.cleaning_team_id}).eq('id',subRow.id);
  }
  // idempotent (unique on subscription + service + date) and the daily cron
  // extends the horizon from here on. Each visit snapshots size, cadence,
  // surcharge and contractor pay from plan_lines at creation.
  const { data: generated, error: genErr } = await supabase.rpc('generate_recurring_visits', {
    _subscription_id: subRow.id,
    _horizon_days: 45,
  });
  if (genErr) console.error('[stripe-webhook] visit generation failed', genErr.message);
  else console.log('[stripe-webhook] visits generated', JSON.stringify(generated));

  // Paid first-visit Deep Clean is fulfilled from the paid checkout metadata.
  const bookedAddons = (() => { try { return JSON.parse(meta.addons_json ?? '[]'); } catch { return []; } })();
  if (Array.isArray(bookedAddons) && bookedAddons.some((a: {addon_name?:string}) => a.addon_name === 'deep_clean')) {
    const {data:first} = await supabase.from('visits').select('id,size_tier').eq('subscription_id',subRow.id).eq('service','cleaning').eq('status','scheduled').order('visit_date').limit(1).maybeSingle();
    if(first) {
      const {data:already} = await supabase.from('addon_attaches').select('id').eq('visit_id',first.id).eq('addon_key','deep_clean').limit(1).maybeSingle();
      if(!already) {
        const {data:q,error:quoteError} = await supabase.rpc('deep_clean_catalog_quote',{_addon_key:'deep_clean',_size:first.size_tier,_quarterly:false});
        const result = q && !quoteError ? await supabase.from('addon_attaches').insert({user_id:userId,visit_id:first.id,addon_key:'deep_clean',addon_name:q.display_name,addon_price_cents:q.price_cents,contractor_pay_cents:q.pro_pay_cents,service_type:'cleaning',status:'pending_visit',is_free:false,stripe_addon_price_id:q.lookup_key}) : {error:quoteError??new Error('deep_clean_quote_unavailable')};
        if(result.error) await supabase.from('admin_alerts').insert({alert_type:'deep_clean_fulfillment',title:'Paid first-visit Deep Clean needs scheduling',body:'Deep Clean was paid but could not be attached within the assigned day. Confirm an available date with the member.',context:{subscription_id:subRow.id,visit_id:first.id,error:result.error.message}});
      }
    } else await supabase.from('admin_alerts').insert({alert_type:'deep_clean_fulfillment',title:'Paid Deep Clean needs a first cleaning visit',body:'No scheduled cleaning visit was generated. Arrange the paid Deep Clean before dispatch.',context:{subscription_id:subRow.id}});
  }

  // "Your plan includes" — the same scope rows the customer accepted, in their language.
  // Best effort: a failed send is logged and never blocks the subscription.
  try {
    const { data: who } = await supabase.auth.admin.getUserById(userId);
    const { data: prof } = await supabase.from('profiles').select('first_name, language').eq('user_id', userId).maybeSingle();
    const to = who?.user?.email;
    if (to && !/@(example\.com|test\.jointidy\.co)$/i.test(to)) {
      const es = String(prof?.language ?? '').trim() === 'es';
      const monthlyLawn = services.some((s: { service: string; frequency?: string }) => s.service === 'lawn' && s.frequency === 'monthly');
      const scope = await scopeEmailHtml(supabase, groupsFor(services.map((s: { service: string }) => s.service), !!meta.car_wash_json), es ? 'es' : 'en', { monthlyLawn });
      // Write first (dedupe on the subscription) so a replayed webhook never re-sends.
      const { error: dupErr } = scope ? await supabase.from('member_notifications').insert({
        user_id: userId, kind: 'plan_scope', title: es ? 'Lo que incluye tu plan' : 'What your plan includes',
        body: es ? 'Lo que incluye y no incluye tu plan está en tu cuenta.' : "What your plan includes and doesn't is on your Account page.",
        email_status: 'skipped', dedupe_key: `plan_scope:${subRow.id}`,
      }) : { error: { message: 'no scope' } };
      if (scope && !dupErr) {
        const sent = await sendBrevoEmail({
          to: { email: to, name: prof?.first_name ?? undefined }, marketing: false,
          messagePurpose: 'customer_transactional',
          subject: es ? 'Lo que incluye tu plan Tidy' : 'What your Tidy plan includes',
          // Owner V3 mockup 05 (Dec 22 2026): one tile per service on the plan; full scope lives on the Account page.
          htmlContent: renderV3('05', es ? 'es' : 'en', { first: prof?.first_name ?? undefined, url: 'https://jointidy.co/account', subject: es ? 'Lo que incluye tu plan Tidy' : 'What your Tidy plan includes',
            home: services.some((x: { service: string }) => x.service === 'cleaning') ? undefined : 'no',
            lawn: services.some((x: { service: string }) => x.service === 'lawn') ? undefined : 'no',
            car: services.some((x: { service: string }) => x.service === 'detailing' || x.service === 'car') || !!meta.car_wash_json ? undefined : 'no' }).html,
          label: 'plan-scope-confirm', tags: ['plan-scope'],
        });
        await supabase.from('member_notifications').update({ email_status: sent.sent ? 'sent' : 'failed', email_error: sent.sent ? null : String(sent.reason ?? 'send failed') }).eq('dedupe_key', `plan_scope:${subRow.id}`);
      }
    }
  } catch (e) { console.error('[stripe-webhook] scope email failed', (e as Error).message); }

  await fireZap('subscription_confirmed', {
    user_id: userId,
    email: memberEmail,
    phone: memberPhone,
    first_name: memberReservation?.first_name ?? memberProfile?.first_name,
    sms_consent: memberReservation?.sms_consent === true,
    dashboard_url: 'https://jointidy.co/dashboard',
    idempotency_suffix: subRow.id,
    subscription_id: subRow.id,
    stripe_subscription_id: stripeSubscriptionId,
    services: services.map((s) => s.service),
    frequency: dominantFrequency,
    monthly_total_cents: monthlyTotalCents,
    zip: meta.zip,
    lang: meta.lang,
    preferred_day: meta.preferred_day,
    preferred_time: meta.preferred_time,
  });
  // Jobber decommissioned (Sep 2026) — dispatch lives in the Tidy Pro Portal.
  // The former jobber-sync-customer / jobber-create-job calls are gone on purpose.
}

// =====================================================================
// Handlers
// =====================================================================

// deno-lint-ignore no-explicit-any
async function handleCheckoutCompleted(stripe: Stripe, supabase: any, event: Stripe.Event) {
  const session = event.data.object as Stripe.Checkout.Session;
  const meta = (session.metadata ?? {}) as Record<string, string>;
  const userId = meta.user_id;
  if (!userId) {
    console.error('[stripe-webhook] checkout.session.completed missing user_id metadata');
    return;
  }
  const stripeSubscriptionId = typeof session.subscription === 'string'
    ? session.subscription
    : session.subscription?.id ?? null;
  const stripeCustomerId = typeof session.customer === 'string'
    ? session.customer
    : session.customer?.id ?? null;

  // Same gate as the embedded path: never seed a plan and its visits before the
  // money is collected. Hosted Checkout can complete a session unpaid.
  if (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required') {
    console.log('[stripe-webhook] checkout.session.completed not seeded — payment_status', session.payment_status);
    return;
  }

  await seedSubscriptionAndVisits(stripe, supabase, {
    userId, meta, stripeSubscriptionId, stripeCustomerId,
  });
}

/**
 * True only once the money is actually collected, or, for a deferred first charge (card saved at
 * confirm, charged after the first visit), once the card is saved on the subscription.
 */
function paymentConfirmed(sub: Stripe.Subscription): boolean {
  return planConfirmed(sub as unknown as { status: string; metadata: Record<string, string>; default_payment_method?: unknown });
}

// deno-lint-ignore no-explicit-any
async function handleSubscriptionCreated(stripe: Stripe, supabase: any, event: Stripe.Event) {
  const sub = event.data.object as Stripe.Subscription;
  const meta = (sub.metadata ?? {}) as Record<string, string>;
  const userId = meta.user_id;
  if (!userId) {
    // Could be a subscription created via legacy Checkout; that path is
    // handled by checkout.session.completed. Skip silently.
    return;
  }
  // The embedded path creates the subscription with payment_behavior
  // default_incomplete, so this event fires BEFORE the card is confirmed.
  // Seeding here would leave an active plan and three scheduled visits behind a
  // closed tab with nothing collected. Wait for the payment.
  if (!paymentConfirmed(sub)) {
    console.log('[stripe-webhook] subscription.created not seeded — status', sub.status);
    return;
  }
  const stripeCustomerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id ?? null;
  await seedSubscriptionAndVisits(stripe, supabase, {
    userId, meta, stripeSubscriptionId: sub.id, stripeCustomerId,
  });
}


// deno-lint-ignore no-explicit-any
async function handleInvoicePaid(stripe: Stripe, supabase: any, event: Stripe.Event) {
  const invoice = event.data.object as Stripe.Invoice;
  // One-time Full Detail invoices are settled synchronously by car-detail-order; they carry no subscription.
  if ((invoice.metadata as Record<string, string> | null)?.kind === 'car_detail_once') return;
  const stripeSubId = resolveStripeSubscriptionId(invoice);

  // Deferred first charge: Stripe's $0 invoice at sign-up is not a payment. It must not save a plan
  // before the card is confirmed, write a paid invoice, or credit a referrer.
  if (stripeSubId && (invoice.amount_paid ?? 0) === 0 && invoice.billing_reason === 'subscription_create') {
    const created = await stripe.subscriptions.retrieve(stripeSubId);
    if (readDeferred(created.metadata as Record<string, string>).deferred) {
      console.log('[stripe-webhook] invoice.paid skipped — $0 sign-up invoice of a deferred first charge', stripeSubId);
      return;
    }
  }

  let userId: string | null = null;
  let localSubId: string | null = null;
  if (stripeSubId) {
    const { data: subRow } = await supabase
      .from('subscriptions')
      .select('id, user_id')
      .eq('stripe_subscription_id', stripeSubId)
      .maybeSingle();
    userId = subRow?.user_id ?? null;
    localSubId = subRow?.id ?? null;
  }

  // A paid invoice IS the confirmation of payment. If nothing was seeded yet
  // (the embedded path deliberately skips seeding while the card is unconfirmed),
  // seed now from the subscription's own metadata.
  if (!userId && stripeSubId) {
    try {
      const sub = await stripe.subscriptions.retrieve(stripeSubId);
      const meta = (sub.metadata ?? {}) as Record<string, string>;
      if (meta.user_id) {
        await seedSubscriptionAndVisits(stripe, supabase, {
          userId: meta.user_id,
          meta,
          stripeSubscriptionId: sub.id,
          stripeCustomerId: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id ?? null,
        });
        const { data: seeded } = await supabase
          .from('subscriptions')
          .select('id, user_id')
          .eq('stripe_subscription_id', stripeSubId)
          .maybeSingle();
        userId = seeded?.user_id ?? null;
        localSubId = seeded?.id ?? null;
      }
    } catch (err) {
      console.error('[stripe-webhook] invoice.paid seed attempt failed', err);
    }
    // Even if seeding threw, a concurrent event may have written the row.
    if (!userId) {
      const { data: late } = await supabase
        .from('subscriptions')
        .select('id, user_id')
        .eq('stripe_subscription_id', stripeSubId)
        .maybeSingle();
      userId = late?.user_id ?? userId;
      localSubId = late?.id ?? localSubId;
    }
  }


  if (!userId) {
    throw new Error(`invoice.paid: no local subscription found for ${stripeSubId ?? 'missing subscription'}`);
  }

  // Tidy Appreciation: a plan waiting for month two gets the 10% from the next invoice, once the first real one is paid.
  if (stripeSubId) {
    try {
      const apprSub = await stripe.subscriptions.retrieve(stripeSubId);
      await appreciationAfterPaid(stripe, supabase, apprSub, userId, invoice.billing_reason);
    } catch (err) {
      console.error('[stripe-webhook] appreciation month-two step failed', err);
      await writeAlert(supabase, { level: 'action', category: 'money', tier: 'dashboard', title: 'Appreciation 10% not attached',
        body: `The month-two appreciation discount could not be attached to ${stripeSubId}. The member should be paying 10% less from this month.`,
        dedupe_key: `appreciation_month2_fail:${stripeSubId}`, context: { subscription: stripeSubId, user_id: userId } }).catch(() => {});
    }
  }

  await persistPaidInvoice(() => supabase
    .from('invoices')
    .upsert(
      {
        user_id: userId,
        subscription_id: localSubId,
        stripe_invoice_id: invoice.id,
        amount_cents: invoice.amount_paid ?? 0,
        status: 'paid',
        invoice_date: new Date((invoice.created ?? Date.now() / 1000) * 1000).toISOString().slice(0, 10),
        receipt_url: invoice.hosted_invoice_url ?? null,
        paid_at: new Date().toISOString(),
      },
      { onConflict: 'stripe_invoice_id' },
    ));

  // Reset attempt count + clear any pause on successful payment.
  if (localSubId) {
    const updates: Record<string, unknown> = { latest_invoice_attempt_count: 0 };
    // The first real payment of a deferred plan is its first charge, however the trial ended.
    if ((invoice.amount_paid ?? 0) > 0) {
      await supabase.from('subscriptions').update({ first_charge_at: new Date().toISOString() }).eq('id', localSubId).eq('first_charge_deferred', true).is('first_charge_at', null);
    }
    if (invoice.lines?.data?.[0]?.period?.end) {
      updates.next_billing_date = new Date(invoice.lines.data[0].period.end * 1000).toISOString().slice(0, 10);
    }
    await supabase.from('subscriptions').update(updates).eq('id', localSubId);
    // A plan held for a failed card is paying again: reactivate it. The dunning
    // ladder pauses with behavior 'mark_uncollectible', so paying the same card
    // has to clear THAT pause too — otherwise the customer pays and gets no
    // service until they happen to re-add a card. Customer-initiated pauses
    // (behavior 'void') are left exactly as the customer set them.
    const { data: paidSub } = await supabase
      .from('subscriptions')
      .select('status, pause_collection, stripe_subscription_id, payment_schedule_hold, is_test')
      .eq('id', localSubId)
      .maybeSingle();

    if (paidSub?.payment_schedule_hold || paidSub?.pause_collection === 'mark_uncollectible') {
      if (paidSub.stripe_subscription_id) {
        await stripe.subscriptions.update(paidSub.stripe_subscription_id, { pause_collection: '' });
      }
      await supabase.from('subscriptions').update({ status: 'active', stripe_status: 'active', pause_collection: null, paused_until: null }).eq('id', localSubId);
      await transitionPaymentSchedule(supabase, localSubId, false, paidSub.is_test === true);
    } else if (paidSub?.status === 'paused' && !paidSub.pause_collection) {
      await supabase
        .from('subscriptions')
        .update({ status: 'active', stripe_status: 'active' })
        .eq('id', localSubId);
    }

    // Paid period → make sure its visits exist.
    await supabase.rpc('generate_recurring_visits', { _subscription_id: localSubId, _horizon_days: 45 });
  }

  // Referral program: the friend's first paid month earns the referrer $50, once per friend.
  await maybeCreditReferrer(stripe, supabase, {
    invoice, referredUserId: userId, isMembershipInvoice: !!stripeSubId,
    referredStripeCustomerId: typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id ?? null,
  });
  // Referral program: a paid renewal earns the referrer $10, once per friend per month, for 12 months.
  await maybeIssueMonthlyReferralCredit(stripe, supabase, { invoice, userId, localSubId });

  // Capture card_brand + card_last4 for Billing UI display. Newer Stripe API
  // versions no longer expose invoice.charge, so fall back to the invoice's
  // payment intent and its latest charge.
  try {
    if (localSubId) {
      const inv = invoice as unknown as {
        charge?: string | { id: string };
        payment_intent?: string | { id: string };
      };
      const cid = typeof inv.charge === 'string' ? inv.charge : inv.charge?.id ?? null;
      const piId = typeof inv.payment_intent === 'string' ? inv.payment_intent : inv.payment_intent?.id ?? null;
      let card: { brand?: string | null; last4?: string | null; exp_month?: number; exp_year?: number } | null | undefined = null;
      if (cid) {
        const charge = await stripe.charges.retrieve(cid);
        card = charge.payment_method_details?.card;
      } else if (piId) {
        const pi = await stripe.paymentIntents.retrieve(piId, { expand: ['latest_charge'] });
        const latest = pi.latest_charge as unknown as
          { payment_method_details?: { card?: { brand?: string; last4?: string; exp_month?: number; exp_year?: number } } } | null;
        card = latest?.payment_method_details?.card ?? null;
      }
      if (card?.brand || card?.last4) {
        await supabase
          .from('subscriptions')
          .update({ card_brand: card.brand ?? null, card_last4: card.last4 ?? null, card_exp_month: card.exp_month ?? null, card_exp_year: card.exp_year ?? null })
          .eq('id', localSubId);
      }
    }
  } catch (err) {
    console.warn('[stripe-webhook] card details capture failed', err);
  }


  // The referrer's $50 is earned on the friend's first paid month: see maybeCreditReferrer above.
  // The $10-a-month credit follows each paid renewal: see maybeIssueMonthlyReferralCredit.
}

// =====================================================================
// Referral credit payout (flat $50, no cap, idempotent).
// =====================================================================

// deno-lint-ignore no-explicit-any
async function maybeCreditReferrer(stripe: Stripe, supabase: any, opts: {
  invoice: Stripe.Invoice;
  referredUserId: string;
  referredStripeCustomerId: string | null;
  isMembershipInvoice: boolean;
}) {
  const { invoice, referredUserId, referredStripeCustomerId, isMembershipInvoice } = opts;
  try {
    // Pending referral row for this referred customer?
    const { data: referral } = await supabase
      .from('referrals')
      .select('id, status, referrer_user_id, referrer_stripe_customer_id, credit_cents')
      .eq('referred_user_id', referredUserId)
      .maybeSingle();

    if (!referral) return;
    // Earned on the first membership charge that collected money; never on the $0 reservation or a visit.
    // A pending referral plus the Stripe idempotency key keeps it to once per friend, even on a repeated notice.
    const { data: contact } = await supabase.from('contacts').select('is_test').eq('user_id', referredUserId).maybeSingle();
    const decision = decideFirstCredit({
      referralStatus: referral.status,
      amountPaidCents: invoice.amount_paid ?? 0,
      isMembershipInvoice,
      isTest: contact?.is_test === true,
    });
    if (!decision.issue) return;

    // Backfill the referred customer's Stripe id if we learned it late.
    if (referredStripeCustomerId) {
      await supabase
        .from('referrals')
        .update({ referred_stripe_customer_id: referredStripeCustomerId })
        .eq('id', referral.id);
      await supabase
        .from('profiles')
        .update({ stripe_customer_id: referredStripeCustomerId })
        .eq('user_id', referredUserId);
    }

    // Resolve the referrer's Stripe customer id.
    let referrerCus: string | null = referral.referrer_stripe_customer_id ?? null;
    if (!referrerCus) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('stripe_customer_id')
        .eq('user_id', referral.referrer_user_id)
        .maybeSingle();
      referrerCus = prof?.stripe_customer_id ?? null;
    }
    if (!referrerCus) {
      const { data: sub } = await supabase
        .from('subscriptions')
        .select('stripe_customer_id')
        .eq('user_id', referral.referrer_user_id)
        .not('stripe_customer_id', 'is', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      referrerCus = sub?.stripe_customer_id ?? null;
    }
    if (!referrerCus) {
      const found = await stripe.customers.search({
        query: `metadata['user_id']:'${referral.referrer_user_id}'`,
        limit: 1,
      });
      referrerCus = found.data[0]?.id ?? null;
    }
    if (!referrerCus) throw new Error(`referrer ${referral.referrer_user_id} has no stripe customer id`);

    await supabase
      .from('profiles')
      .update({ stripe_customer_id: referrerCus })
      .eq('user_id', referral.referrer_user_id);

    const amountCents = referral.credit_cents ?? 5000;

    // POST /v1/customers/{cus}/balance_transactions — negative amount = credit.
    const txn = await stripe.customers.createBalanceTransaction(
      referrerCus,
      {
        amount: -Math.abs(amountCents),
        currency: 'usd',
        description: `Tidy referral credit — friend's first paid month (${referredUserId})`,
        metadata: {
          referral_id: referral.id,
          referrer_user_id: referral.referrer_user_id,
          referred_user_id: referredUserId,
        },
      },
      { idempotencyKey: `referral-credit:${referral.id}` },
    );

    await supabase
      .from('referrals')
      .update({
        status: 'credited',
        stripe_credit_id: txn.id,
        referrer_stripe_customer_id: referrerCus,
        credited_at: new Date().toISOString(),
        converted_at: new Date().toISOString(),
        error_message: null,
      })
      .eq('id', referral.id)
      .eq('status', 'pending');

    await supabase.from('integration_logs').insert({
      source: 'stripe',
      event: `referral_credit:${referral.id}`,
      status: 'success',
      payload_hash: `${referrerCus}:${txn.id}:-${amountCents}`,
    });
    console.log('[stripe-webhook] referral credit issued', referral.id, txn.id);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown';
    console.error('[stripe-webhook] referral credit failed', message);
    await supabase.from('integration_logs').insert({
      source: 'stripe',
      event: `referral_credit:${referredUserId}`,
      status: 'error',
      error_message: message.slice(0, 1000),
    });
    await supabase
      .from('referrals')
      .update({ error_message: message.slice(0, 500) })
      .eq('referred_user_id', referredUserId)
      .eq('status', 'pending');
  }
}

// =====================================================================
// Monthly referral credit ($10 for each month the friend stays a paying member, up to 12).
// Rules live in _shared/referral-rewards.ts; public.referral_credit_issue records a
// friend's month once, ever, so a webhook retry can never issue it twice.
// =====================================================================

// deno-lint-ignore no-explicit-any
async function maybeIssueMonthlyReferralCredit(stripe: Stripe, supabase: any, opts: {
  invoice: Stripe.Invoice;
  userId: string;
  localSubId: string | null;
}) {
  const { invoice, userId, localSubId } = opts;
  try {
    if (!localSubId) return;
    const { data: sub } = await supabase
      .from('subscriptions')
      .select('status, pause_collection, is_test, is_sample, billing_period')
      .eq('id', localSubId)
      .maybeSingle();
    // A friend who prepaid the year has no monthly payment; the daily referral_credits_tick covers them.
    if (!sub || sub.billing_period === 'yearly') return;
    const { data: first } = await supabase
      .from('invoices')
      .select('invoice_date')
      .eq('user_id', userId)
      .eq('status', 'paid')
      .not('subscription_id', 'is', null)
      .neq('stripe_invoice_id', invoice.id)
      .order('invoice_date', { ascending: true })
      .limit(1)
      .maybeSingle();
    const decision = decideMonthlyCredit({
      firstPaidAt: first?.invoice_date ?? null,
      paidAt: new Date((invoice.created ?? Date.now() / 1000) * 1000),
      totalCents: invoice.total ?? 0,
      billingReason: invoice.billing_reason ?? null,
      friendStatus: sub.status,
      pauseCollection: sub.pause_collection,
      isTest: sub.is_test === true || sub.is_sample === true,
    });
    if (!decision.issue || !decision.monthNo) return;

    const { data: issued, error } = await supabase.rpc('referral_credit_issue', {
      _referred_user: userId, _month_no: decision.monthNo, _stripe_invoice_id: invoice.id,
    });
    if (error) throw new Error(error.message);
    if (!issued?.issued) return;

    // Put it on the referrer's balance now so it comes off their next charge; a miss is retried by member-ops-tick.
    if (issued.member_credit_id && issued.referrer_user_id) {
      await applyMemberCredit(stripe as never, supabase, {
        id: issued.member_credit_id, user_id: issued.referrer_user_id, amount_cents: 1000, kind: 'referral', note: issued.label ?? null,
      });
    }
    await supabase.from('integration_logs').insert({
      source: 'stripe', event: `referral_monthly_credit:${issued.ledger_id}`, status: 'success', payload_hash: `${userId}:${decision.monthNo}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown';
    console.error('[stripe-webhook] monthly referral credit failed', message);
    await supabase.from('integration_logs').insert({
      source: 'stripe', event: `referral_monthly_credit:${userId}`, status: 'error', error_message: message.slice(0, 1000),
    });
  }
}

// deno-lint-ignore no-explicit-any
async function handleInvoicePaymentFailed(stripe: Stripe, supabase: any, event: Stripe.Event) {
  const invoice = event.data.object as Stripe.Invoice;
  // One-time Full Detail invoices are settled synchronously by car-detail-order; they carry no subscription.
  if ((invoice.metadata as Record<string, string> | null)?.kind === 'car_detail_once') return;
  const stripeSubId = resolveStripeSubscriptionId(invoice);

  let userId: string | null = null;
  let localSubId: string | null = null;
  let localIsTest = false;
  if (stripeSubId) {
    const { data: subRow } = await supabase
      .from('subscriptions')
      .select('id, user_id, is_test')
      .eq('stripe_subscription_id', stripeSubId)
      .maybeSingle();
    userId = subRow?.user_id ?? null;
    localSubId = subRow?.id ?? null;
    localIsTest = subRow?.is_test === true;
  }

  if (!userId) return;

  const attemptCount = invoice.attempt_count ?? 1;

  await supabase.from('invoices').upsert(
    {
      user_id: userId,
      subscription_id: localSubId,
      stripe_invoice_id: invoice.id,
      amount_cents: invoice.amount_due ?? 0,
      status: 'failed',
      invoice_date: new Date((invoice.created ?? Date.now() / 1000) * 1000).toISOString().slice(0, 10),
      receipt_url: invoice.hosted_invoice_url ?? null,
    },
    { onConflict: 'stripe_invoice_id' },
  );

  if (localSubId) {
    await supabase
      .from('subscriptions')
      .update({ latest_invoice_attempt_count: attemptCount })
      .eq('id', localSubId);
  }

  // Dunning ladder ----------------------------------------------------
  // 1st & 2nd failure → recovery (BL2)
  // 3rd+ failure → mark uncollectible + pause subscription (BL2-final)
  const isFinal = attemptCount >= 3;

  await fireZap(isFinal ? 'payment_failed_final' : 'payment_failed', {
    user_id: userId,
    stripe_subscription_id: stripeSubId,
    stripe_invoice_id: invoice.id,
    amount_cents: invoice.amount_due ?? 0,
    attempt_count: attemptCount,
    hosted_invoice_url: invoice.hosted_invoice_url,
    update_payment_url: invoice.hosted_invoice_url, // also a CTA target
  });

  // Member Guide: immediate text on any failure (bilingual, database-first).
  try {
    await supabase.rpc('sched_customer_notice', {
      _user: userId,
      _kind: isFinal ? 'payment_failed_final' : 'payment_failed',
      _title: 'Payment issue — action needed',
      _body: isFinal
        ? 'We still could not collect your payment, so your plan is paused. Update your card in your Tidy account and everything resumes automatically — same plan, same price.'
        : 'We could not collect your latest payment. Please update your card in your Tidy account — we will try again automatically and your visits continue as normal for now.',
      _dedupe: `payment-failed-${invoice.id}-${attemptCount}`,
      _visit: null,
      _sms: isFinal
        ? 'Tidy: we still could not collect your payment, so your plan is paused. Update your card in your account and everything resumes automatically — same plan, same price.'
        : 'Tidy: we could not collect your latest payment. Please update your card in your account — we will retry automatically and your visits continue as normal for now.',
      _expires: null,
    });
  } catch (err) {
    console.error('[stripe-webhook] payment-failed member notice failed', err);
  }

  if (isFinal && stripeSubId) {
    await stripe.subscriptions.update(stripeSubId, {
      pause_collection: { behavior: 'mark_uncollectible' },
    });
    if (localSubId) {
      await supabase.from('subscriptions').update({ pause_collection: 'mark_uncollectible', status: 'paused' }).eq('id', localSubId);
      await transitionPaymentSchedule(supabase, localSubId, true, localIsTest);
    }
  }
}

// deno-lint-ignore no-explicit-any
async function handleInvoicePaymentActionRequired(supabase: any, event: Stripe.Event) {
  const invoice = event.data.object as Stripe.Invoice;
  // One-time Full Detail invoices are settled synchronously by car-detail-order; they carry no subscription.
  if ((invoice.metadata as Record<string, string> | null)?.kind === 'car_detail_once') return;
  const stripeSubId = resolveStripeSubscriptionId(invoice);

  let userId: string | null = null;
  if (stripeSubId) {
    const { data: subRow } = await supabase
      .from('subscriptions')
      .select('user_id')
      .eq('stripe_subscription_id', stripeSubId)
      .maybeSingle();
    userId = subRow?.user_id ?? null;
  }
  if (!userId) return;

  await fireZap('payment_action_required', {
    user_id: userId,
    stripe_subscription_id: stripeSubId,
    stripe_invoice_id: invoice.id,
    hosted_invoice_url: invoice.hosted_invoice_url,
  });
}

// deno-lint-ignore no-explicit-any
async function handleSubscriptionUpdated(stripe: Stripe, supabase: any, event: Stripe.Event) {
  const sub = event.data.object as Stripe.Subscription;

  // The embedded path's subscription becomes active only when the card clears —
  // this is where a confirmed payment gets its plan and its visits.
  if (paymentConfirmed(sub) && sub.metadata?.user_id) {
    await seedSubscriptionAndVisits(stripe, supabase, {
      userId: sub.metadata.user_id,
      meta: sub.metadata as Record<string, string>,
      stripeSubscriptionId: sub.id,
      stripeCustomerId: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id ?? null,
    });
  }

  const status = localStatusFor(sub);

  const currentPeriodEnd = resolveStripeCurrentPeriodEnd(sub);
  const next = currentPeriodEnd
    ? new Date(currentPeriodEnd * 1000).toISOString().slice(0, 10)
    : null;

  const services = sub.metadata?.services_json
    ? JSON.parse(sub.metadata.services_json) as Array<{ service: string; size?: number; frequency?: string }>
    : [];
  const planLines = await loadPlanLines(supabase, sub.metadata as Record<string, string>);
  const isYearly = sub.items.data.some((item: Stripe.SubscriptionItem) => item.price.recurring?.interval === 'year');
  // Annual plans charge 12 × monthly × 0.90 up front; the stored monthly
  // total stays the plan-line monthly equivalent so per-visit math, credits
  // and displays never see the lump sum.
  const monthlyTotalCents = isYearly && planLines.length > 0
    ? planLines.reduce((sum, line) => sum + Number(line.monthly_cents ?? 0), 0)
    : sub.items.data.reduce(
        (sum: number, item: Stripe.SubscriptionItem) => sum + (item.price.unit_amount ?? 0) * (item.quantity ?? 1),
        0,
      );
  const currentPeriodStart = resolveStripeCurrentPeriodStart(sub);

  await supabase
    .from('subscriptions')
    .update({
      status,
      stripe_status: sub.status,
      next_billing_date: next,
      billing_period: isYearly ? 'yearly' : 'monthly',
      current_period_start: currentPeriodStart ? new Date(currentPeriodStart * 1000).toISOString() : null,
      current_period_end: currentPeriodEnd ? new Date(currentPeriodEnd * 1000).toISOString() : null,
      pause_collection: sub.pause_collection?.behavior ?? null,
      cancel_at_period_end: sub.cancel_at_period_end ?? false,
      canceled_at: sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : null,
      ...(services.length > 0 ? { services: services.map((row) => row.service) } : {}),
      ...(planLines.length > 0 ? {
        plan_lines: planLines,
        monthly_total_cents: monthlyTotalCents,
        free_addons_per_month: parseInt(sub.metadata?.free_addons_per_month ?? '0', 10) || 0,
        sizes_json: sub.metadata?.sizes_json ? JSON.parse(sub.metadata.sizes_json) : {},
        surcharge_applied: planLines.some((line) => line.surcharge_applied),
        surcharge_cents: planLines.reduce((sum, line) => sum + Number(line.surcharge_cents ?? 0), 0),
      } : {}),
    })
    .eq('stripe_subscription_id', sub.id);

  if (planLines.length > 0) {
    const { data: local } = await supabase
      .from('subscriptions')
      .select('id')
      .eq('stripe_subscription_id', sub.id)
      .maybeSingle();
    if (local?.id) {
      await supabase.rpc('generate_recurring_visits', { _subscription_id: local.id, _horizon_days: 45 });
    }
  }
}

/**
 * Real Stripe state → local plan state. Only paying plans are active: a
 * past_due / unpaid / incomplete plan leaves routing and its visits are held
 * (the subscriptions trigger skips them) until the card clears.
 */
function localStatusFor(sub: Stripe.Subscription): 'active' | 'paused' | 'canceled' {
  switch (sub.status) {
    case 'active':
    case 'trialing':
      return sub.pause_collection ? 'paused' : 'active';
    case 'paused':
    case 'past_due':
    case 'unpaid':
    case 'incomplete':
      return 'paused';
    case 'canceled':
    case 'incomplete_expired':
      return 'canceled';
    default:
      return 'paused';
  }
}

// deno-lint-ignore no-explicit-any
async function handleSubscriptionDeleted(supabase: any, event: Stripe.Event) {
  const sub = event.data.object as Stripe.Subscription;
  await supabase
    .from('subscriptions')
    .update({
      status: 'canceled',
      stripe_status: 'canceled',
      canceled_at: new Date().toISOString(),
    })
    .eq('stripe_subscription_id', sub.id);
}

// deno-lint-ignore no-explicit-any
async function handlePaymentMethodAttached(stripe: Stripe, supabase: any, event: Stripe.Event) {
  const pm = event.data.object as Stripe.PaymentMethod;
  const customerId = typeof pm.customer === 'string' ? pm.customer : pm.customer?.id ?? null;
  if (!customerId) return;

  // Find local subs on this customer and refresh card preview.
  const { data: subs } = await supabase
    .from('subscriptions')
    .select('id, stripe_subscription_id, pause_collection, status, payment_schedule_hold, is_test')
    .eq('stripe_customer_id', customerId);

  if (!subs?.length) return;

  for (const row of subs) {
    if (pm.card?.brand || pm.card?.last4) {
      await supabase
        .from('subscriptions')
        .update({ card_brand: pm.card.brand ?? null, card_last4: pm.card.last4 ?? null, card_exp_month: pm.card.exp_month ?? null, card_exp_year: pm.card.exp_year ?? null })
        .eq('id', row.id);
    }
    // Reactivation: if Stripe paused us due to dunning, unpause now that
    // the customer added a fresh card. Stripe will auto-retry the open invoice.
    if ((row.payment_schedule_hold || row.pause_collection === 'mark_uncollectible') && row.stripe_subscription_id) {
      await stripe.subscriptions.update(row.stripe_subscription_id, { pause_collection: '' });
      await supabase.from('subscriptions').update({ pause_collection: null, status: 'active' }).eq('id', row.id);
      await transitionPaymentSchedule(supabase, row.id, false, row.is_test === true);
    }
  }
}
