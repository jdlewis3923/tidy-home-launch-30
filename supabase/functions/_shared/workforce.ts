// Tidy — Workforce & Capacity engine (pure math; no I/O). Used by the workforce-center
// function and tested in src/test/workforce.test.ts.
//
// Capacity is measured in LABOR MINUTES PER WEEK, not member counts:
//   member weekly minutes = visits per year × minutes per visit ÷ 52 (planning average;
//   the scheduler's real occurrence dates stay the source of truth for any single day).
// Supply counts only READY Pros (every gate verified + owner sign-off + start date reached).
// Applicants, people in orientation and unverified Pros count as ZERO capacity.

export type WfService = 'cleaning' | 'lawn' | 'car';
export const WF_SERVICES: WfService[] = ['cleaning', 'lawn', 'car'];
export type WfStatus = 'GREEN' | 'WATCH' | 'RECRUIT' | 'EXPEDITE' | 'CRITICAL' | 'UNVERIFIED' | 'NO_READY_CAPACITY';
export type AdBand = 'eligible' | 'hold' | 'prioritize_capacity' | 'pause';

export interface WfConfig {
  reserve: number;          // 0.20 → planning ceiling 80%
  watch_at: number;         // committed ≥ 65%
  recruit_at: number;       // committed ≥ 75%
  forecast_at: number;      // forecast ≥ 80% inside the horizon
  critical_at: number;      // committed ≥ 90%
  lead_days: number;        // requisition → READY (21, measured later)
  contingency_days: number; // +7
  horizon_days: number;     // 28
  fallback_minutes_per_pro_week: Record<WfService, number | null>; // planning assumption when a Pro has no declared availability
  default_member_minutes_week: Record<WfService, number>;          // Road-to-80 / pipeline planning member
  pipeline_conversion: { low: number; base: number; high: number };
  pipeline_start_days: number; // a converted lead starts consuming capacity after this many days
  road80_mix: Record<WfService, number>;
  deep_clean_extra_share: number; // weekly cleaning: 1 of every 13 visits is a deep clean costing +X of a visit
  alerts_enabled: boolean;  // shadow mode until the owner turns it on
}

export const DEFAULT_WF_CONFIG: WfConfig = {
  reserve: 0.2, watch_at: 0.65, recruit_at: 0.75, forecast_at: 0.8, critical_at: 0.9,
  lead_days: 21, contingency_days: 7, horizon_days: 28,
  // 12 cleanings × 3 h and 45 cuts × 0.9 h — owner's planning numbers; car unknown until Ricky confirms.
  fallback_minutes_per_pro_week: { cleaning: 2160, lawn: 2430, car: null },
  // ~2 visits/month: Size 2 clean (3 h), Standard lawn every 2 weeks (0.9 h), SUV Shine Wash (0.75 h, 24/yr).
  default_member_minutes_week: { cleaning: Math.round(180 * 24 / 52), lawn: Math.round(54 * 26 / 52), car: Math.round(45 * 24 / 52) },
  pipeline_conversion: { low: 0.15, base: 0.25, high: 0.4 },
  pipeline_start_days: 14,
  road80_mix: { cleaning: 0.6, lawn: 0.3, car: 0.1 },
  deep_clean_extra_share: 0.5,
  alerts_enabled: false,
};

export const VISITS_PER_YEAR: Record<string, number> = { monthly: 12, biweekly: 26, every_2_weeks: 26, every2weeks: 26, weekly: 52, shine: 24, twice_monthly: 24 };

export function normCadence(v: unknown, service: WfService): string {
  const s = String(v ?? '').toLowerCase().replace(/[\s-]/g, '_');
  if (service === 'car') return 'shine';
  if (s.includes('week') && (s.includes('2') || s.includes('bi') || s.includes('every_2'))) return 'biweekly';
  if (s === 'biweekly' || s === 'every_other_week') return 'biweekly';
  if (s.includes('week')) return 'weekly';
  if (s.includes('month')) return 'monthly';
  return '';
}

export interface MemberLine { service: WfService; cadence: string; minutes_per_visit: number; estimated: boolean; key: string }

/** Average labor minutes per week for one member-service line. Weekly cleaning adds its quarterly deep clean (replaces a visit; costs extra time only). */
export function memberWeeklyMinutes(l: MemberLine, cfg: WfConfig = DEFAULT_WF_CONFIG): number {
  const per = VISITS_PER_YEAR[l.cadence] ?? 0;
  let mins = per * l.minutes_per_visit / 52;
  if (l.service === 'cleaning' && l.cadence === 'weekly') mins += (4 * l.minutes_per_visit * cfg.deep_clean_extra_share) / 52;
  return mins;
}

export interface ProSupply { id: string; name: string; service: WfService; ready: boolean; minutes_week: number | null; minutes_assumed: boolean; start_date: string | null; blockers: string[] }

/** Usable weekly minutes of READY Pros whose start date is on/before `onDate` (YYYY-MM-DD). Null = some ready Pro has no known minutes. */
export function supplyMinutes(pros: ProSupply[], service: WfService, onDate: string): { minutes: number; unknown: boolean; ready: number } {
  let minutes = 0, unknown = false, ready = 0;
  for (const p of pros) {
    if (p.service !== service || !p.ready) continue;
    if (p.start_date && p.start_date > onDate) continue;
    ready++;
    if (p.minutes_week == null) { unknown = true; continue; }
    minutes += p.minutes_week;
  }
  return { minutes, unknown, ready };
}

export function utilization(demand: number, supply: number): number | null {
  return supply > 0 ? demand / supply : null;
}

/** Cumulative Road to 80 booking target on a date, linear inside each scoreboard week. */
export function road80TargetOn(date: string, weeks: { end: string; cum: number }[], start = { date: '2026-12-24', cum: 1 }): number {
  const t = Date.parse(date);
  let prevD = Date.parse(start.date), prevC = start.cum;
  for (const w of weeks) {
    const d = Date.parse(w.end);
    if (t <= d) return prevC + (w.cum - prevC) * Math.max(0, Math.min(1, (t - prevD) / (d - prevD)));
    prevD = d; prevC = w.cum;
  }
  return weeks.length ? weeks[weeks.length - 1].cum : start.cum;
}

export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export interface WeekPoint { week_start: string; supply: number; committed: number; base: number; road80: number; util_committed: number | null; util_base: number | null; util_road80: number | null }

export interface ServiceInput {
  service: WfService;
  committed_minutes: number;     // booked + active members (unpaid counts)
  committed_members: number;
  unscheduled_members: number;   // booked, no first visit yet
  estimated_lines: number;       // lines whose size/cadence had to be estimated
  pipeline_leads: number;        // open in-area leads for this service
  bookings_now: number;          // total bookings (all services) today, for Road to 80 gap
  pros: ProSupply[];
  today: string;
  road80_weeks: { end: string; cum: number }[];
  scheduling_conflicts?: number; // booked visits in the next 7 days with no assignable Pro
}

export interface ServiceResult {
  service: WfService; status: WfStatus; reason: string; ad_band: AdBand;
  ready_pros: number; future_ready_pros: number; candidates: number;
  committed_minutes: number; supply_minutes: number; planning_capacity: number; planning_headroom: number;
  util_committed: number | null; supply_assumed: boolean; supply_unknown: boolean;
  timeline: WeekPoint[];
  need_by: string | null; need_by_lane: 'committed' | 'base' | 'road80' | null; recruit_by: string | null; orientation_by: string | null;
  gap_minutes_week: number; pro_equivalents: number | null;
  committed_members: number; unscheduled_members: number; estimated_lines: number; pipeline_leads: number;
  scheduling_conflicts: number; member_milestone: { at: number; action: string } | null;
}

export function evaluateService(inp: ServiceInput, cfg: WfConfig = DEFAULT_WF_CONFIG): ServiceResult {
  const s = inp.service;
  const memberMin = cfg.default_member_minutes_week[s];
  const nowSup = supplyMinutes(inp.pros, s, inp.today);
  const ceiling = 1 - cfg.reserve;
  const timeline: WeekPoint[] = [];
  let need_by: string | null = null; let need_lane: ServiceResult['need_by_lane'] = null; let worstForecast = 0; let worstSupply = nowSup.minutes;
  for (let w = 0; w < 6; w++) {
    const ws = addDays(inp.today, w * 7);
    const we = addDays(ws, 6);
    const sup = supplyMinutes(inp.pros, s, we).minutes;
    const pipeOn = w * 7 + 6 >= cfg.pipeline_start_days;
    const base = inp.committed_minutes + (pipeOn ? inp.pipeline_leads * cfg.pipeline_conversion.base * memberMin : 0);
    const gapBookings = Math.max(0, road80TargetOn(we, inp.road80_weeks) - inp.bookings_now);
    const road80 = inp.committed_minutes + gapBookings * cfg.road80_mix[s] * memberMin;
    const pt: WeekPoint = { week_start: ws, supply: Math.round(sup), committed: Math.round(inp.committed_minutes), base: Math.round(base), road80: Math.round(road80), util_committed: utilization(inp.committed_minutes, sup), util_base: utilization(base, sup), util_road80: utilization(road80, sup) };
    timeline.push(pt);
    const inHorizon = w * 7 <= cfg.horizon_days + 7;
    const lanes: [NonNullable<ServiceResult['need_by_lane']>, number][] = [['committed', inp.committed_minutes], ['base', base], ['road80', road80]];
    for (const [lane, dem] of lanes) {
      const breach = sup > 0 ? dem / sup >= cfg.forecast_at : dem > 0;
      if (breach && !need_by) { need_by = ws; need_lane = lane; }
    }
    if (inHorizon && Math.max(base, road80) > worstForecast) { worstForecast = Math.max(base, road80); worstSupply = sup; }
  }
  const util = utilization(inp.committed_minutes, nowSup.minutes);
  const recruit_by = need_by ? addDays(need_by, -(cfg.lead_days + cfg.contingency_days)) : null;
  const orientation_by = need_by ? addDays(need_by, -7) : null;
  const required = worstForecast / ceiling;
  const gap = Math.max(0, required - worstSupply);
  const perPro = cfg.fallback_minutes_per_pro_week[s];
  const pro_equivalents = gap > 0 ? (perPro ? Math.ceil(gap / perPro) : null) : 0;
  const assumed = inp.pros.some((p) => p.service === s && p.ready && p.minutes_assumed);
  const futureReady = inp.pros.filter((p) => p.service === s && p.ready && p.start_date && p.start_date > inp.today).length;
  const candidates = inp.pros.filter((p) => p.service === s && !p.ready).length;

  let status: WfStatus; let reason: string;
  if (nowSup.ready === 0 && inp.committed_minutes > 0) { status = 'CRITICAL'; reason = 'Booked work with no READY Pro'; }
  else if (nowSup.ready === 0) { status = 'NO_READY_CAPACITY'; reason = candidates ? `${candidates} Pro(s) not yet verified ready` : 'No Pro on the roster'; }
  else if (nowSup.unknown) { status = 'UNVERIFIED'; reason = 'A ready Pro has no confirmed weekly availability'; }
  else if (util != null && util >= cfg.critical_at) { status = 'CRITICAL'; reason = `Committed ${Math.round(util * 100)}% ≥ ${cfg.critical_at * 100}%`; }
  else if (recruit_by && recruit_by < inp.today && need_lane !== 'road80') { status = 'EXPEDITE'; reason = `${need_lane} forecast crosses ${cfg.forecast_at * 100}% on ${need_by}; recruit-by ${recruit_by} already passed`; }
  else if (util != null && util >= cfg.recruit_at) { status = 'RECRUIT'; reason = `Committed ${Math.round(util * 100)}% ≥ ${cfg.recruit_at * 100}%`; }
  else if (need_by && need_lane !== 'road80' && Date.parse(need_by) - Date.parse(inp.today) <= (cfg.horizon_days + cfg.contingency_days) * 86_400_000) { status = 'RECRUIT'; reason = `${need_lane} forecast crosses ${cfg.forecast_at * 100}% week of ${need_by}`; }
  else if (util != null && util >= cfg.watch_at) { status = 'WATCH'; reason = `Committed ${Math.round(util * 100)}% ≥ ${cfg.watch_at * 100}%`; }
  else if (need_by && need_lane === 'road80') { status = 'WATCH'; reason = `Road-to-80 target would cross ${cfg.forecast_at * 100}% week of ${need_by} (planning review, not a booking)`; }
  else { status = 'GREEN'; reason = assumed ? 'Under thresholds (capacity uses planning assumption)' : 'Under thresholds'; }

  const conflicts = inp.scheduling_conflicts ?? 0;
  if (conflicts > 0 && status !== 'CRITICAL') { status = 'CRITICAL'; reason = `${conflicts} booked visit(s) in the next 7 days with no assigned Pro`; }
  return {
    service: s, status, reason, ad_band: adBand(util, nowSup.ready, conflicts > 0),
    scheduling_conflicts: conflicts, member_milestone: s === 'cleaning' ? memberMilestone(inp.committed_members) : null,
    ready_pros: nowSup.ready, future_ready_pros: futureReady, candidates,
    committed_minutes: Math.round(inp.committed_minutes), supply_minutes: Math.round(nowSup.minutes), planning_capacity: Math.round(nowSup.minutes * ceiling),
    planning_headroom: Math.round(nowSup.minutes * ceiling - inp.committed_minutes), util_committed: util, supply_assumed: assumed, supply_unknown: nowSup.unknown,
    timeline, need_by, need_by_lane: need_lane, recruit_by, orientation_by,
    gap_minutes_week: Math.round(gap), pro_equivalents,
    committed_members: inp.committed_members, unscheduled_members: inp.unscheduled_members, estimated_lines: inp.estimated_lines, pipeline_leads: inp.pipeline_leads,
  };
}

/** Marketing response to capacity (Road to 80 money plan). */
export function adBand(util: number | null, readyPros: number, schedulingConflict = false): AdBand {
  if (!readyPros || util == null || schedulingConflict) return 'pause';
  if (util >= 0.9) return 'pause';
  if (util >= 0.8) return 'prioritize_capacity';
  if (util >= 0.7) return 'hold';
  return 'eligible';
}

/** Secondary planning milestones (owner): cleaning members 12 / 20 / 35 / 45. The labor-hour forecast above always overrides them. */
export const CLEANING_MEMBER_MILESTONES: { at: number; action: string }[] = [
  { at: 12, action: 'Start recruiting cleaning Pro #2' }, { at: 20, action: 'Cleaning Pro #2 oriented and available' },
  { at: 35, action: 'Start recruiting cleaning Pro #3' }, { at: 45, action: 'Cleaning Pro #3 available or confirmed backup' },
];
export function memberMilestone(members: number): { at: number; action: string } | null {
  let hit: { at: number; action: string } | null = null;
  for (const m of CLEANING_MEMBER_MILESTONES) if (members >= m.at) hit = m;
  return hit;
}

// ---------- readiness gates ----------
export interface GateRow { key: string; label: string; ok: boolean | null; detail?: string }
export interface ApplicantLike {
  contracts_signed?: boolean | null; w9_status?: string | null; bg_check_status?: string | null; checkr_report_status?: string | null;
  coi_review_status?: string | null; coi_general_liability_status?: string | null; coi_expires_at?: string | null; insurance_status?: string | null; insurance_expires_at?: string | null;
  badge_status?: string | null; training_passed?: boolean | null; attended_orientation?: boolean; available_minutes_week?: number | null; start_date?: string | null;
  owner_ready_at?: string | null;
}
const okish = (v: unknown, good: string[]) => (v == null || v === '' ? null : good.includes(String(v).toLowerCase()));

export function readinessGates(a: ApplicantLike, today: string): GateRow[] {
  const coiOk = okish(a.coi_review_status, ['approved', 'verified']) ?? okish(a.coi_general_liability_status, ['verified', 'approved', 'active']) ?? okish(a.insurance_status, ['verified', 'active']);
  const coiExp = a.coi_expires_at ?? a.insurance_expires_at ?? null;
  const coiValid = coiOk === true ? (coiExp ? coiExp.slice(0, 10) >= today : true) : coiOk;
  return [
    { key: 'agreement', label: 'Agreement signed', ok: a.contracts_signed == null ? null : !!a.contracts_signed },
    { key: 'w9', label: 'W-9 on file', ok: okish(a.w9_status, ['complete', 'completed', 'received', 'verified', 'on_file']) },
    { key: 'background', label: 'Background check cleared', ok: okish(a.checkr_report_status, ['clear', 'cleared']) ?? okish(a.bg_check_status, ['clear', 'cleared', 'passed']) },
    { key: 'insurance', label: 'Insurance verified and current', ok: coiValid, detail: coiExp ? `expires ${coiExp.slice(0, 10)}` : undefined },
    { key: 'badge', label: 'ID badge active', ok: okish(a.badge_status, ['active']) },
    { key: 'orientation', label: 'Orientation + knowledge check', ok: a.training_passed ? true : a.attended_orientation ? null : false, detail: a.attended_orientation && !a.training_passed ? 'attended; check not passed' : undefined },
    { key: 'availability', label: 'Weekly availability confirmed', ok: a.available_minutes_week ? true : false, detail: a.available_minutes_week ? `${Math.round(a.available_minutes_week / 60)} h/week` : undefined },
    { key: 'start', label: 'Start date set', ok: a.start_date ? true : false, detail: a.start_date ?? undefined },
    { key: 'owner', label: 'Owner sign-off', ok: a.owner_ready_at ? true : false, detail: a.owner_ready_at?.slice(0, 10) },
  ];
}
export const isReady = (g: GateRow[]) => g.every((x) => x.ok === true);

// ---------- finance signal ----------
export interface ChannelFin { channel: string; spend_cents: number; bookings: number; matured_leads: number; quoted: number; in_area: number; paying_members: number; capacity_band: AdBand }
export type FinSignal = 'GO' | 'HOLD' | 'CUT' | 'ACTIVE';
export function channelSignal(c: ChannelFin, paid: boolean): { signal: FinSignal; why: string; cpb: number | null; cppm: number | null } {
  const cpb = c.bookings ? c.spend_cents / 100 / c.bookings : null;
  const cppm = c.paying_members ? c.spend_cents / 100 / c.paying_members : null;
  if (!paid) return { signal: 'ACTIVE', why: 'Non-paid channel (costs tracked, no budget signal)', cpb, cppm };
  const quoteRate = c.in_area ? c.quoted / c.in_area : null;
  if (c.capacity_band === 'pause') return { signal: 'CUT', why: 'Service capacity over 90% or no ready Pro — pause paid acquisition', cpb, cppm };
  if (c.bookings === 0 && c.spend_cents >= 30000 && c.matured_leads >= 1) return { signal: 'CUT', why: 'Hard stop: $300 spent, 0 bookings from matured leads', cpb, cppm };
  if (cpb != null && cpb > 300 && c.bookings >= 3) return { signal: 'CUT', why: `Cost per booking $${Math.round(cpb)} > $300 on matured leads`, cpb, cppm };
  if (c.bookings >= 3 && cpb != null && cpb <= 150 && (quoteRate ?? 0) >= 0.8 && c.capacity_band === 'eligible') return { signal: 'GO', why: 'Eligible to raise (lowest of +25%, week max, remaining budget, capacity)', cpb, cppm };
  const whys: string[] = [];
  if (c.bookings < 3) whys.push(`${c.bookings}/3 bookings to judge`);
  if (cpb != null && cpb > 150) whys.push(`CPB $${Math.round(cpb)}`);
  if (quoteRate != null && quoteRate < 0.8) whys.push(`quote rate ${Math.round(quoteRate * 100)}%`);
  if (c.capacity_band !== 'eligible') whys.push(`capacity ${c.capacity_band.replace('_', ' ')}`);
  return { signal: 'HOLD', why: whys.join(' · ') || 'Holding', cpb, cppm };
}

// ---------- Stage 2 (Dec 26 2026): day coverage, continuity and demand gaps ----------
// Pure: inputs are plain rows the edge function loads. Nothing here changes data.
export const DAY_NUM: Record<string, number> = { monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
export interface CovServiceDay { service: string; zip: string; weekday: number; active: boolean }
export interface CovClaim { pro_user_id: string; service: string; zip: string; weekday: number; status: string }
export interface CovAvail { pro_user_id: string; service: string; kind: string; weekday: number; zips: string[]; confirmed: boolean }
export interface CovBooking { id: string; user_id: string; service: string; zip: string; weekday: number; claim_id: string | null; regular_pro_user_id: string | null; backup_pro_user_id: string | null; absence_preference: string | null }
export interface CovRequest { who: string; service: string; zip: string; weekday: number; at: string; source: 'day_request' | 'booking_preference' | 'booking_alternate' }
export interface CoverageInput { today: string; serviceDays: CovServiceDay[]; claims: CovClaim[]; availability: CovAvail[]; bookings: CovBooking[]; requests: CovRequest[]; openItemsByBooking: Record<string, string>; names: Record<string, string>; reviewThreshold?: number; windowDays?: number }
export interface CoverageCell { service: string; zip: string; weekday: number; state: 'covered' | 'request_only'; regular_pros: string[]; confirmed_extra: number; potential_extra: number; members: number; requests_14d: number }
export interface DemandGap { service: string; zip: string; weekday: number; prospects: number; sources: string[]; review: boolean }
export interface ContinuityRow { booking_id: string; service: string; zip: string; weekday: number; regular: string | null; backup: string | null; absence_preference: string; open_item: string | null; risk: boolean }

export function coverageReport(i: CoverageInput) {
  const windowDays = i.windowDays ?? 14, threshold = i.reviewThreshold ?? 3;
  const since = new Date(Date.parse(i.today) - windowDays * 86_400_000).toISOString().slice(0, 10);
  const key = (s: string, z: string, w: number) => `${s}|${z}|${w}`;
  const activeClaims = i.claims.filter((c) => c.status === 'active');
  const covered = new Set(activeClaims.map((c) => key(c.service, c.zip, c.weekday)));
  const name = (id: string | null | undefined) => (id ? i.names[id] ?? 'Pro' : null);
  const recent = i.requests.filter((r) => r.at.slice(0, 10) >= since);
  const served = new Map<string, CovServiceDay>();
  for (const d of i.serviceDays) if (d.active) served.set(key(d.service, d.zip, d.weekday), d);
  const coverage: CoverageCell[] = [...served.values()].sort((a, b) => a.service.localeCompare(b.service) || a.zip.localeCompare(b.zip) || a.weekday - b.weekday).map((d) => {
    const k = key(d.service, d.zip, d.weekday);
    const ex = i.availability.filter((a) => a.service === d.service && a.weekday === d.weekday && (a.zips.length === 0 || a.zips.includes(d.zip)));
    return {
      service: d.service, zip: d.zip, weekday: d.weekday, state: covered.has(k) ? 'covered' : 'request_only',
      regular_pros: activeClaims.filter((c) => key(c.service, c.zip, c.weekday) === k).map((c) => name(c.pro_user_id) as string),
      confirmed_extra: ex.filter((a) => a.confirmed).length, potential_extra: ex.filter((a) => !a.confirmed).length,
      members: i.bookings.filter((b) => key(b.service, b.zip, b.weekday) === k).length,
      requests_14d: new Set(recent.filter((r) => key(r.service, r.zip, r.weekday) === k).map((r) => r.who)).size,
    };
  });
  // A gap = distinct in-area prospects asking for a served day that no active Pro covers, in the window.
  const gapMap = new Map<string, { who: Set<string>; src: Set<string>; s: string; z: string; w: number }>();
  for (const r of recent) {
    const k = key(r.service, r.zip, r.weekday);
    if (covered.has(k) || !served.has(k)) continue;
    const g = gapMap.get(k) ?? { who: new Set<string>(), src: new Set<string>(), s: r.service, z: r.zip, w: r.weekday };
    g.who.add(r.who); g.src.add(r.source); gapMap.set(k, g);
  }
  const demand_gaps: DemandGap[] = [...gapMap.values()].map((g) => ({ service: g.s, zip: g.z, weekday: g.w, prospects: g.who.size, sources: [...g.src].sort(), review: g.who.size >= threshold }))
    .sort((a, b) => b.prospects - a.prospects);
  const continuity: ContinuityRow[] = i.bookings.map((b) => {
    const open = i.openItemsByBooking[b.id] ?? null;
    return { booking_id: b.id, service: b.service, zip: b.zip, weekday: b.weekday, regular: name(b.regular_pro_user_id), backup: name(b.backup_pro_user_id), absence_preference: b.absence_preference ?? 'ask', open_item: open, risk: !b.backup_pro_user_id || !!open };
  });
  return {
    coverage, demand_gaps, continuity,
    totals: {
      served_days: coverage.length, request_only_days: coverage.filter((c) => c.state === 'request_only').length,
      members: continuity.length, without_backup: continuity.filter((c) => !c.backup).length, open_items: continuity.filter((c) => c.open_item).length,
      gaps_for_review: demand_gaps.filter((g) => g.review).length,
    },
  };
}
