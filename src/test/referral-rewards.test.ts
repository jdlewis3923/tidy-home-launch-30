import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import {
  FIRST_CREDIT_CENTS, MAX_PER_REFERRAL_CENTS, MONTHLY_CREDIT_CENTS, MONTHLY_CREDIT_MONTHS, REFERRAL_COPY,
  decideFirstCredit, decideMonthlyCredit, friendLabel, headlineParts, ledgerLabel, monthNumber, prepaidMonthNumber, referralProgress,
} from '@/lib/referralRewards';
import { REFERRAL_BONUS_CENTS, REFERRAL_MONTHLY_CENTS, REFERRAL_MONTHLY_MAX } from '@/lib/pricing-canon';

const FIRST = '2027-01-11';
/** The friend's renewal date n months after the first paid month. */
const renewal = (n: number) => { const d = new Date(`${FIRST}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d; };
const paid = (n: number, over: Partial<Parameters<typeof decideMonthlyCredit>[0]> = {}) => decideMonthlyCredit({
  firstPaidAt: FIRST, paidAt: renewal(n), totalCents: 13900, billingReason: 'subscription_cycle', friendStatus: 'active', pauseCollection: null, ...over,
});

/** Stand-in for public.referral_credits: one row per friend per month, like its unique index. */
class Ledger {
  rows = new Map<string, number>();
  issue(friend: string, d: ReturnType<typeof decideMonthlyCredit>) {
    if (!d.issue || !d.monthNo) return false;
    const key = `${friend}:${d.monthNo}`;
    if (this.rows.has(key)) return false;
    this.rows.set(key, MONTHLY_CREDIT_CENTS);
    return true;
  }
  total() { return [...this.rows.values()].reduce((a, b) => a + b, 0); }
}

describe('referral rewards (owner rules, Dec 21 2026)', () => {
  it('pays $50 once, then $10 a month for 12 months: $170 per referral at most', () => {
    expect(FIRST_CREDIT_CENTS).toBe(5000);
    expect(MONTHLY_CREDIT_CENTS).toBe(1000);
    expect(MONTHLY_CREDIT_MONTHS).toBe(12);
    expect(MAX_PER_REFERRAL_CENTS).toBe(17000);
    expect([REFERRAL_BONUS_CENTS, REFERRAL_MONTHLY_CENTS, REFERRAL_MONTHLY_MAX]).toEqual([FIRST_CREDIT_CENTS, MONTHLY_CREDIT_CENTS, MONTHLY_CREDIT_MONTHS]);
  });

  it('issues $10 once per friend per paid month', () => {
    const ledger = new Ledger();
    for (let n = 1; n <= 12; n++) {
      const d = paid(n);
      expect(d).toEqual({ issue: true, monthNo: n, reason: 'ok' });
      expect(ledger.issue('ana', d)).toBe(true);
    }
    expect(ledger.rows.size).toBe(12);
    expect(ledger.total()).toBe(12000);
  });

  it('gives nothing for the first paid month itself', () => {
    expect(paid(0, { billingReason: 'subscription_create' })).toMatchObject({ issue: false, reason: 'first_month' });
    expect(decideMonthlyCredit({ firstPaidAt: null, paidAt: renewal(0), totalCents: 13900, billingReason: 'subscription_cycle', friendStatus: 'active' })).toMatchObject({ issue: false, reason: 'first_month' });
  });

  it('stops at 12 months', () => {
    expect(paid(12).issue).toBe(true);
    expect(paid(13)).toEqual({ issue: false, monthNo: 13, reason: 'window_closed' });
    expect(paid(30).issue).toBe(false);
  });

  it('gives nothing for paused, cancelled or unpaid months, and they do not extend the 12', () => {
    expect(paid(3, { pauseCollection: 'void' })).toMatchObject({ issue: false, reason: 'paused' });
    expect(paid(3, { friendStatus: 'paused' })).toMatchObject({ issue: false, reason: 'paused' });
    expect(paid(3, { friendStatus: 'canceled' })).toMatchObject({ issue: false, reason: 'not_active' });
    expect(paid(3, { totalCents: 0 })).toMatchObject({ issue: false, reason: 'unpaid' });
    expect(paid(3, { billingReason: 'subscription_update' })).toMatchObject({ issue: false, reason: 'not_a_renewal' });
    // Paused for months 4 to 6 (no payment at all), back and paying from month 7: nine credits, and month 13 still earns nothing.
    const ledger = new Ledger();
    for (const n of [1, 2, 3, 7, 8, 9, 10, 11, 12, 13, 14, 15]) ledger.issue('ana', paid(n));
    expect([...ledger.rows.keys()]).toEqual(['ana:1', 'ana:2', 'ana:3', 'ana:7', 'ana:8', 'ana:9', 'ana:10', 'ana:11', 'ana:12']);
    expect(ledger.total()).toBe(9000);
  });

  it('is idempotent when the payment webhook is delivered again', () => {
    const ledger = new Ledger();
    expect(ledger.issue('ana', paid(3))).toBe(true);
    expect(ledger.issue('ana', paid(3))).toBe(false);
    expect(ledger.issue('ana', paid(3))).toBe(false);
    expect(ledger.issue('luis', paid(3))).toBe(true); // no cap on how many friends
    expect(ledger.total()).toBe(2000);
    const sql = readdirSync('drizzle/migrations').filter((f) => f.includes('referral_monthly_credits')).map((f) => readFileSync(`drizzle/migrations/${f}`, 'utf8')).join('\n');
    expect(sql).toContain('CREATE UNIQUE INDEX referral_credits_friend_month_key ON public.referral_credits (referred_user_id, month_no)');
    expect(sql).toContain('ON CONFLICT (referred_user_id, month_no) DO NOTHING');
    expect(sql).toContain('month_no BETWEEN 1 AND 12');
  });

  it('never counts test members', () => {
    expect(paid(2, { isTest: true })).toMatchObject({ issue: false, reason: 'test' });
  });

  it('numbers a late-paid renewal by its billing date and a prepaid year by whole months', () => {
    expect(monthNumber(FIRST, '2027-02-11')).toBe(1);
    expect(monthNumber(FIRST, '2027-03-11')).toBe(2);
    expect(monthNumber(FIRST, '2028-01-11')).toBe(12);
    expect(monthNumber(FIRST, '2028-02-11')).toBe(13);
    expect(prepaidMonthNumber(FIRST, '2027-02-05')).toBe(0);
    expect(prepaidMonthNumber(FIRST, '2027-02-12')).toBe(1);
    expect(prepaidMonthNumber(FIRST, '2028-01-12')).toBe(12);
  });

  it('labels a ledger entry with the friend\'s first name and month number', () => {
    expect(friendLabel('ana maria', 'rodriguez')).toBe('Ana R.');
    expect(ledgerLabel(friendLabel('Ana', 'Rodriguez'), 3)).toBe('Ana R. · month 3 of 12 · $10');
    expect(ledgerLabel('Ana R.', 3, 'es')).toBe('Ana R. · mes 3 de 12 · $10');
    expect(friendLabel('', null)).toBe('Your neighbor');
  });

  it('shows credits earned and months left on the dashboard', () => {
    expect(referralProgress({ firstCredited: false, monthsCredited: 0 })).toEqual({ earnedCents: 0, monthsCredited: 0, monthsLeft: 12 });
    expect(referralProgress({ firstCredited: true, monthsCredited: 3, firstPaidAt: FIRST, now: '2027-04-20' })).toEqual({ earnedCents: 8000, monthsCredited: 3, monthsLeft: 9 });
    // A paused stretch still uses up the window.
    expect(referralProgress({ firstCredited: true, monthsCredited: 3, firstPaidAt: FIRST, now: '2027-08-20' })).toMatchObject({ earnedCents: 8000, monthsLeft: 5 });
    expect(referralProgress({ firstCredited: true, monthsCredited: 12, firstPaidAt: FIRST, now: '2028-06-01' })).toEqual({ earnedCents: 17000, monthsCredited: 12, monthsLeft: 0 });
  });

  it("gives the $50 on the friend's first paid month, once per friend", () => {
    const first = (over: Partial<Parameters<typeof decideFirstCredit>[0]> = {}) =>
      decideFirstCredit({ referralStatus: 'pending', amountPaidCents: 8900, isMembershipInvoice: true, ...over });
    expect(first()).toEqual({ issue: true, reason: 'ok' });
    // The $0 reservation and a $0 invoice collect nothing.
    expect(first({ amountPaidCents: 0 })).toEqual({ issue: false, reason: 'unpaid' });
    // A one-time charge is not a membership month.
    expect(first({ isMembershipInvoice: false })).toEqual({ issue: false, reason: 'not_membership' });
    // Already given: a repeated payment notice or a later month never gives it again.
    expect(first({ referralStatus: 'credited' })).toEqual({ issue: false, reason: 'already_credited' });
    expect(first({ referralStatus: null })).toEqual({ issue: false, reason: 'no_referral' });
    expect(first({ isTest: true })).toEqual({ issue: false, reason: 'test' });
  });

  it('ties the $50 to the payment, never to a completed visit', () => {
    const hook = readFileSync('supabase/functions/stripe-webhook/index.ts', 'utf8');
    const paid = hook.slice(hook.indexOf('async function handleInvoicePaid'), hook.indexOf('async function maybeCreditReferrer'));
    expect(paid).toContain('await maybeCreditReferrer(');
    const credit = hook.slice(hook.indexOf('async function maybeCreditReferrer'), hook.indexOf('async function maybeIssueMonthlyReferralCredit'));
    expect(credit).toContain('decideFirstCredit(');
    expect(credit).toContain('idempotencyKey: `referral-credit:${referral.id}`');
    expect(credit).toMatch(/\.eq\('status', 'pending'\)/);
    expect(readFileSync('supabase/functions/pro-visit-action/index.ts', 'utf8')).not.toMatch(/creditFirstVisitReferral|lifecycle-referral/);
  });

  it('uses the owner wording exactly', () => {
    expect(REFERRAL_COPY.headline.en).toBe('Give $50. Get $50, plus $10 every month they stay.');
    expect(REFERRAL_COPY.headline.es).toBe('Regala $50. Recibe $50, más $10 cada mes que se queden.');
    expect(REFERRAL_COPY.support.en).toBe('Refer enough neighbors and your membership pays for itself.');
    expect(REFERRAL_COPY.support.es).toBe('Refiere a suficientes vecinos y tu membresía se paga sola.');
    expect(REFERRAL_COPY.fine.en).toBe("$50 credit after your friend's first paid month, plus $10 credit each month they stay, up to 12 months. Credits apply to your membership.");
    expect(headlineParts('en')).toEqual(['Give $50.', 'Get $50, plus $10 every month they stay.']);
    const all = Object.values(REFERRAL_COPY).flatMap((c) => [c.en, c.es]).join(' ');
    expect(all).not.toMatch(/\b(new|launching|best|easy|cheaper|vetted|employee|staff|laundry|maid)\b|#1/i);
  });

  it('keeps the server copy identical to the browser copy', () => {
    const body = (p: string) => readFileSync(p, 'utf8').split('\n').slice(1).join('\n');
    expect(body('supabase/functions/_shared/referral-rewards.ts')).toBe(body('src/lib/referralRewards.ts'));
  });

  it('no customer page still says "Give $50, get $50"', () => {
    for (const f of ['src/pages/Refer.tsx', 'src/pages/GoAsk.tsx', 'src/pages/Founding.tsx', 'src/pages/DashboardIndex.tsx', 'src/lib/referralShare.ts', 'supabase/functions/_shared/growth-asks.ts', 'supabase/functions/_shared/member-followups.ts']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/Give \$50, ?[Gg]et \$50|Da \$50, recibe \$50/);
    }
  });
});
