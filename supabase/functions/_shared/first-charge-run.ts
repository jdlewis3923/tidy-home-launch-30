// First charge after the first completed visit (owner, Dec 21 2026). Rides the hourly
// assisted-reservation tick. Rules in `deferred-charge`: charge 24 hours after the first completed
// visit, hold for a rating of 3 or lower or a redo requested in those 24 hours, and keep Stripe's
// trial ahead of the visit so Stripe never charges on its own. Money moves only through Stripe's
// own subscription invoice; a held charge waits for the owner (admin_release_first_charge).
import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { stripeSecretKeyFor, stripeModeConflictFor, type StripeMode } from './stripe-mode.ts';
import { writeAlert } from './alerts.ts';
import { deferredTrialEnd, firstChargeDecision, readDeferred, trialNeedsExtension } from './deferred-charge.ts';
import { correctionDecision, findCorrection, type PriceCorrection } from './price-correction.ts';

const clients = new Map<StripeMode, Stripe | null>();
function stripeFor(mode: StripeMode): Stripe | null {
  if (!clients.has(mode)) {
    const key = stripeSecretKeyFor(mode);
    clients.set(mode, key && !stripeModeConflictFor(mode) ? new Stripe(key, { apiVersion: '2024-12-18.acacia', httpClient: Stripe.createFetchHttpClient() }) : null);
  }
  return clients.get(mode) ?? null;
}

// deno-lint-ignore no-explicit-any
export async function runFirstCharges(admin: any, now = new Date(), dryRun = false, only?: { userId: string }) {
  let q = admin.from('subscriptions')
    .select('id,user_id,stripe_subscription_id,stripe_customer_id,is_test,first_charge_hold,card_confirmed_at,status')
    .eq('first_charge_deferred', true).is('first_charge_at', null).not('card_confirmed_at', 'is', null).not('stripe_subscription_id', 'is', null).in('status', ['active', 'paused']);
  // `only` (owner acceptance) limits a run to one member, so a test never touches another plan.
  if (only) q = q.eq('user_id', only.userId);
  const { data: subs, error } = await q.limit(200);
  if (error) throw new Error(`first charge read failed: ${error.message}`);
  const out = { checked: subs?.length ?? 0, charged: 0, held: 0, extended: 0, failed: 0, plan: [] as unknown[] };

  // deno-lint-ignore no-explicit-any
  for (const s of (subs ?? []) as any[]) {
    try {
      // The first completed visit: Jobber is the schedule of record; website visits cover plans Jobber does not hold.
      const [{ data: jv }, { data: sv }] = await Promise.all([
        admin.from('jobber_visits').select('id,completed_at,rating').eq('user_id', s.user_id).eq('is_test', !!s.is_test).gte('completed_at', s.card_confirmed_at).eq('status', 'complete').is('deleted_at', null).not('completed_at', 'is', null).order('completed_at').limit(1).maybeSingle(),
        admin.from('visits').select('id,completed_at').eq('subscription_id', s.id).eq('is_sample', false).eq('status', 'complete').not('completed_at', 'is', null).order('completed_at').limit(1).maybeSingle(),
      ]);
      const first = [jv, sv].filter(Boolean).sort((a, b) => String(a.completed_at).localeCompare(String(b.completed_at)))[0] ?? null;
      let rating: number | null = first && 'rating' in first && first.rating != null ? Number(first.rating) : null;
      let redoAt: string | null = null;
      if (first) {
        const [{ data: stars }, { data: redo }] = await Promise.all([
          admin.from('visit_ratings').select('stars,rating').eq('visit_id', first.id).limit(1).maybeSingle(),
          admin.from('redo_requests').select('requested_at').eq('user_id', s.user_id).gte('requested_at', first.completed_at).order('requested_at').limit(1).maybeSingle(),
        ]);
        const given = stars?.stars ?? stars?.rating;
        if (given != null) rating = rating == null ? Number(given) : Math.min(rating, Number(given));
        redoAt = redo?.requested_at ?? null;
      }
      const decision = firstChargeDecision({ completedAt: first?.completed_at ?? null, rating, redoRequestedAt: redoAt, hold: s.first_charge_hold, now });
      if (dryRun) { out.plan.push({ subscription_id: s.id, decision, first_completed_at: first?.completed_at ?? null, rating, redo_at: redoAt }); continue; }

      const stripe = stripeFor(s.is_test ? 'test' : 'live');
      if (!stripe) throw new Error('stripe_not_configured');
      const sub = await stripe.subscriptions.retrieve(s.stripe_subscription_id);
      // Already out of trial (charged by an earlier run whose write was lost, or ended by hand): record it and stop.
      if (sub.status !== 'trialing') {
        if (sub.status === 'active' || sub.status === 'past_due') await admin.from('subscriptions').update({ first_charge_at: now.toISOString() }).eq('id', s.id).is('first_charge_at', null);
        continue;
      }

      if (decision.action === 'charge') {
        const d = readDeferred(sub.metadata as Record<string, string>);
        const customer = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
        // One-time first-visit extras join the first real invoice; the key makes a retried run add each once.
        for (const [i, line] of d.lines.entries()) {
          await stripe.invoiceItems.create({ customer, subscription: sub.id, price: line.price, quantity: line.quantity ?? 1, ...(line.tax_rates?.length ? { tax_rates: line.tax_rates } : {}) }, { idempotencyKey: `first-charge-item:${sub.id}:${i}` });
        }
        // deno-lint-ignore no-explicit-any
        const params: any = { trial_end: 'now', proration_behavior: 'none' };
        if (d.coupon) params.discounts = [{ coupon: d.coupon }];
        let usedCorrection: { all: PriceCorrection[]; id: string } | null = null;
        // Owner-approved pricing correction (e.g. a quote error Tidy honors): the first month is exactly the approved
        // amount. Its one-time coupon replaces the founding coupon (the approved amount already includes it).
        const { data: pcRow } = await admin.from('app_settings').select('value').eq('key', 'pricing_corrections').maybeSingle();
        const corrections = (Array.isArray(pcRow?.value) ? pcRow.value : []) as PriceCorrection[];
        if (corrections.some((c) => c.status === 'active')) {
          const [{ data: res }, authUser] = await Promise.all([
            admin.from('reservations').select('phone,email').eq('user_id', s.user_id).limit(10),
            admin.auth.admin.getUserById(s.user_id).then((r: { data: { user: { email?: string; phone?: string } | null } }) => r.data?.user ?? null).catch(() => null),
          ]);
          const pc = findCorrection(corrections, {
            phones: [...(res ?? []).map((r: { phone: string | null }) => r.phone), authUser?.phone ?? null],
            emails: [...(res ?? []).map((r: { email: string | null }) => r.email), authUser?.email ?? null],
          });
          if (pc) {
            // deno-lint-ignore no-explicit-any
            const planSubtotal = (sub.items?.data ?? []).reduce((t: number, it: any) => t + (it.price?.unit_amount ?? 0) * (it.quantity ?? 1), 0);
            const verdict = correctionDecision(pc, planSubtotal);
            if (verdict.action === 'hold') {
              await admin.from('subscriptions').update({ first_charge_hold: 'price_correction_review' }).eq('id', s.id);
              await writeAlert(admin, { level: 'action', category: 'money', tier: 'urgent', title: 'First charge held: approved price correction',
                body: `This member has an approved first-month price of $${pc.first_month_cents / 100}, but ${verdict.reason}. Nothing is charged until you release it in Bookings.`,
                what: 'Approved price correction needs your review before the first charge.', why_today: 'The member is due for the first charge.', if_ignored: 'The plan stays unbilled.',
                action_label: 'Open bookings', action_url: '/admin/reservations', dedupe_key: `price_correction_hold:${s.id}`, context: { subscription_id: s.id, correction_id: pc.id, is_test: !!s.is_test } });
              out.held++;
              continue;
            }
            const coupon = await stripe.coupons.create({ amount_off: verdict.amount_off_cents, currency: 'usd', duration: 'once', max_redemptions: 1, name: 'Approved pricing correction', metadata: { correction_id: pc.id, subscription: sub.id } }, { idempotencyKey: `price-correction:${pc.id}:${sub.id}` });
            params.discounts = [{ coupon: coupon.id }];
            // An approved first-month price is exact: the appreciation 10% waits for month two.
            if ((sub.metadata as Record<string, string>)?.appreciation === 'on') params.metadata = { appreciation: 'month_2' };
            usedCorrection = { all: corrections, id: pc.id };
          }
        }
        await stripe.subscriptions.update(sub.id, params, { idempotencyKey: `first-charge:${sub.id}${usedCorrection ? ':pc' : ''}` });
        // Marked used only after Stripe accepted the charge, so a failed run retries with the correction intact.
        if (usedCorrection) {
          const uc = usedCorrection;
          await admin.from('app_settings').update({ value: uc.all.map((c) => (c.id === uc.id ? { ...c, status: 'used', used_on_subscription: s.id } : c)) }).eq('key', 'pricing_corrections');
        }
        await admin.from('subscriptions').update({ first_charge_at: now.toISOString(), first_charge_hold: null }).eq('id', s.id);
        await admin.from('admin_alerts').update({ resolved_at: now.toISOString() }).eq('dedupe_key', `first_charge_hold:${s.id}`).is('resolved_at', null).then(() => {}, () => {});
        out.charged++;
        continue;
      }

      if (decision.action === 'hold' && s.first_charge_hold !== decision.reason) {
        await admin.from('subscriptions').update({ first_charge_hold: decision.reason }).eq('id', s.id);
        const why = decision.reason === 'low_rating' ? `the first visit was rated ${rating} of 5` : 'a redo was requested within 24 hours of the first visit';
        await writeAlert(admin, { level: 'action', category: 'money', tier: 'urgent', title: 'First charge on hold',
          body: `A member's first charge is on hold because ${why}. Nothing is charged until you release it in Bookings.`,
          what: `First charge held: ${why}.`, why_today: 'The member has not been charged for the first visit.', if_ignored: 'The plan stays unbilled.',
          action_label: 'Open bookings', action_url: '/admin/reservations', dedupe_key: `first_charge_hold:${s.id}`, context: { subscription_id: s.id, user_id: s.user_id, reason: decision.reason, is_test: !!s.is_test } });
        out.held++;
      }
      // Still waiting (no completed visit, inside the 24 hours, or on hold): keep Stripe's trial ahead of us.
      if (trialNeedsExtension(sub.trial_end, now)) {
        await stripe.subscriptions.update(sub.id, { trial_end: deferredTrialEnd(null, now), proration_behavior: 'none' });
        out.extended++;
      }
    } catch (e) {
      out.failed++;
      console.error('[first-charge-run]', s.id, e instanceof Error ? e.message : String(e));
      await writeAlert(admin, { level: 'warning', category: 'money', title: 'First charge could not be processed', body: `The first charge check failed for one member and will retry on the next hourly check. ${e instanceof Error ? e.message.slice(0, 200) : ''}`, action_label: 'Open bookings', action_url: '/admin/reservations', dedupe_key: `first_charge_failed:${s.id}`, context: { subscription_id: s.id, is_test: !!s.is_test } });
    }
  }
  return out;
}
