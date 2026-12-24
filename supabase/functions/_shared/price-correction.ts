// Owner-approved pricing corrections (Dec 24 2026): when Tidy quoted a customer the wrong price, the owner can honor
// a first-month amount. Stored in app_settings.pricing_corrections; applied only by first-charge-run, right before
// the first real invoice, so the promise never depends on someone remembering. Pure helpers tested in
// src/test/price-correction.test.ts.

export type PriceCorrection = {
  id: string;
  phone?: string | null;          // any format; matched on the last 10 digits
  email?: string | null;
  monthly_cents: number;          // the correct plan price the correction was approved for
  first_month_cents: number;      // what the customer pays for the first month (plan only; first-visit extras are separate)
  reason: string;
  approved_by: string;
  approved_at: string;
  status: 'active' | 'used' | 'void';
  used_on_subscription?: string | null;
};

const d10 = (p: string | null | undefined) => (p ?? '').replace(/\D/g, '').slice(-10);

export function findCorrection(list: PriceCorrection[] | null | undefined, who: { phones: (string | null | undefined)[]; emails: (string | null | undefined)[] }): PriceCorrection | null {
  const phones = new Set(who.phones.map(d10).filter((x) => x.length === 10));
  const emails = new Set(who.emails.map((e) => (e ?? '').trim().toLowerCase()).filter(Boolean));
  return (list ?? []).find((c) => c.status === 'active' && ((c.phone && phones.has(d10(c.phone))) || (c.email && emails.has(c.email.trim().toLowerCase())))) ?? null;
}

/**
 * What to do at the first charge. The plan subtotal must equal the approved monthly price (same plan the customer was
 * promised); otherwise the charge is held for the owner instead of guessing.
 */
export function correctionDecision(c: PriceCorrection, planSubtotalCents: number):
  { action: 'apply'; amount_off_cents: number } | { action: 'hold'; reason: string } {
  if (planSubtotalCents !== c.monthly_cents) return { action: 'hold', reason: `plan is $${planSubtotalCents / 100}/month, correction was approved for $${c.monthly_cents / 100}/month` };
  const off = planSubtotalCents - c.first_month_cents;
  if (off <= 0) return { action: 'hold', reason: 'approved first month is not below the plan price' };
  return { action: 'apply', amount_off_cents: off };
}
