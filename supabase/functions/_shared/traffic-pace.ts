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

/* ── Measurement period (owner, Dec 22): EN vs ES, after the fixed site is verified live ─────────────── */
export type MeasureCfg = { start: string; deployed_at?: string; web_daily?: number; form_daily?: number; baseline_zip_pct?: number; target?: [number, number]; actual_spend?: { web?: number; form?: number; through?: string } };
type Rsv = { lang: string | null; src: string | null; created_at: string };
type Lead = { lang: string | null; created_at: string };
const QA_SRC = /^(internal|qa|claude|agent|test)/i;
export function measurementLines(rows: FunnelRow[], reservations: Rsv[], leads: Lead[], cfg: MeasureCfg, now = Date.now()): string[] {
  const web = cfg.web_daily ?? 15, form = cfg.form_daily ?? 5, base = cfg.baseline_zip_pct ?? 7, [lo, hi] = cfg.target ?? [150, 200];
  const days = Math.max(0, (now - Date.parse(cfg.start)) / 864e5);
  type S = { lang: string; zip: boolean; svc: boolean; price: boolean; form: boolean; booked: boolean; shell: number | null; mount: number | null };
  const by = new Map<string, S>();
  for (const r of rows) {
    if (!r.session_id || QA_SRC.test(r.src ?? '') || /HeadlessChrome/i.test(r.user_agent ?? '')) continue;
    if (channelOf(r.src, r.user_agent) !== 'ads' || !IN_APP.test(r.user_agent ?? '')) continue;
    const s = by.get(r.session_id) ?? { lang: (r as FunnelRow & { lang?: string }).lang === 'es' ? 'es' : 'en', zip: false, svc: false, price: false, form: false, booked: false, shell: null, mount: null };
    if (r.zip) s.zip = true;
    if (r.event === 'service_selected' || r.step === 'sizes' || r.step === 'price' || r.step === 'reserve') s.svc = true;
    if (r.step === 'price' || r.step === 'reserve') s.price = true;
    if (r.step === 'reserve') s.form = true;
    if (r.event === 'booking_persisted' || r.event === 'reserved') s.booked = true;
    if (r.event === 'first_screen' && r.detail) { const a = Number(r.detail.shell_ms), b = Number(r.detail.mount_ms); if (a > 0) s.shell = a; if (b > 0) s.mount = b; }
    by.set(r.session_id, s);
  }
  const all = [...by.values()];
  const pc = (k: number, n: number) => (n ? `${Math.round((k / n) * 1000) / 10}%` : '—');
  const money = (v: number) => `$${v.toFixed(2)}`;
  const spend = web * days;
  const et = (iso: string) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const lines = [`Fixed site live ${cfg.deployed_at ? et(cfg.deployed_at) : '—'} ET · measurement started ${et(cfg.start)} ET (after the live test booking and website ads delivering).`,
    `Budget (not actual spend): ${money(spend)} website ads ($${web}/day) + ${money(form * days)} instant form ($${form}/day) over ${days.toFixed(1)} days.` +
    (cfg.actual_spend ? ` Actual Meta spend${cfg.actual_spend.through ? ` through ${cfg.actual_spend.through}` : ''}: website ${money(cfg.actual_spend.web ?? 0)} · instant form ${money(cfg.actual_spend.form ?? 0)}.` : ' Actual spend is pulled from Ads Manager at each review.')];
  for (const lang of ['en', 'es'] as const) {
    const x = all.filter((s) => s.lang === lang), n = x.length;
    const c = (f: (s: S) => boolean) => x.filter(f).length;
    const sh = x.map((s) => s.shell).filter((v): v is number => v != null), mo = x.map((s) => s.mount).filter((v): v is number => v != null);
    const L = lang === 'en' ? 'English' : 'Spanish';
    lines.push(`${L}: ${n} verified cold-ad visitors · cost per visitor ${n ? money(spend * (n / Math.max(1, all.length)) / n) : '—'} · first screen ${sec(pct(sh, .5))} typical (${sec(pct(sh, .75))} slow) · page ready ${sec(pct(mo, .5))}`);
    lines.push(`${L}: ZIP ${pc(c((s) => s.zip), n)} · service ${pc(c((s) => s.svc), n)} · price ${pc(c((s) => s.price), n)} · booking form ${c((s) => s.form)} reached, ${pc(c((s) => s.booked), c((s) => s.form))} completed · ${c((s) => s.booked)} booked`);
    const ld = leads.filter((l) => (l.lang === 'es' ? 'es' : 'en') === lang).length;
    const mb = reservations.filter((r) => (r.lang === 'es' ? 'es' : 'en') === lang && /^(map|meta-lead|meta-text)/i.test(r.src ?? '')).length;
    lines.push(`${L}: instant-form leads ${ld} · bookings confirmed through MAP / form follow-up ${mb}`);
  }
  // Cost per successful booking, by channel (paying members are the goal; visitors and leads are steps toward it).
  const webBooked = all.filter((s) => s.booked).length;
  const formBooked = reservations.filter((r) => /^(map|meta-lead|meta-text)/i.test(r.src ?? '')).length;
  const webCost = cfg.actual_spend?.web ?? spend, formCost = cfg.actual_spend?.form ?? form * days, basis = cfg.actual_spend ? 'actual spend' : 'budget';
  lines.push(`Cost per booking (${basis}): website ${webBooked ? money(webCost / webBooked) : `— (${money(webCost)}, 0 bookings)`} · instant form ${formBooked ? money(formCost / formBooked) : `— (${money(formCost)}, 0 bookings)`}`);
  const n = all.length, z = all.filter((s) => s.zip).length;
  lines.push(n >= hi ? `Sample reached: ${n} visitors. ZIP rate ${pc(z, n)} vs the earlier ${base}% baseline. Ready for review; nothing is changed automatically.`
    : `Sample: ${n} of ${lo}–${hi} verified cold-ad visitors. ZIP rate so far ${pc(z, n)} (earlier baseline ${base}%). No conclusions yet.`);
  return lines;
}
