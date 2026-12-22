import { yearlyPriceCents } from './prepaidYear';

type BillingPlan = { billing_period?: string | null; monthly_total_cents: number };

export function billingChargeCents(plan: BillingPlan | null | undefined): number {
  if (!plan) return 0;
  return plan.billing_period === 'yearly'
    ? yearlyPriceCents(plan.monthly_total_cents)
    : plan.monthly_total_cents;
}

export function billingTiming(plan: BillingPlan | null | undefined, language: string): string {
  const es = language === 'es';
  if (plan?.billing_period === 'yearly') return es
    ? 'Tu plan se renueva cada año. Te avisamos 45 días antes de la renovación.'
    : 'Your plan renews yearly. We notify you 45 days before renewal.';
  return es
    ? 'No se cobra nada hasta después de tu primera visita. Después, tu plan se cobra en la misma fecha cada mes.'
    : 'Nothing is charged until after your first visit. After that, your plan is charged on the same date each month.';
}