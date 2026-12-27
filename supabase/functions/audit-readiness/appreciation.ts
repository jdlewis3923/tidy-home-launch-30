// Tidy Appreciation billing acceptance — Stripe TEST keys and test clocks only, isolated agent-test customers.
// start: builds each scenario exactly as checkout/webhook code does, pays month one, then advances each clock past
// the first renewal. read: compares month-one and month-two invoices to the expected amounts, then removes everything.
// deno-lint-ignore-file no-explicit-any
import type Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { APPRECIATION_PERCENT, appreciationAfterPaid, ensureAppreciationCoupon } from '../_shared/appreciation.ts';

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
    const sub = await stripe.subscriptions.create(params, { expand: ['latest_invoice'] } as any);
    // The webhook step after month one is paid (no local plan exists for audit customers, so it is called directly).
    if (sc.intro) await appreciationAfterPaid(stripe, db, await stripe.subscriptions.retrieve(sub.id), '00000000-0000-0000-0000-000000000000');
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
