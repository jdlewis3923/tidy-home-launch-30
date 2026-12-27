// Tidy Appreciation billing acceptance — Stripe TEST keys and test clocks only, isolated agent-test customers.
// start: builds each scenario exactly as checkout/webhook code does, pays month one, then advances each clock past
// the first renewal. read: compares month-one and month-two invoices to the expected amounts, then removes everything.
// deno-lint-ignore-file no-explicit-any
import type Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { APPRECIATION_PERCENT, appreciationAfterPaid, appreciationBillingAction, appreciationSweep, applyToSubscription, endOnSubscription, ensureAppreciationCoupon } from '../_shared/appreciation.ts';

const CLOCK = 'Tidy appreciation audit';
const pct = (c: number) => c - Math.round(c * APPRECIATION_PERCENT / 100);
const KEYS = ['clean_1_monthly', 'clean_1_biweekly', 'lawn_1_monthly', 'lawn_2_monthly', 'car_wash_plan_sedan'];

type Scenario = { id: string; label: string; keys: string[]; intro?: boolean; referral?: number; trial?: boolean };
const SCENARIOS: Scenario[] = [
  { id: 'A', label: 'No intro credit · Home S1 every 2 weeks · 10% from month one', keys: ['clean_1_biweekly'] },
  { id: 'B', label: '$50 credit · Lawn S2 monthly · 10% starts month two', keys: ['lawn_2_monthly'], intro: true },
  { id: 'B0', label: '$50 credit covers a $45 plan ($0 month one) · Lawn S1 monthly · 10% starts month two', keys: ['lawn_1_monthly'], intro: true },
  { id: 'C', label: 'Bundle · Home S1 + Lawn S1 monthly · 10% on the whole recurring bill', keys: ['clean_1_monthly', 'lawn_1_monthly'] },
  { id: 'D', label: 'Earned $10 referral credit still applies on top · Car Shine Wash sedan', keys: ['car_wash_plan_sedan'], referral: 1000 },
  { id: 'E', label: 'Card saved now, charged after the first visit (trial) · Home S1 monthly · 10% on the first real charge', keys: ['clean_1_monthly'], trial: true },
];

async function introCoupon(stripe: Stripe) {
  try { return (await stripe.coupons.retrieve('audit_intro_50')).id; } catch (_) { /* create */ }
  return (await stripe.coupons.create({ id: 'audit_intro_50', amount_off: 5000, currency: 'usd', duration: 'once', name: 'AUDIT $50 introductory credit' })).id;
}

export async function start(stripe: Stripe, db: any) {
  const { data: rows, error } = await db.from('stripe_catalog').select('canon_key,price_cents,stripe_price_id_test').in('canon_key', KEYS).eq('active', true);
  if (error) throw new Error(error.message);
  const price = new Map<string, { cents: number; id: string }>((rows ?? []).filter((r: any) => r.stripe_price_id_test).map((r: any) => [r.canon_key, { cents: r.price_cents, id: r.stripe_price_id_test }]));
  for (const k of KEYS) if (!price.has(k)) throw new Error(`test_catalog_missing:${k}`);
  const appr = await ensureAppreciationCoupon(stripe);
  const intro = await introCoupon(stripe);
  const now = Math.floor(Date.now() / 1000);
  const out: any[] = [];
  for (const sc of SCENARIOS) {
    const clock = await stripe.testHelpers.testClocks.create({ frozen_time: now, name: CLOCK });
    const visa = await stripe.paymentMethods.create({ type: 'card', card: { token: 'tok_visa' } });
    const customer = await stripe.customers.create({ email: `agent-test+appr-${sc.id.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}@example.com`, test_clock: clock.id, payment_method: visa.id, invoice_settings: { default_payment_method: visa.id }, metadata: { tidy_audit: 'appreciation', scenario: sc.id } });
    if (sc.referral) await stripe.customers.createBalanceTransaction(customer.id, { amount: -sc.referral, currency: 'usd', description: 'AUDIT earned referral credit' });
    const recurring = sc.keys.reduce((n, k) => n + price.get(k)!.cents, 0);
    // Same rule as checkout: intro credit first → 10% waits (metadata month_2); otherwise the 10% coupon goes on now.
    const params: any = { customer: customer.id, items: sc.keys.map((k) => ({ price: price.get(k)!.id, quantity: 1 })), default_payment_method: visa.id, metadata: { tidy_audit: 'appreciation', scenario: sc.id } };
    if (sc.intro) { params.discounts = [{ coupon: intro }]; params.metadata.appreciation = 'month_2'; }
    else { params.discounts = [{ coupon: appr }]; params.metadata.appreciation = 'on'; }
    if (sc.trial) params.trial_end = now + 2 * 3600;
    const sub = await stripe.subscriptions.create(params);
    // The webhook step after month one is paid (no local plan exists for audit customers, so it is called directly).
    if (sc.intro) await appreciationAfterPaid(stripe, db, await stripe.subscriptions.retrieve(sub.id), '00000000-0000-0000-0000-000000000000', 'subscription_create');
    out.push({ scenario: sc.id, label: sc.label, clock: clock.id, customer: customer.id, subscription: sub.id, recurring_cents: recurring });
    // Advance past the first renewal (and past the trial for E).
    await stripe.testHelpers.testClocks.advance(clock.id, { frozen_time: (sub.current_period_end ?? now) + 3 * 86400 + (sc.trial ? 31 * 86400 : 0) });
  }
  return { scenarios: out, note: 'Clocks are advancing; call appreciation_read in a minute.' };
}

export async function read(stripe: Stripe) {
  const clocks = await stripe.testHelpers.testClocks.list({ limit: 100 });
  const mine = clocks.data.filter((c: any) => c.name === CLOCK);
  const results: any[] = [];
  for (const c of mine) {
    if (c.status !== 'ready') { results.push({ clock: c.id, status: c.status }); continue; }
    const customers = await stripe.customers.list({ test_clock: c.id, limit: 1 } as any);
    const cust = customers.data[0];
    if (!cust || cust.livemode || cust.metadata?.tidy_audit !== 'appreciation') continue;
    const inv = (await stripe.invoices.list({ customer: cust.id, limit: 10 })).data.sort((a: any, b: any) => a.created - b.created);
    const sc = SCENARIOS.find((x) => x.id === cust.metadata.scenario)!;
    const real = inv.filter((i: any) => !(sc.trial && i.billing_reason === 'subscription_create' && i.total === 0));
    const [m1, m2] = real;
    const sub = m1?.subtotal ?? 0;
    const want1 = sc.intro ? Math.max(sub - 5000, 0) : pct(sub);
    const want2 = pct(m2?.subtotal ?? sub);
    const due1 = sc.referral ? Math.max(want1 - sc.referral, 0) : want1;
    const checks = {
      month_one_total: { got: m1?.total ?? null, want: want1, pass: m1?.total === want1 },
      month_one_charged: { got: m1?.amount_due ?? null, want: due1, pass: m1?.amount_due === due1 },
      month_two_total: { got: m2?.total ?? null, want: want2, pass: m2?.total === want2 },
      paid: { pass: real.slice(0, 2).every((i: any) => i.status === 'paid') },
    };
    results.push({ scenario: sc.id, label: sc.label, recurring_cents: sub, checks, pass: Object.values(checks).every((c: any) => c.pass),
      invoices: real.map((i: any) => ({ reason: i.billing_reason, subtotal: i.subtotal, total: i.total, amount_due: i.amount_due, status: i.status })) });
  }
  return { results };
}

export async function cleanup(stripe: Stripe) {
  const clocks = await stripe.testHelpers.testClocks.list({ limit: 100 });
  const removed: string[] = [];
  for (const c of clocks.data) if (c.name === CLOCK) { await stripe.testHelpers.testClocks.del(c.id); removed.push(c.id); }
  return { clocks_removed: removed.length };
}

/** One record per member, enforced by the database. Uses a throwaway agent-test account, deleted afterwards. */
export async function onePerMember(db: any) {
  const email = `agent-test+appr-db-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const made = await db.auth.admin.createUser({ email, password: `Tidy-${crypto.randomUUID()}-aA1`, email_confirm: true });
  if (made.error) throw new Error(made.error.message);
  const uid = made.data.user!.id;
  try {
    const first = await db.from('member_appreciation').insert({ user_id: uid, category: 'veteran' });
    const second = await db.from('member_appreciation').insert({ user_id: uid, category: 'senior_55' });
    const { data: left } = await db.from('member_appreciation').select('category').eq('user_id', uid);
    return { first_ok: !first.error, second_refused: !!second.error, records: left?.length ?? 0, kept: left?.[0]?.category ?? null };
  } finally { await db.auth.admin.deleteUser(uid); }
}

/**
 * Full member workflow (Stripe TEST): an isolated agent-test member's plan carries the same metadata checkout writes
 * (user_id, services_json, appreciation month_2). Stripe's own invoice.paid event goes to the real stripe-webhook,
 * which seeds the member's plan and attaches the 10%. W1 = $45 lawn with the $50 credit ($0 month one, real webhook).
 * W2 = missed event: no user_id in metadata, so the webhook cannot place it; the daily sweep must attach it.
 */
export async function webhookStart(stripe: Stripe, db: any) {
  const { data: row } = await db.from('stripe_catalog').select('price_cents,stripe_price_id_test').eq('canon_key', 'lawn_1_monthly').eq('active', true).maybeSingle();
  if (!row?.stripe_price_id_test) throw new Error('test_catalog_missing:lawn_1_monthly');
  const intro = await introCoupon(stripe);
  const now = Math.floor(Date.now() / 1000);
  const out: any[] = [];
  for (const id of ['W1', 'W2']) {
    const email = `agent-test+appr-${id.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}@example.com`;
    const made = await db.auth.admin.createUser({ email, password: `Tidy-${crypto.randomUUID()}-aA1`, email_confirm: true });
    if (made.error) throw new Error(made.error.message);
    const uid = made.data.user!.id;
    await db.from('member_appreciation').insert({ user_id: uid, category: 'veteran', starts: 'month_2' });
    const clock = await stripe.testHelpers.testClocks.create({ frozen_time: now, name: CLOCK });
    const visa = await stripe.paymentMethods.create({ type: 'card', card: { token: 'tok_visa' } });
    const customer = await stripe.customers.create({ email, test_clock: clock.id, payment_method: visa.id, invoice_settings: { default_payment_method: visa.id }, metadata: { tidy_audit: 'appreciation', scenario: id } });
    const meta: Record<string, string> = { appreciation: 'month_2', tidy_audit: 'appreciation_wh', scenario: id, services_json: JSON.stringify([{ service: 'lawn', frequency: 'monthly', size: 1 }]) };
    if (id === 'W1') meta.user_id = uid;
    const sub = await stripe.subscriptions.create({ customer: customer.id, items: [{ price: row.stripe_price_id_test, quantity: 1 }], default_payment_method: visa.id, discounts: [{ coupon: intro }], metadata: meta });
    if (id === 'W2') {
      // The plan exists locally (as after a normal checkout), but its invoice.paid event was missed.
      await db.from('subscriptions').insert({ user_id: uid, services: ['lawn'], frequency: 'monthly', monthly_total_cents: 4500, status: 'active', stripe_status: 'active', stripe_subscription_id: sub.id, stripe_customer_id: customer.id, is_test: true });
    }
    out.push({ scenario: id, user_id: uid, email, clock: clock.id, subscription: sub.id });
  }
  return { scenarios: out, next: 'wait ~30s for the webhook, then appreciation_wh_step' };
}

/** After month one: run the sweep (W2), replay W1's handling twice (duplicate events), then advance both clocks two months. */
export async function webhookStep(stripe: Stripe, db: any) {
  const clocks = (await stripe.testHelpers.testClocks.list({ limit: 100 })).data.filter((c: any) => c.name === CLOCK);
  const out: any[] = [];
  // W2 = a missed event: undo what the webhook did (as if it never arrived), so only the daily sweep can fix it.
  for (const c of clocks) {
    const cust = (await stripe.customers.list({ test_clock: c.id, limit: 1 } as any)).data[0];
    if (cust?.metadata?.scenario !== 'W2' || cust.livemode) continue;
    const sub = (await stripe.subscriptions.list({ customer: cust.id, limit: 1 })).data[0];
    await stripe.subscriptions.update(sub.id, { discounts: '' as any, metadata: { appreciation: 'month_2' } });
    const { data: loc } = await db.from('subscriptions').select('user_id').eq('stripe_subscription_id', sub.id).maybeSingle();
    if (loc?.user_id) await db.from('member_appreciation').update({ stripe_applied_at: null }).eq('user_id', loc.user_id);
    const undone = await stripe.subscriptions.retrieve(sub.id);
    out.push({ scenario: 'W2-undo', state: undone.metadata?.appreciation, discounts: ((undone as any).discounts ?? []).length });
  }
  const swept = await appreciationSweep(stripe, db);
  for (const c of clocks) {
    const cust = (await stripe.customers.list({ test_clock: c.id, limit: 1 } as any)).data[0];
    if (!cust || cust.livemode || !String(cust.metadata?.scenario ?? '').startsWith('W')) continue;
    const sub = (await stripe.subscriptions.list({ customer: cust.id, limit: 1 })).data[0];
    const before = { state: sub.metadata?.appreciation, discounts: ((sub as any).discounts ?? []).length };
    let replays = 0;
    if (cust.metadata.scenario === 'W1') {
      // Duplicate / retried events: the same handling runs again and must change nothing.
      for (let i = 0; i < 2; i++) if (await appreciationAfterPaid(stripe, db, await stripe.subscriptions.retrieve(sub.id), '00000000-0000-0000-0000-000000000000', 'subscription_create')) replays++;
    }
    const after = await stripe.subscriptions.retrieve(sub.id);
    out.push({ scenario: cust.metadata.scenario, before, after: { state: after.metadata?.appreciation, discounts: ((after as any).discounts ?? []).map((d: any) => typeof d === 'string' ? d : d?.coupon?.id ?? d?.id) }, replays_that_changed_anything: replays });
    // Stripe moves a clock at most two billing intervals at a time: month two now, month three with appreciation_wh_advance.
    await stripe.testHelpers.testClocks.advance(c.id, { frozen_time: c.frozen_time + 45 * 86400 });
  }
  const { data: local } = await db.from('subscriptions').select('user_id,stripe_subscription_id,is_test').in('stripe_subscription_id', out.length ? (await Promise.all(clocks.map(async (c: any) => (await stripe.subscriptions.list({ customer: (await stripe.customers.list({ test_clock: c.id, limit: 1 } as any)).data[0]?.id, limit: 1 })).data[0]?.id))).filter(Boolean) : ['none']);
  return { swept, scenarios: out, local_plans: local ?? [] };
}

export async function webhookRead(stripe: Stripe) {
  const clocks = (await stripe.testHelpers.testClocks.list({ limit: 100 })).data.filter((c: any) => c.name === CLOCK);
  const out: any[] = [];
  for (const c of clocks) {
    const cust = (await stripe.customers.list({ test_clock: c.id, limit: 1 } as any)).data[0];
    if (!cust || !String(cust.metadata?.scenario ?? '').startsWith('W')) continue;
    const inv = (await stripe.invoices.list({ customer: cust.id, limit: 10 })).data.sort((a: any, b: any) => a.created - b.created);
    const totals = inv.map((i: any) => i.total);
    const want = [0, 4050, 4050];
    out.push({ scenario: cust.metadata.scenario, clock_status: c.status, invoices: inv.map((i: any) => ({ reason: i.billing_reason, total: i.total, status: i.status, discounts: (i.total_discount_amounts ?? []).map((d: any) => d.amount) })),
      pass: c.status === 'ready' && totals.length >= 3 && want.every((w, k) => totals[k] === w) && inv.slice(0, 3).every((i: any) => i.status === 'paid') && inv.slice(1, 3).every((i: any) => (i.total_discount_amounts ?? []).length === 1) });
  }
  return { results: out };
}

export async function webhookAdvance(stripe: Stripe) {
  const clocks = (await stripe.testHelpers.testClocks.list({ limit: 100 })).data.filter((c: any) => c.name === CLOCK);
  const moved: string[] = [];
  for (const c of clocks) {
    const cust = (await stripe.customers.list({ test_clock: c.id, limit: 1 } as any)).data[0];
    if (!cust || !String(cust.metadata?.scenario ?? '').startsWith('W') || c.status !== 'ready') continue;
    await stripe.testHelpers.testClocks.advance(c.id, { frozen_time: c.frozen_time + 35 * 86400 });
    moved.push(cust.metadata.scenario);
  }
  return { moved };
}

// ── Eligibility lifecycle on real Stripe TEST invoices (owner safeguard, Dec 27 2026) ─────────────────────────────
// Home S1 monthly with the 10% from month one. Month 2: review open → billing must not change. Month 3: not eligible
// after the notice date → full price, no charge-back of earlier months. Month 4: an admin restores it → 10% again.
// Every step runs the production helpers (appreciationBillingAction, endOnSubscription, applyToSubscription).
const LC_CLOCK = 'Tidy appreciation lifecycle audit';
async function lcFind(stripe: Stripe) {
  const clocks = (await stripe.testHelpers.testClocks.list({ limit: 100 })).data.filter((c: any) => c.name === LC_CLOCK);
  const clock: any = clocks[0];
  if (!clock) throw new Error('lifecycle_not_started');
  const cust = (await stripe.customers.list({ test_clock: clock.id, limit: 1 } as any)).data[0];
  if (!cust || cust.livemode || cust.metadata?.tidy_audit !== 'appreciation_lifecycle') throw new Error('lifecycle_customer_missing');
  const sub = (await stripe.subscriptions.list({ customer: cust.id, limit: 1 })).data[0];
  return { clock, cust, sub };
}
async function lcAdvance(stripe: Stripe, clockId: string, sub: any) {
  await stripe.testHelpers.testClocks.advance(clockId, { frozen_time: (sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end) + 2 * 86400 });
}
export async function lifecycleStart(stripe: Stripe, db: any) {
  await lifecycleCleanup(stripe);
  const { data: row, error } = await db.from('stripe_catalog').select('price_cents,stripe_price_id_test').eq('canon_key', 'clean_1_monthly').eq('active', true).maybeSingle();
  if (error || !row?.stripe_price_id_test) throw new Error('test_catalog_missing:clean_1_monthly');
  const coupon = await ensureAppreciationCoupon(stripe);
  const now = Math.floor(Date.now() / 1000);
  const clock = await stripe.testHelpers.testClocks.create({ frozen_time: now, name: LC_CLOCK });
  const visa = await stripe.paymentMethods.create({ type: 'card', card: { token: 'tok_visa' } });
  const customer = await stripe.customers.create({ email: `agent-test+appr-lc-${crypto.randomUUID().slice(0, 8)}@example.com`, test_clock: clock.id, payment_method: visa.id, invoice_settings: { default_payment_method: visa.id }, metadata: { tidy_audit: 'appreciation_lifecycle' } });
  const sub = await stripe.subscriptions.create({ customer: customer.id, items: [{ price: row.stripe_price_id_test, quantity: 1 }], default_payment_method: visa.id, discounts: [{ coupon }], metadata: { tidy_audit: 'appreciation_lifecycle', appreciation: 'on' } });
  // Month 2: a review opens. The production rule must say "keep" — nothing is sent to Stripe.
  const reviewAction = appreciationBillingAction({ status: 'review_required', end_due_at: null, stripe_removed_at: null });
  await lcAdvance(stripe, clock.id, sub);
  return { step: 'review_open', review_action: reviewAction, review_pass: reviewAction === 'keep', subscription: sub.id, plan_cents: row.price_cents, note: 'Clock advancing past month 2; call appreciation_lc_end in a minute.' };
}
export async function lifecycleEnd(stripe: Stripe) {
  const { clock, sub } = await lcFind(stripe);
  if (clock.status !== 'ready') return { step: 'waiting', clock_status: clock.status };
  // Inside the 7-day notice: billing waits.
  const waiting = appreciationBillingAction({ status: 'not_eligible', end_due_at: new Date(Date.now() + 6 * 86400e3).toISOString(), stripe_removed_at: null });
  // Notice passed: billing ends from the next invoice.
  const action = appreciationBillingAction({ status: 'not_eligible', end_due_at: new Date(Date.now() - 1000).toISOString(), stripe_removed_at: null });
  const result = action === 'end' ? await endOnSubscription(stripe, sub.id) : 'skipped';
  const again = action === 'end' ? await endOnSubscription(stripe, sub.id) : 'skipped'; // repeat-safe
  const after: any = await stripe.subscriptions.retrieve(sub.id);
  await lcAdvance(stripe, clock.id, after);
  return { step: 'not_eligible', notice_action: waiting, due_action: action, result, repeat: again, discounts_after: (after.discounts ?? []).length, state_after: after.metadata?.appreciation,
    pass: waiting === 'wait' && action === 'end' && result === 'removed' && again === 'none' && (after.discounts ?? []).length === 0 };
}
export async function lifecycleRestore(stripe: Stripe) {
  const { clock, sub } = await lcFind(stripe);
  if (clock.status !== 'ready') return { step: 'waiting', clock_status: clock.status };
  const action = appreciationBillingAction({ status: 'attested', end_due_at: null, stripe_removed_at: new Date().toISOString() });
  const start = action === 'restore' ? await applyToSubscription(stripe, await stripe.subscriptions.retrieve(sub.id)) : null;
  const after: any = await stripe.subscriptions.retrieve(sub.id);
  await lcAdvance(stripe, clock.id, after);
  return { step: 'restored', action, start, state_after: after.metadata?.appreciation, pass: action === 'restore' && start === 'month_1' && after.metadata?.appreciation === 'on' };
}
export async function lifecycleRead(stripe: Stripe) {
  const { clock, cust } = await lcFind(stripe);
  if (clock.status !== 'ready') return { step: 'waiting', clock_status: clock.status };
  const inv = (await stripe.invoices.list({ customer: cust.id, limit: 10 })).data.sort((a: any, b: any) => a.created - b.created);
  const sub = inv[0]?.subtotal ?? 0;
  const ten = pct(sub);
  const want = [ten, ten, sub, ten];
  const labels = ['Month 1 · eligible', 'Month 2 · review open (no change)', 'Month 3 · not eligible after notice', 'Month 4 · restored by admin'];
  const rows = want.map((w, k) => ({ month: labels[k], got: inv[k]?.total ?? null, want: w, status: inv[k]?.status ?? null, pass: inv[k]?.total === w && inv[k]?.status === 'paid' }));
  const noChargeBack = inv.every((i: any) => i.total >= 0) && !inv.some((i: any) => (i.lines?.data ?? []).some((l: any) => /appreciation|charge.?back/i.test(l.description ?? '') && l.amount > sub));
  return { plan_cents: sub, invoices: rows, no_charge_back: noChargeBack, pass: rows.every((r) => r.pass) && noChargeBack };
}
export async function lifecycleCleanup(stripe: Stripe) {
  const clocks = (await stripe.testHelpers.testClocks.list({ limit: 100 })).data.filter((c: any) => c.name === LC_CLOCK);
  for (const c of clocks) await stripe.testHelpers.testClocks.del(c.id);
  return { clocks_removed: clocks.length };
}
