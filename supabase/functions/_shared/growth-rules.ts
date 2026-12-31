// Pure rules for member growth asks + the promo governor. No imports, so
// Vitest (src/test/growth-rules.test.ts) and Deno share one definition.

export type PromoChannel = 'sms' | 'email';
export type GrowthAsk = 'referral' | 'review' | 'bundle';

export const PROMO_LIMITS: Record<PromoChannel, number> = { sms: 2, email: 4 };
export const PROMO_WINDOW_DAYS = 30;
export const SUPPRESS_DAYS = 30;
const DAY = 86_400_000;

/** Which growth asks a member's Nth completed (non-redo) visit triggers. */
export const bundleOfferEnabled = (v: unknown): boolean => (v as { bundle_offer_enabled?: unknown } | null)?.bundle_offer_enabled === true;
export function asksForVisit(n: number, ctx: { serviceCount: number; latestRating: number | null; openRedo: boolean; bundleOffer?: boolean; tappedGoogle?: boolean }): GrowthAsk[] {
  const out: GrowthAsk[] = [];
  if ((n === 1 || n === 2) && !ctx.openRedo) out.push('referral');
  // Skipped once the member already tapped Google from the rating thank-you page.
  if (n === 2 && !ctx.tappedGoogle) out.push('review');
  if (ctx.bundleOffer && n === 4 && ctx.serviceCount >= 1 && ctx.serviceCount < 3 && (ctx.latestRating == null || ctx.latestRating >= 4)) out.push('bundle');
  return out;
}

export type GovernorInput = {
  now: Date;
  channel: PromoChannel;
  sentAt: string[];            // promo sends on this channel, any time
  lastRedoAt?: string | null;
  lastLowRatingAt?: string | null; // rating <= 3
  paymentFailing?: boolean;
};

/** Allowed unless capped (2 texts / 4 emails per rolling 30 days) or suppressed. */
export function promoAllowed(g: GovernorInput): { ok: true } | { ok: false; reason: string } {
  const t = g.now.getTime();
  if (g.paymentFailing) return { ok: false, reason: 'payment_failed' };
  const recent = (iso?: string | null) => !!iso && t - new Date(iso).getTime() < SUPPRESS_DAYS * DAY;
  if (recent(g.lastRedoAt)) return { ok: false, reason: 'recent_redo' };
  if (recent(g.lastLowRatingAt)) return { ok: false, reason: 'low_rating' };
  const n = g.sentAt.filter((s) => { const d = t - new Date(s).getTime(); return d >= 0 && d < PROMO_WINDOW_DAYS * DAY; }).length;
  if (n >= PROMO_LIMITS[g.channel]) return { ok: false, reason: `${g.channel}_cap` };
  return { ok: true };
}

/** Pre-visit add-on text: at most one per member per calendar month (Eastern). */
export function addonTextAllowed(lastAddonTextAt: string | null, now: Date): boolean {
  if (!lastAddonTextAt) return true;
  const ym = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit' }).format(d);
  return ym(new Date(lastAddonTextAt)) !== ym(now);
}

/** Pick one active add-on for the service, rotating by month so it isn't always the same. */
export function pickAddon<T extends { addon_key: string; services: string[] | null; is_active: boolean; sort_order?: number | null }>(catalog: T[], service: string, now: Date): T | null {
  const list = catalog.filter((a) => a.is_active && (a.services ?? []).includes(service)).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  if (!list.length) return null;
  return list[now.getUTCMonth() % list.length];
}
