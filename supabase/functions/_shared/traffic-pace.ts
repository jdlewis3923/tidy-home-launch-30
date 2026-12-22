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

/* ── Channel split + load speed (P0/P4, owner-approved plan Dec 22) ─────────────────────────────── */
export type FunnelRow = { session_id: string | null; src: string | null; zip: string | null; event: string; step: string | null; user_agent: string | null; detail: Record<string, unknown> | null };
export type Channel = 'ads' | 'form' | 'hanger' | 'other';
const IN_APP = /FBAN|FBAV|FB_IAB|Instagram/i;
/** Ads = paid links opened in the Facebook/Instagram app (strict) ; form = instant-form thank-you page; hanger = door hangers. */
export function channelOf(src: string | null, ua: string | null): Channel {
  const s = (src ?? '').toLowerCase();
  if (s.startsWith('hanger')) return 'hanger';
  if (s.startsWith('meta-lead')) return 'form';
  if (s.startsWith('meta') || s.startsWith('giveaway') || IN_APP.test(ua ?? '')) return 'ads';
  return 'other';
}
const pct = (v: number[], p: number) => { if (!v.length) return null; const a = [...v].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
const sec = (ms: number | null) => (ms == null ? '—' : `${(ms / 1000).toFixed(1)}s`);
/** Report lines: real website visitors split by channel (strict = ad links opened in the app), each with ZIP / price / booking, plus load speed. */
export function channelLines(rows: FunnelRow[], other: { mapMessages: number; formLeads: number }): string[] {
  type S = { ch: Channel; inApp: boolean; zip: boolean; price: boolean; booked: boolean; shell: number | null; mount: number | null };
  const by = new Map<string, S>();
  for (const r of rows) {
    if (!r.session_id) continue;
    const s = by.get(r.session_id) ?? { ch: channelOf(r.src, r.user_agent), inApp: IN_APP.test(r.user_agent ?? ''), zip: false, price: false, booked: false, shell: null, mount: null };
    if (r.zip) s.zip = true;
    if (r.step === 'price' || r.step === 'reserve') s.price = true;
    if (r.event === 'booking_persisted' || r.event === 'reserved') s.booked = true;
    if (r.event === 'first_screen' && r.detail) {
      const sh = Number(r.detail.shell_ms), mo = Number(r.detail.mount_ms);
      if (Number.isFinite(sh) && sh > 0) s.shell = sh;
      if (Number.isFinite(mo) && mo > 0) s.mount = mo;
    }
    by.set(r.session_id, s);
  }
  const all = [...by.values()];
  const names: Record<Channel, string> = { ads: 'Ad clicks (in the app)', form: 'Instant-form thank-you page', hanger: 'Door hangers', other: 'Other / direct' };
  const lines: string[] = [];
  for (const ch of ['ads', 'form', 'hanger', 'other'] as Channel[]) {
    const x = all.filter((s) => s.ch === ch && (ch !== 'ads' || s.inApp));
    if (!x.length) continue;
    lines.push(`${names[ch]}: ${x.length} visitors → ${x.filter((s) => s.zip).length} ZIP → ${x.filter((s) => s.price).length} price → ${x.filter((s) => s.booked).length} booked`);
  }
  const adOutside = all.filter((s) => s.ch === 'ads' && !s.inApp).length;
  if (adOutside) lines.push(`Not counted above: ${adOutside} ad-tagged visits from regular browsers (likely not real clicks). Strict ${all.length - adOutside} · inclusive ${all.length}.`);
  lines.push(`Instant-form leads (Meta): ${other.formLeads} · Calls/messages through MAP: ${other.mapMessages}`);
  const app = all.filter((s) => s.inApp);
  const shells = app.map((s) => s.shell).filter((v): v is number => v != null), mounts = app.map((s) => s.mount).filter((v): v is number => v != null);
  if (mounts.length) lines.push(`Load speed in the Facebook/Instagram app (${mounts.length} visits): first screen ${sec(pct(shells, .5))} typical · ${sec(pct(shells, .75))} slow 1 in 4 · page ready ${sec(pct(mounts, .5))} typical · ${sec(pct(mounts, .75))} slow 1 in 4`);
  return lines;
}

/* ── Clean baseline (owner, Dec 22): verified cold-ad visitors since the fixed site went live ──────── */
/** Cold ad = paid link opened in the Facebook/Instagram app, not the instant-form thank-you page. */
export function baselineLines(rows: FunnelRow[], startIso: string, target = [150, 200] as const): string[] {
  const by = new Map<string, { zip: boolean; price: boolean; booked: boolean }>();
  for (const r of rows) {
    if (!r.session_id || channelOf(r.src, r.user_agent) !== 'ads' || !IN_APP.test(r.user_agent ?? '')) continue;
    const s = by.get(r.session_id) ?? { zip: false, price: false, booked: false };
    if (r.zip) s.zip = true;
    if (r.step === 'price' || r.step === 'reserve') s.price = true;
    if (r.event === 'booking_persisted' || r.event === 'reserved') s.booked = true;
    by.set(r.session_id, s);
  }
  const v = [...by.values()], n = v.length, z = v.filter((s) => s.zip).length, p = v.filter((s) => s.price).length, b = v.filter((s) => s.booked).length;
  const pc = (k: number) => (n ? `${Math.round((k / n) * 1000) / 10}%` : '—');
  const since = new Date(startIso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return [
    `Since ${since} ET: ${n} verified cold-ad visitors → ${z} ZIP (${pc(z)}) → ${p} price (${pc(p)}) → ${b} booked (${pc(b)})`,
    n >= target[1] ? `Sample reached (${n}). Ready for a first directional read.` : `Sample: ${n} of ${target[0]}–${target[1]} needed for a first directional read. No conclusions yet.`,
  ];
}
