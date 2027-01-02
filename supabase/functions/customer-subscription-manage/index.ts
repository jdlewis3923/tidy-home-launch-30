import '../_shared/http.ts'; // bounds every outbound call in this invocation (timeouts)
// Tidy — Customer subscription self-service (cancel / undo cancel / pause / resume)
//
// Auth-gated. The caller's subscription is always resolved from the verified
// JWT's user_id — a subscription id is never accepted from the client.
// Writes go through the service-role client; Stripe is the source of truth.

import Stripe from "https://esm.sh/stripe@17.5.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";
import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { withLogging } from "../_shared/withLogging.ts";
import { resolveStripeCurrentPeriodEnd } from "../_shared/resolve-stripe-current-period-end.ts";
import { cancelRefundCents, monthsUsed } from "../_shared/prepaid-year.ts";
import { stripeSecretKey, stripeSecretKeyFor, stripeModeFor } from "../_shared/stripe-mode.ts";
import { resyncSubscription } from '../_shared/subscription-resync.ts';

// Mode-aware: in test mode this is STRIPE_TEST_SECRET_KEY. Reading
// STRIPE_SECRET_KEY directly made cancel and pause 500 on a test-mode plan.
const STRIPE_SECRET_KEY = stripeSecretKey();
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;


const MAX_PAUSE_DAYS = 60;

const InputSchema = z.object({
  action: z.enum(["cancel", "undo_cancel", "pause", "resume"]),
  resume_on: z.string().min(4).max(40).optional(),
});

Deno.serve(async (req) => {
  const pre = handleCors(req);
  if (pre) return pre;

  if (!STRIPE_SECRET_KEY) {
    return jsonResponse({ ok: false, error: "Stripe not configured" }, 500);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return jsonResponse({ ok: false, error: "unauthorized" }, 401);

  const supabaseAuth = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await supabaseAuth.auth.getUser();
  if (userErr || !userData.user) {
    return jsonResponse({ ok: false, error: "unauthorized" }, 401);
  }
  const userId = userData.user.id;
  // Isolated test accounts manage their test-mode plan with the test key only.
  const accountKey = stripeSecretKeyFor(stripeModeFor(userData.user.email));
  if (!accountKey) return jsonResponse({ ok: false, error: "Stripe not configured" }, 500);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ ok: false, error: "invalid JSON body" }, 400);
  }
  const parsed = InputSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ ok: false, error: parsed.error.flatten().fieldErrors }, 400);
  }
  const { action, resume_on } = parsed.data;

  // Validate pause window before touching Stripe.
  let resumesAtUnix: number | null = null;
  if (action === "pause") {
    if (!resume_on) {
      return jsonResponse({ ok: false, error: "resume_on is required to pause" }, 400);
    }
    const resumeDate = new Date(resume_on.length === 10 ? `${resume_on}T12:00:00Z` : resume_on);
    if (Number.isNaN(resumeDate.getTime())) {
      return jsonResponse({ ok: false, error: "resume_on is not a valid date" }, 400);
    }
    const now = Date.now();
    if (resumeDate.getTime() <= now) {
      return jsonResponse({ ok: false, error: "resume_on must be a future date" }, 400);
    }
    if (resumeDate.getTime() - now > MAX_PAUSE_DAYS * 86_400_000) {
      return jsonResponse(
        { ok: false, error: `A pause can be at most ${MAX_PAUSE_DAYS} days. Pick an earlier restart date.` },
        400,
      );
    }
    resumesAtUnix = Math.floor(resumeDate.getTime() / 1000);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const result = await withLogging({
      source: "stripe",
      event: `customer.subscription.${action}`,
      payload: { user_id: userId, action },
      fn: async () => {
        const { data: sub, error: subErr } = await supabase
          .from("subscriptions")
          .select("id, stripe_subscription_id, status, cancel_at_period_end, pause_collection, billing_period, current_period_start, monthly_total_cents, is_test, payment_schedule_hold, services")
          .eq("user_id", userId)
          .in('status', ['active', 'paused'])
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (subErr) throw new Error(subErr.message);

        if (!sub) {
          return {
            ok: false as const,
            error: "We couldn't find a plan on your account yet.",
          };
        }
        if (!sub.stripe_subscription_id) {
          return {
            ok: false as const,
            error: "Your plan isn't linked to billing yet. Please contact us and we'll sort it out.",
          };
        }

        const stripe = new Stripe(accountKey, {
          apiVersion: "2024-12-18.acacia",
          httpClient: Stripe.createFetchHttpClient(),
        });

        // deno-lint-ignore no-explicit-any
        let stripeParams: any;
        let localPatch: Record<string, unknown>;

        // Prepaid Year cancel: started months are charged at the monthly rate,
        // the rest is refunded at once, and the plan ends now — not at period
        // end. The ledger row makes a replay refund nothing twice.
        if (action === "cancel" && sub.billing_period === "yearly") {
          const periodStart = sub.current_period_start ?? new Date().toISOString();
          const { data: existing } = await supabase
            .from("annual_refunds")
            .select("id, amount_cents")
            .eq("subscription_id", sub.id)
            .eq("current_period_start", periodStart)
            .maybeSingle();

          let refundCents = existing?.amount_cents ?? 0;
          if (!existing) {
            const invoices = await stripe.invoices.list({
              subscription: sub.stripe_subscription_id,
              status: "paid",
              limit: 1,
            });
            const invoice = invoices.data[0];
            const paidCents = invoice?.amount_paid ?? 0;
            const paymentIntent = typeof invoice?.payment_intent === "string"
              ? invoice.payment_intent
              : invoice?.payment_intent?.id ?? null;
            const used = monthsUsed(periodStart, new Date().toISOString());
            refundCents = cancelRefundCents(sub.monthly_total_cents ?? 0, paidCents, used).refund;

            let refundId: string | null = null;
            if (refundCents > 0 && paymentIntent) {
              const refund = await stripe.refunds.create({
                payment_intent: paymentIntent,
                amount: refundCents,
                reason: "requested_by_customer",
              });
              refundId = refund.id;
            }
            const { error: ledgerErr } = await supabase.from("annual_refunds").insert({
              subscription_id: sub.id,
              user_id: userId,
              current_period_start: periodStart,
              stripe_refund_id: refundId,
              paid_cents: paidCents,
              months_used: used,
              amount_cents: refundCents,
              reason: "member_cancel",
            });
            if (ledgerErr) throw new Error(ledgerErr.message);

            await supabase.from("member_notifications").insert({
              user_id: userId,
              kind: "annual_cancel_refund",
              title: "Your prepaid year is canceled",
              body: `We've canceled your plan and refunded $${(refundCents / 100).toFixed(2)} — you only pay for the ${used} month${used === 1 ? "" : "s"} you used at your monthly rate.`,
            });
          }

          await stripe.subscriptions.cancel(sub.stripe_subscription_id);
          const { error: upErr } = await supabase
            .from("subscriptions")
            .update({ status: "canceled", canceled_at: new Date().toISOString(), cancel_at_period_end: false })
            .eq("id", sub.id);
          if (upErr) throw new Error(upErr.message);

          return {
            ok: true as const,
            action,
            refund_cents: refundCents,
            subscription: {
              id: sub.id,
              status: "canceled",
              cancel_at_period_end: false,
              pause_collection: sub.pause_collection ?? null,
              current_period_end: null,
            },
          };
        }

        switch (action) {
          case "cancel":
            stripeParams = { cancel_at_period_end: true };
            localPatch = { cancel_at_period_end: true, canceled_at: new Date().toISOString() };
            break;
          case "undo_cancel":
            stripeParams = { cancel_at_period_end: false };
            localPatch = { cancel_at_period_end: false, canceled_at: null };
            break;
          case "pause":
            stripeParams = { pause_collection: { behavior: "void", resumes_at: resumesAtUnix } };
            localPatch = { pause_collection: "void", status: "paused" };
            break;
          case "resume":
            if (sub.payment_schedule_hold) return { ok: false as const, error: 'Please settle the failed payment before resuming visits.' };
            stripeParams = { pause_collection: "" };
            localPatch = { pause_collection: null, status: "active", paused_until: null, schedule_resume_on: new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) };
            break;
        }

        const updated = await stripe.subscriptions.update(sub.stripe_subscription_id, stripeParams);

        // Stripe holds the truth for the pause window — mirror resumes_at server-side.
        if (action === "pause") {
          const resumesAt = updated.pause_collection?.resumes_at ?? resumesAtUnix;
          localPatch.paused_until = resumesAt
            ? new Date(resumesAt * 1000).toISOString()
            : null;
        }


        const { error: upErr } = await supabase
          .from("subscriptions")
          .update(localPatch)
          .eq("id", sub.id);
        if (upErr) throw new Error(upErr.message);

        // Measurement (owner brief Jan 1 2027): self-serve plan changes and cancellations.
        await supabase.from('account_events').insert({ user_id: userId, event: action === 'cancel' ? 'canceled' : action === 'undo_cancel' ? 'cancel_undone' : action === 'pause' ? 'paused' : 'resumed',
          meta: { stage: 'plan', services: sub.services ?? [], monthly_cents: sub.monthly_total_cents ?? null }, is_test: sub.is_test === true }).then(() => {}, () => {});
        if (action === 'pause' || action === 'resume') await resyncSubscription(sub.id, sub.is_test === true, sub.is_test === true && req.headers.get('x-audit-skip-connecteam') === 'true');
        return {
          ok: true as const,
          action,
          subscription: {
            id: sub.id,
            status: (localPatch.status as string | undefined) ?? sub.status,
            cancel_at_period_end: updated.cancel_at_period_end,
            pause_collection: localPatch.pause_collection ?? null,
            current_period_end: resolveStripeCurrentPeriodEnd(updated),
          },
        };
      },
    });

    return jsonResponse(result, result.ok ? 200 : 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    console.error("[customer-subscription-manage] failed", message);
    return jsonResponse({ ok: false, error: message }, 500);
  }
});
