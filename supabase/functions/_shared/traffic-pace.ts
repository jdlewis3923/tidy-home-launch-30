// Traffic pace for the owner's 9 AM / 9 PM digest: what real customers did vs what the ad money
// and the bookings goal say we should have by now. Mirrored test: src/test/traffic-pace.test.ts.
// Targets are owner-tunable in app_settings.traffic_pace (any key below may be overridden).

export type PaceConfig = {
  daily_ad_budget: number;      // $ per day across running ad campaigns
  cost_per_visitor: number;     // $ we expect to pay per real site visitor
  cost_per_lead: number;        // $ we expect to pay per Facebook/Instagram form lead
  weekly_booking_goal: number;  // bookings a week
  delivery_start_hour: number;  // ET hour ads start spending in earnest
};

export const PACE_DEFAULTS: PaceConfig = {
  daily_ad_budget: 20,
  cost_per_visitor: 1.25,
  cost_per_lead: 20,
  weekly_booking_goal: 7,
  delivery_start_hour: 6,
};

export type PaceActual = { visitors: number; leads: number; bookings: number; weekBookings: number; weekDays: number };

/** Share of the ad day that has run by ET hour `h` (0..24); ads spend roughly evenly from the start hour to midnight. */
export function adDayFraction(h: number, cfg: PaceConfig = PACE_DEFAULTS): number {
  const span = 24 - cfg.delivery_start_hour;
  return Math.min(1, Math.max(0, (h - cfg.delivery_start_hour) / span));
}

const fmt = (n: number) => (n >= 10 || Number.isInteger(n) ? String(Math.round(n)) : n.toFixed(1));

export function paceStatus(actual: number, expected: number): 'ON PACE' | 'BEHIND' | 'FAR BEHIND' | 'AHEAD' {
  if (expected <= 0) return 'ON PACE';
  const r = actual / expected;
  if (r >= 1.25) return 'AHEAD';
  if (r >= 0.9) return 'ON PACE';
  if (r >= 0.5) return 'BEHIND';
  return 'FAR BEHIND';
}

export function mergePaceConfig(raw: unknown): PaceConfig {
  const out = { ...PACE_DEFAULTS };
  if (raw && typeof raw === 'object') {
    for (const k of Object.keys(PACE_DEFAULTS) as (keyof PaceConfig)[]) {
      const v = Number((raw as Record<string, unknown>)[k]);
      if (Number.isFinite(v) && v >= 0) out[k] = v;
    }
  }
  return out;
}

/** Digest lines. `fraction` = share of the ad day covered by the period (1 for a full day). */
export function trafficPaceLines(period: string, fraction: number, a: PaceActual, cfg: PaceConfig = PACE_DEFAULTS) {
  const spend = cfg.daily_ad_budget * fraction;
  const expVisitors = cfg.cost_per_visitor > 0 ? spend / cfg.cost_per_visitor : 0;
  const expLeads = cfg.cost_per_lead > 0 ? spend / cfg.cost_per_lead : 0;
  const expBookings = (cfg.weekly_booking_goal / 7) * fraction;
  const weekExp = (cfg.weekly_booking_goal / 7) * a.weekDays;
  const pct = (x: number, e: number) => (e > 0 ? ` (${Math.round((x / e) * 100)}%)` : '');
  const visitorsStatus = paceStatus(a.visitors, expVisitors);
  const lines = [
    `${period}: about $${fmt(spend)} of ads ran ($${fmt(cfg.daily_ad_budget)}/day budget).`,
    `Site visitors: ${a.visitors} · expected ${fmt(expVisitors)} for that spend${pct(a.visitors, expVisitors)} · ${visitorsStatus}`,
    `Facebook/Instagram form leads: ${a.leads} · expected ${fmt(expLeads)}${pct(a.leads, expLeads)} · ${paceStatus(a.leads, expLeads)}`,
    `Bookings: ${a.bookings} · goal pace ${fmt(expBookings)} (${fmt(cfg.weekly_booking_goal)} a week) · ${paceStatus(a.bookings, expBookings)}`,
    `Week so far: ${a.weekBookings} booked of ${fmt(weekExp)} on goal pace · ${paceStatus(a.weekBookings, weekExp)}`,
  ];
  const red = visitorsStatus === 'FAR BEHIND' || paceStatus(a.weekBookings, weekExp) === 'FAR BEHIND';
  return { lines, red, expected: { spend, visitors: expVisitors, leads: expLeads, bookings: expBookings, week: weekExp } };
}
