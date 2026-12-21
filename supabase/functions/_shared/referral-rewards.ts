// Mirrored byte-for-byte at supabase/functions/_shared/referral-rewards.ts (parity-tested).
// Referral rewards (owner, Dec 21 2026): $50 once on the friend's first paid month, plus $10 for each month the friend stays a paying member, up to 12 months.
export type RewardLang = 'en' | 'es';

export const FIRST_CREDIT_CENTS = 5000;
export const MONTHLY_CREDIT_CENTS = 1000;
export const MONTHLY_CREDIT_MONTHS = 12;
export const MAX_PER_REFERRAL_CENTS = FIRST_CREDIT_CENTS + MONTHLY_CREDIT_CENTS * MONTHLY_CREDIT_MONTHS;

const DAY_MS = 86_400_000;
const MONTH_DAYS = 30.4375;

/** Owner wording. Use these, never a reworded copy. */
export const REFERRAL_COPY = {
  headline: { en: 'Give $50. Get $50, plus $10 every month they stay.', es: 'Regala $50. Recibe $50, más $10 cada mes que se queden.' },
  support: { en: 'Refer enough neighbors and your membership pays for itself.', es: 'Refiere a suficientes vecinos y tu membresía se paga sola.' },
  fine: {
    en: "$50 credit after your friend's first paid month, plus $10 credit each month they stay, up to 12 months. Credits apply to your membership.",
    es: 'Crédito de $50 después del primer mes pagado de tu amigo, más $10 de crédito cada mes que se quede, hasta 12 meses. Los créditos se aplican a tu membresía.',
  },
} as const;
/** The headline as two lines: ["Give $50.", "Get $50, plus $10 every month they stay."]. */
export const headlineParts = (lang: RewardLang): [string, string] => { const h = REFERRAL_COPY.headline[lang], cut = h.indexOf('.') + 1; return [h.slice(0, cut), h.slice(cut).trim()]; };

const ms = (d: string | Date | null | undefined) => (d ? new Date(d).getTime() : NaN);

/** Which month a renewal payment falls in: 0 is the first paid month, 1 to 12 earn the monthly credit. */
export function monthNumber(firstPaidAt: string | Date | null | undefined, paidAt: string | Date): number | null {
  const a = ms(firstPaidAt), b = ms(paidAt);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null;
  return Math.round((b - a) / DAY_MS / MONTH_DAYS);
}
/** A friend who prepaid the year has no monthly payment: whole months elapsed since the first payment. */
export function prepaidMonthNumber(firstPaidAt: string | Date | null | undefined, now: string | Date): number | null {
  const a = ms(firstPaidAt), b = ms(now);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null;
  return Math.floor((b - a) / DAY_MS / MONTH_DAYS);
}

export type MonthlyReason = 'ok' | 'test' | 'first_month' | 'window_closed' | 'not_a_renewal' | 'unpaid' | 'paused' | 'not_active';
export interface MonthlyDecision { issue: boolean; monthNo: number | null; reason: MonthlyReason }

/**
 * Does this paid renewal earn the referrer the monthly credit?
 * Only a paid renewal of an active, unpaused membership inside the 12 months counts. The month number comes from the
 * calendar, so a paused, cancelled or unpaid month earns nothing and never pushes the window out.
 */
export function decideMonthlyCredit(i: {
  firstPaidAt: string | Date | null | undefined;
  paidAt: string | Date;
  totalCents: number;
  billingReason?: string | null;
  friendStatus?: string | null;
  pauseCollection?: string | null;
  isTest?: boolean;
}): MonthlyDecision {
  const no = (reason: MonthlyReason, monthNo: number | null = null): MonthlyDecision => ({ issue: false, monthNo, reason });
  if (i.isTest) return no('test');
  if (i.billingReason !== 'subscription_cycle') return no(i.billingReason === 'subscription_create' ? 'first_month' : 'not_a_renewal');
  if (!(i.totalCents > 0)) return no('unpaid');
  if (i.pauseCollection || i.friendStatus === 'paused') return no('paused');
  if (i.friendStatus !== 'active') return no('not_active');
  const n = monthNumber(i.firstPaidAt, i.paidAt);
  if (n === null || n < 1) return no('first_month', n);
  if (n > MONTHLY_CREDIT_MONTHS) return no('window_closed', n);
  return { issue: true, monthNo: n, reason: 'ok' };
}

export type FirstCreditReason = 'ok' | 'test' | 'no_referral' | 'already_credited' | 'not_membership' | 'unpaid';
/**
 * Does this payment earn the referrer the $50? It is earned on the friend's first paid month: a membership charge that
 * actually collected money. The $0 reservation, a $0 invoice and a completed visit never earn it. Once per friend: a
 * referral that is no longer pending is never credited again, so a repeated payment notice changes nothing.
 */
export function decideFirstCredit(i: {
  referralStatus: string | null | undefined;
  amountPaidCents: number;
  isMembershipInvoice: boolean;
  isTest?: boolean;
}): { issue: boolean; reason: FirstCreditReason } {
  if (i.isTest) return { issue: false, reason: 'test' };
  if (!i.referralStatus) return { issue: false, reason: 'no_referral' };
  if (i.referralStatus !== 'pending') return { issue: false, reason: 'already_credited' };
  if (!i.isMembershipInvoice) return { issue: false, reason: 'not_membership' };
  if (!(i.amountPaidCents > 0)) return { issue: false, reason: 'unpaid' };
  return { issue: true, reason: 'ok' };
}

/** "Ana R." */
export function friendLabel(first: string | null | undefined, last: string | null | undefined, lang: RewardLang = 'en'): string {
  const f = (first ?? '').trim().split(/\s+/)[0] ?? '';
  const l = (last ?? '').trim().charAt(0).toUpperCase();
  if (!f) return lang === 'es' ? 'Tu vecino' : 'Your neighbor';
  return `${f.charAt(0).toUpperCase()}${f.slice(1)}${l ? ` ${l}.` : ''}`;
}
/** "Ana R. · month 3 of 12 · $10" */
export const ledgerLabel = (friend: string, monthNo: number, lang: RewardLang = 'en') => lang === 'es'
  ? `${friend} · mes ${monthNo} de ${MONTHLY_CREDIT_MONTHS} · $${MONTHLY_CREDIT_CENTS / 100}`
  : `${friend} · month ${monthNo} of ${MONTHLY_CREDIT_MONTHS} · $${MONTHLY_CREDIT_CENTS / 100}`;

export type ReferralStage = 'invited' | 'reserved' | 'member';
export const STAGE_LABEL: Record<ReferralStage, { en: string; es: string }> = {
  invited: { en: 'Invited', es: 'Invitado' },
  reserved: { en: 'Reserved', es: 'Reservado' },
  member: { en: 'Member', es: 'Miembro' },
};
export const STAGES: ReferralStage[] = ['invited', 'reserved', 'member'];

/** Credits earned so far on one referral and the months still open. Months pass whether or not the friend paid. */
export function referralProgress(i: { firstCredited: boolean; monthsCredited: number; firstPaidAt?: string | Date | null; now?: string | Date }) {
  const months = Math.max(0, Math.min(MONTHLY_CREDIT_MONTHS, Math.trunc(i.monthsCredited || 0)));
  const elapsed = i.firstPaidAt ? prepaidMonthNumber(i.firstPaidAt, i.now ?? new Date()) ?? 0 : 0;
  return {
    earnedCents: (i.firstCredited ? FIRST_CREDIT_CENTS : 0) + months * MONTHLY_CREDIT_CENTS,
    monthsCredited: months,
    monthsLeft: Math.max(0, MONTHLY_CREDIT_MONTHS - Math.max(elapsed, months)),
  };
}
