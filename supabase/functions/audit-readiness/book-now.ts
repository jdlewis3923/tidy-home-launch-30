// Book now acceptance (owner-only, Stripe TEST keys, isolated agent-test accounts and test bookings only).
// Every step refuses a booking that is not a test row or an account that is not agent-test+<id>@example.com.
// Nothing here sends a text or an email: the first-visit run is called in its test mode, which returns what it would send.
// deno-lint-ignore-file no-explicit-any
import type Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { isIsolatedTestAccount } from '../_shared/stripe-mode.ts';
import { runFirstVisitSteps } from '../_shared/first-visit-run.ts';
import { runFirstCharges } from '../_shared/first-charge-run.ts';
import { visitStart } from '../_shared/first-visit-timing.ts';

const need = (error: any) => { if (error) throw new Error(error.message ?? String(error)); };
async function testBooking(db: any, id: string) {
  const { data: r, error } = await db.from('reservations').select('*').eq('id', id).maybeSingle(); need(error);
  if (!r || r.is_test_row !== true || !isIsolatedTestAccount(r.email)) throw new Error('not_a_test_booking');
  return r;
}
async function testUser(db: any, userId: string) {
  const u = await db.auth.admin.getUserById(userId); need(u.error);
  if (!isIsolatedTestAccount(u.data.user?.email)) throw new Error('not_isolated');
  return u.data.user!;
}

/** The account a customer would create from the card link, plus the verified lawn size the owner's review would record. */
export async function prepare(db: any, reservationId: string) {
  const r = await testBooking(db, reservationId);
  const password = `Tidy-${crypto.randomUUID()}-aA1`;
  const made = await db.auth.admin.createUser({ email: r.email, password, email_confirm: true }); need(made.error);
  if ((r.services ?? []).includes('lawn')) need((await db.from('reservations').update({ lawn_verified_at: new Date().toISOString(), lawn_verified_size: '1', lawn_size_confirmation: null }).eq('id', r.id)).error);
  await db.from('profiles').update({ first_name: r.first_name, last_name: r.last_name, address_line1: r.street, city: 'Miami', zip: r.zip, language: 'en', sms_opt_in: false }).eq('user_id', made.data.user!.id);
  return { user_id: made.data.user!.id, email: r.email, password };
}

/** One hourly first-visit check for this test booking as if it ran `hours_before` the visit. Claims the step; sends nothing. */
export async function visitStep(db: any, reservationId: string, hoursBefore: number) {
  const r = await testBooking(db, reservationId);
  if (!r.first_visit_on) throw new Error('first_visit_not_confirmed');
  const now = new Date(visitStart(String(r.first_visit_on), r.assigned_window).getTime() - hoursBefore * 3_600_000);
  const out = await runFirstVisitSteps(db, now, false, { reservationId: r.id });
  const { data: after } = await db.from('reservations').select('status,invite_token,first_visit_on,assigned_day,assigned_window').eq('id', r.id).maybeSingle();
  const { data: ledger } = await db.from('reservation_visit_sends').select('kind,state,detail').eq('reservation_id', r.id).order('created_at');
  return { simulated_time: now.toISOString(), hours_before_visit: hoursBefore, run: out, booking: after, ledger };
}

/** The card step of the embedded form: confirm the waiting setup with Stripe's test Visa (4242). */
export async function confirmCard(stripe: Stripe, db: any, userId: string, subscriptionId: string) {
  await testUser(db, userId);
  const sub = await stripe.subscriptions.retrieve(subscriptionId, { expand: ['pending_setup_intent'] });
  if (sub.livemode || sub.metadata?.user_id !== userId) throw new Error('not_this_test_subscription');
  const si = sub.pending_setup_intent as any;
  if (!si || typeof si === 'string') throw new Error(`no_pending_setup:${sub.status}`);
  const done = si.status === 'succeeded' ? si : await stripe.setupIntents.confirm(si.id, { payment_method: 'pm_card_visa', return_url: 'https://jointidy.co/welcome' });
  return { setup_status: done.status, subscription_status: sub.status };
}

export async function read(stripe: Stripe, db: any, userId: string) {
  const user = await testUser(db, userId);
  const { data: subs } = await db.from('subscriptions').select('id,status,is_test,services,monthly_total_cents,stripe_subscription_id,stripe_customer_id,first_charge_deferred,card_confirmed_at,first_charge_at,first_charge_hold').eq('user_id', userId);
  const { data: bookings } = await db.from('reservations').select('id,status,first_visit_on,is_test_row').eq('email', user.email);
  const { data: visits } = await db.from('visits').select('id,service,visit_date,status,assigned_pro_id').eq('user_id', userId).order('visit_date').limit(5);
  const out: any = { email: user.email, plan: subs?.[0] ?? null, plans: subs?.length ?? 0, bookings, visits };
  const customers = await stripe.customers.list({ email: user.email!, limit: 5 });
  out.stripe = [];
  for (const c of customers.data) {
    const [list, invoices, charges] = await Promise.all([stripe.subscriptions.list({ customer: c.id, status: 'all', limit: 10 }), stripe.invoices.list({ customer: c.id, limit: 20 }), stripe.charges.list({ customer: c.id, limit: 20 })]);
    out.stripe.push({ customer: c.id, livemode: c.livemode,
      subscriptions: list.data.map((s: any) => ({ id: s.id, status: s.status, trial_end: s.trial_end ? new Date(s.trial_end * 1000).toISOString() : null, card_on_plan: !!s.default_payment_method, deferred: s.metadata?.first_charge_deferred ?? null })),
      invoices: invoices.data.map((i: any) => ({ status: i.status, total: i.total, amount_paid: i.amount_paid, reason: i.billing_reason })),
      charged_cents: charges.data.filter((ch: any) => ch.paid && !ch.refunded).reduce((n: number, ch: any) => n + ch.amount, 0) });
  }
  return out;
}

/** Marks the member's first visit complete (a test Jobber visit, the schedule of record), with an optional rating or redo request. */
export async function completeVisit(db: any, userId: string, rating?: number, redo?: boolean) {
  await testUser(db, userId);
  const { data: sub, error } = await db.from('subscriptions').select('id,is_test,card_confirmed_at').eq('user_id', userId).maybeSingle(); need(error);
  if (!sub?.is_test || !sub.card_confirmed_at) throw new Error('no_confirmed_test_plan');
  const completedAt = new Date().toISOString();
  const email = (await db.auth.admin.getUserById(userId)).data.user?.email ?? '';
  const { data: booked } = await db.from('reservations').select('first_visit_on').eq('email', email).eq('is_test_row', true).not('first_visit_on', 'is', null).limit(1).maybeSingle();
  const firstVisitOn = String(booked?.first_visit_on ?? completedAt).slice(0, 10);
  let redoRow: unknown = null;
  if (redo) {
    let { data: v } = await db.from('visits').select('id').eq('user_id', userId).order('visit_date').limit(1).maybeSingle();
    if (!v) {
      // Jobber owns this plan's schedule, so the website holds no visit row; a redo request needs one to point at.
      const made = await db.from('visits').insert({ user_id: userId, subscription_id: sub.id, service: 'lawn', visit_date: firstVisitOn, status: 'scheduled' }).select('id').single(); need(made.error);
      v = made.data;
    }
    const made = await db.from('redo_requests').insert({ visit_id: v.id, user_id: userId, source: 'dashboard', note: 'Book now acceptance test', is_test_row: true, requested_at: new Date(Date.parse(completedAt) + 2 * 3_600_000).toISOString() }).select('id,requested_at').single(); need(made.error);
    redoRow = made.data;
  }
  const jv = await db.from('jobber_visits').insert({ jobber_visit_id: `booknow-test-${crypto.randomUUID()}`, user_id: userId, is_test: true, status: 'complete', completed_at: completedAt, ...(rating ? { rating } : {}) }).select('id,status,completed_at,rating').single(); need(jv.error);
  return { visit: jv.data, redo: redoRow };
}

/** One hourly first-charge check for this member only, as if it ran `hours_after` the completed visit. */
export async function chargeRun(db: any, userId: string, hoursAfter: number) {
  await testUser(db, userId);
  const { data: jv } = await db.from('jobber_visits').select('completed_at').eq('user_id', userId).eq('is_test', true).eq('status', 'complete').order('completed_at').limit(1).maybeSingle();
  const now = new Date((jv?.completed_at ? Date.parse(jv.completed_at) : Date.now()) + hoursAfter * 3_600_000);
  const plan = await runFirstCharges(db, now, true, { userId });
  const run = await runFirstCharges(db, now, false, { userId });
  const { data: sub } = await db.from('subscriptions').select('first_charge_at,first_charge_hold').eq('user_id', userId).maybeSingle();
  const { data: alerts } = await db.from('admin_alerts').select('title,body,tier,resolved_at').eq('context->>user_id', userId);
  return { simulated_time: now.toISOString(), hours_after_visit: hoursAfter, decision: (plan.plan[0] as any)?.decision ?? null, run: { ...run, plan: undefined }, plan_row: sub, owner_alerts: alerts };
}

/** Rows the account cleanup does not reach: held-charge alerts, release notes, ratings and the test bookings themselves. */
export async function cleanupExtras(db: any) {
  const { data: users } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const ids = (users?.users ?? []).filter((u: any) => isIsolatedTestAccount(u.email)).map((u: any) => u.id as string);
  const out: Record<string, unknown> = { accounts: ids.length };
  if (ids.length) {
    const { data: subs } = await db.from('subscriptions').select('id').in('user_id', ids);
    const subIds = (subs ?? []).map((s: any) => s.id as string);
    const a = await db.from('admin_alerts').delete().in('context->>user_id', ids).select('id'); out.alerts = a.data?.length ?? a.error?.message;
    if (subIds.length) { const w = await db.from('admin_workday_events').delete().in('metadata->>subscription_id', subIds).select('id'); out.workday_events = w.data?.length ?? w.error?.message; }
    const { data: jv } = await db.from('jobber_visits').select('id').in('user_id', ids);
    if (jv?.length) await db.from('visit_ratings').delete().in('visit_id', jv.map((v: any) => v.id));
  }
  const { data: rs } = await db.from('reservations').select('id').eq('is_test_row', true).like('email', 'agent-test+booknow-%@example.com');
  const rids = (rs ?? []).map((r: any) => r.id as string);
  if (rids.length) {
    await db.from('admin_workday_events').delete().in('metadata->>reservation_id', rids);
    const s = await db.from('reservation_visit_sends').delete().in('reservation_id', rids).select('kind'); out.visit_sends = s.data?.length ?? s.error?.message;
  }
  out.test_bookings = rids;
  return out;
}

/** Price-correction acceptance on Stripe TEST: an isolated account on the Estate monthly test price, an approved
 *  correction keyed to its email, a completed visit, then the real first-charge run. Returns the first invoice and
 *  removes the probe correction. Run booknow_cleanup afterwards for the account and Stripe test objects. */
export async function correctionProbe(stripe: Stripe, db: any, firstMonthCents = 22900) {
  const email = `agent-test+booknow-pc-${crypto.randomUUID()}@example.com`;
  const made = await db.auth.admin.createUser({ email, password: `Tidy-${crypto.randomUUID()}-aA1`, email_confirm: true }); need(made.error);
  const userId = made.data.user!.id as string;
  const { data: cat } = await db.from('stripe_catalog').select('stripe_price_id_test,price_cents').eq('canon_key', 'clean_estate_monthly').eq('active', true).maybeSingle();
  if (!cat?.stripe_price_id_test) throw new Error('estate_test_price_missing');
  const customer = await stripe.customers.create({ email, metadata: { user_id: userId, is_test: 'true' } });
  if (customer.livemode) throw new Error('not_test_mode');
  const pm = await stripe.paymentMethods.attach('pm_card_visa', { customer: customer.id });
  await stripe.customers.update(customer.id, { invoice_settings: { default_payment_method: pm.id } });
  const ins = await db.from('subscriptions').insert({ user_id: userId, stripe_customer_id: customer.id, is_test: true, status: 'active', first_charge_deferred: true, card_confirmed_at: new Date(Date.now() - 3_600_000).toISOString(), services: ['cleaning'], monthly_total_cents: cat.price_cents }).select('id').single(); need(ins.error);
  const sub = await stripe.subscriptions.create({ customer: customer.id, items: [{ price: cat.stripe_price_id_test }], trial_end: Math.floor(Date.now() / 1000) + 7 * 86400, default_payment_method: pm.id, metadata: { user_id: userId, first_charge_deferred: 'true' } });
  need((await db.from('subscriptions').update({ stripe_subscription_id: sub.id }).eq('id', ins.data.id)).error);
  const probeId = `pc-probe-${crypto.randomUUID().slice(0, 8)}`;
  const readPc = async () => { const { data } = await db.from('app_settings').select('value').eq('key', 'pricing_corrections').maybeSingle(); return (Array.isArray(data?.value) ? data.value : []) as any[]; };
  need((await db.from('app_settings').update({ value: [...await readPc(), { id: probeId, email, phone: null, first_month_cents: firstMonthCents, monthly_cents: cat.price_cents, status: 'active', approved_by: 'probe', reason: 'Stripe test probe' }] }).eq('key', 'pricing_corrections')).error);
  try {
    const visit = await completeVisit(db, userId);
    const charge = await chargeRun(db, userId, 25);
    const invoices = await stripe.invoices.list({ subscription: sub.id, limit: 5 });
    const after = await stripe.subscriptions.retrieve(sub.id);
    const pcAfter = (await readPc()).find((c) => c.id === probeId);
    return { user_id: userId, visit, charge, subscription_status: after.status, plan_subtotal_cents: cat.price_cents, expected_first_month_cents: firstMonthCents,
      invoices: invoices.data.map((i: any) => ({ total: i.total, subtotal: i.subtotal, amount_paid: i.amount_paid, status: i.status, reason: i.billing_reason, discounts: (i.total_discount_amounts ?? []).map((d: any) => d.amount) })),
      correction_status_after: pcAfter?.status ?? null, next_invoice_cents: cat.price_cents };
  } finally {
    await db.from('app_settings').update({ value: (await readPc()).filter((c) => c.id !== probeId) }).eq('key', 'pricing_corrections');
  }
}
