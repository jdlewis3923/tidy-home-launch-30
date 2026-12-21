/**
 * How a plan price is worded for customers: the monthly charge first, then the cadence,
 * then an approximate per-visit figure. A cadence price must never read like a per-visit price.
 * Mirror of src/lib/priceDisplay.ts (parity-tested in src/test/price-display.test.ts).
 */
export type DisplayCadence = 'monthly' | 'biweekly' | 'weekly';

/** Visits in a year at each cadence; the per-visit figure spreads the monthly charge over these. */
export const VISITS_PER_YEAR: Record<DisplayCadence, number> = { weekly: 52, biweekly: 26, monthly: 12 };
/** Car care (Shine Wash) is two washes a month. */
export const CAR_WASHES_PER_YEAR = 24;

export const CADENCE_WORDS: Record<DisplayCadence, [string, string]> = {
  monthly: ['Once a month', 'Una vez al mes'],
  biweekly: ['Every 2 weeks', 'Cada 2 semanas'],
  weekly: ['Weekly', 'Cada semana'],
};

export const visitsPerMonth = (cadence: DisplayCadence | null): number => (cadence ? VISITS_PER_YEAR[cadence] : CAR_WASHES_PER_YEAR) / 12;

/** Monthly charge ÷ (visits per year ÷ 12). `cadence` null = Car Care. */
export function perVisitPrice(monthly: number, cadence: DisplayCadence | null): number {
  return monthly / visitsPerMonth(cadence);
}

const dollars = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/** "$82/mo · Every 2 weeks · about $38 per visit" */
export function priceLine(monthly: number, cadence: DisplayCadence | null, es = false): string {
  const mo = `${dollars(monthly)}${es ? '/mes' : '/mo'}`;
  const each = dollars(perVisitPrice(monthly, cadence));
  if (cadence === null) return es ? `${mo} · 2 lavados al mes · aprox. ${each} por lavado` : `${mo} · 2 washes a month · about ${each} per wash`;
  const exact = cadence === 'monthly';
  return es
    ? `${mo} · ${CADENCE_WORDS[cadence][1]} · ${exact ? '' : 'aprox. '}${each} por visita`
    : `${mo} · ${CADENCE_WORDS[cadence][0]} · ${exact ? '' : 'about '}${each} per visit`;
}

/** "$221/mo" */
export const totalLine = (monthly: number, es = false) => `${dollars(monthly)}${es ? '/mes' : '/mo'}`;

/** 2.17 → "2.2", 1 → "1" */
export const visitsLabel = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
