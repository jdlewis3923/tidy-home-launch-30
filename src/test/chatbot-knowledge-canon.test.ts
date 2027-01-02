/**
 * The chatbot knowledge base is customer-facing pricing. It answers the widget
 * on the homepage, the widget in the dashboard, and inbound SMS — all three via
 * `chatbot_knowledge ORDER BY updated_at DESC LIMIT 1`.
 *
 * Nothing used to test it, which is exactly how a stale price catalog survived
 * in there. This test reads the LIVE winning row (through the
 * chatbot-knowledge-figures function, which returns only the dollar figures)
 * and fails on any figure that is not in the pricing canon.
 */
import { describe, expect, it } from 'vitest';
import {
  BILLED_MONTHLY,
  CAR_WASH_PRICES,
  CADENCES,
  CLEANING_SURCHARGE,
  CLEANING_MONTHLY,
  CLEANING_PER_VISIT,
  CLEANING_SIZES,
  DEEP_CLEAN_PRICE,
  LAWN_SURCHARGE,
  PER_VISIT_PRICES,
  REFERRAL_BONUS_CENTS,
  REFERRAL_MONTHLY_CENTS,
  SHINE_MONTHLY,
  CAR_DETAIL_ONCE_PRICES,
  SIZES,
} from '@/lib/pricing-canon';
import { ADDON_CATALOG } from '@/lib/addon-catalog';

/** Every dollar figure the canon authorises inside customer-facing copy. */
function canonFigures(): Set<number> {
  const allowed = new Set<number>();
  for (const size of SIZES) {
    for (const cadence of CADENCES) {
      allowed.add(PER_VISIT_PRICES.cleaning[size][cadence]);
      allowed.add(PER_VISIT_PRICES.lawn[size][cadence]);
      allowed.add(BILLED_MONTHLY.cleaning[size][cadence]);
      allowed.add(BILLED_MONTHLY.lawn[size][cadence]);
    }
    allowed.add(SHINE_MONTHLY[size]);
    allowed.add(CAR_DETAIL_ONCE_PRICES[size]); // Full Detail, anytime (one-time)
  }
  for (const size of CLEANING_SIZES) {
    for (const cadence of CADENCES) {
      allowed.add(CLEANING_PER_VISIT[size][cadence]);
      allowed.add(CLEANING_MONTHLY[size][cadence]);
    }
    allowed.add(DEEP_CLEAN_PRICE[size]);
  }
  allowed.add(CLEANING_SURCHARGE.perVisitDollars);
  allowed.add(LAWN_SURCHARGE.perVisitDollars);
  for (const addon of ADDON_CATALOG) allowed.add(addon.price);
  for (const s of [1, 2, 3] as const) for (const n of [1, 2] as const) allowed.add(CAR_WASH_PRICES[s][n]); // Car Wash Add-On
  allowed.add(REFERRAL_BONUS_CENTS / 100); // referral: give $50 / get $50
  allowed.add(REFERRAL_MONTHLY_CENTS / 100); // referral: $10 for each month the friend stays
  allowed.add(REFERRAL_MONTHLY_CENTS / 100); // referral: $10 for each month the friend stays

  // Non-price figures that legitimately appear in the knowledge base.
  allowed.add(0); // "$0 today" (booking needs no payment; canon policy)
  allowed.add(25); // review bonus per qualifying 5-star review
  allowed.add(100); // review bonus monthly cap
  allowed.add(1_000_000); // GL per occurrence
  allowed.add(2_000_000); // GL aggregate
  return allowed;
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const ANON = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

describe('live chatbot knowledge base vs pricing canon', () => {
  it('quotes no dollar figure that is not in canon', async () => {
    expect(SUPABASE_URL, 'VITE_SUPABASE_URL must be set').toBeTruthy();

    const resp = await fetch(`${SUPABASE_URL}/functions/v1/chatbot-knowledge-figures`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(ANON ? { apikey: ANON, Authorization: `Bearer ${ANON}` } : {}),
      },
      body: '{}',
    });
    expect(resp.status, 'knowledge figures endpoint must answer').toBe(200);

    const body = (await resp.json()) as { figures: string[]; updated_at: string };
    expect(Array.isArray(body.figures)).toBe(true);
    expect(body.figures.length).toBeGreaterThan(10);

    const allowed = canonFigures();
    const offenders = body.figures.filter(
      (raw) => !allowed.has(Number(raw.replace(/,/g, ''))),
    );

    expect(
      offenders,
      `The live chatbot knowledge row (updated ${body.updated_at}) quotes figures that are not in ` +
        `src/lib/pricing-canon.ts: ${offenders.map((o) => `$${o}`).join(', ')}. ` +
        'Write a NEW chatbot_knowledge row with the corrected prices — never string-replace the old one.',
    ).toEqual([]);
  }, 20000);
});
