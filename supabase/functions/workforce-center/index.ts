import '../_shared/http.ts';
// Tidy — workforce-center. Workforce & Capacity + growth finance for /admin/capacity.
//   report   (admin)  → live capacity by labor minutes, readiness matrix, requisitions, finance; saves app_settings.workforce_snapshot
//   snapshot (cron)   → same, plus idempotent requisition reconcile (one open per service). Alerts only when
//                        workforce_config.alerts_enabled (shadow mode until the owner turns it on).
//   owner_ready / req_update / spend_add / config_update (admin) → audited owner actions.
// Never contacts Pros, candidates or customers; never changes visits, ads or pay. Math lives in _shared/workforce.ts.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { isCronAuthorized } from '../_shared/cron-auth.ts';
import { withCronCompletion } from '../_shared/cron-completion.ts';
import { writeAlert } from '../_shared/alerts.ts';
import {
  WF_SERVICES, type WfService, type WfConfig, DEFAULT_WF_CONFIG, normCadence, memberWeeklyMinutes, evaluateService,
  readinessGates, isReady, channelSignal, road80TargetOn, type ProSupply, type ServiceResult, type AdBand,
  coverageReport, DAY_NUM, type CovRequest,
} from '../_shared/workforce.ts';
// Tolerant list reader: services fields are arrays, comma strings, or {service: true} objects depending on source.
const asList = (v: unknown): string[] => Array.isArray(v) ? v.map((x) => typeof x === 'string' ? x : String((x as Row)?.service ?? (x as Row)?.key ?? '')) : typeof v === 'string' ? v.split(/[,\s]+/) : v && typeof v === 'object' ? Object.entries(v as Row).filter(([, on]) => on).map(([k]) => k) : [];

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const AREA = ['33156', '33183', '33186'];
const DAY = 86_400_000;
const todayET = () => new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);

function svcOf(v: unknown): WfService | null {
  const s = String(v ?? '').toLowerCase();
  if (s.startsWith('clean')) return 'cleaning';
  if (s.startsWith('lawn')) return 'lawn';
  if (['car', 'detailing', 'car_care', 'shine', 'car_wash', 'd'].includes(s)) return 'car';
  if (s === 'c') return 'cleaning';
  if (s === 'l') return 'lawn';
  return null;
}
const DB_SVC: Record<WfService, string> = { cleaning: 'cleaning', lawn: 'lawn', car: 'detailing' };

export function channelOf(src: unknown, source?: unknown): string {
  const s = String(src ?? '').toLowerCase(), so = String(source ?? '').toLowerCase();
  if (so.startsWith('lsa') || s.startsWith('lsa') || s.startsWith('gbp')) return 'lsa';
  if (so.startsWith('meta') || so.includes('facebook') || so.includes('instagram') || s.startsWith('meta') || s.startsWith('fbg') || s.startsWith('ig')) return 'meta';
  if (s.startsWith('pt-') || s.startsWith('pt_') || so === 'partner') return 'partners';
  if (s.startsWith('cm-') || s.startsWith('re-') || so === 'community' || so === 'realtor') return 'community';
  if (s.startsWith('nd') || so.includes('nextdoor')) return 'nextdoor';
  if (s.startsWith('r-') || s.includes('refer') || so.includes('refer')) return 'referrals';
  if (s.startsWith('hanger') || s === 'neighbor' || s.startsWith('doorhanger')) return 'door_hangers';
  return 'organic';
}
const PAID = new Set(['lsa', 'meta']);
const CHANNELS = ['lsa', 'meta', 'partners', 'community', 'nextdoor', 'referrals', 'door_hangers', 'organic'];

async function loadConfig(): Promise<WfConfig> {
  const { data } = await db.from('app_settings').select('value').eq('key', 'workforce_config').maybeSingle();
  const v = (data?.value ?? {}) as Partial<WfConfig>;
  return { ...DEFAULT_WF_CONFIG, ...v, fallback_minutes_per_pro_week: { ...DEFAULT_WF_CONFIG.fallback_minutes_per_pro_week, ...(v.fallback_minutes_per_pro_week ?? {}) }, default_member_minutes_week: { ...DEFAULT_WF_CONFIG.default_member_minutes_week, ...(v.default_member_minutes_week ?? {}) }, road80_mix: { ...DEFAULT_WF_CONFIG.road80_mix, ...(v.road80_mix ?? {}) }, pipeline_conversion: { ...DEFAULT_WF_CONFIG.pipeline_conversion, ...(v.pipeline_conversion ?? {}) } };
}

// Stage 2: day coverage, continuity (regular + backup Pro per member-service) and demand gaps.
async function loadScheduling(today: string) {
  const since = new Date(Date.parse(today) - 20 * DAY).toISOString();
  const [sd, cl, av, bk, wl, rs, ri, ap] = await Promise.all([
    db.from('service_days').select('service, zip, weekday, active, close_effective'),
    db.from('pro_day_claims').select('id, pro_user_id, service, zip, weekday, status').neq('status', 'ended'),
    db.from('pro_availability').select('pro_user_id, service, kind, weekday, zips, confirmed_at').eq('active', true),
    db.from('customer_bookings').select('id, user_id, service, zip, weekday, claim_id, backup_pro_user_id, absence_preference').eq('status', 'active'),
    db.from('sched_waitlist').select('user_id, service, zip, weekday, kind, status, created_at').eq('kind', 'day').in('status', ['waiting', 'offered']),
    db.from('reservations').select('id, services, zip, preferred_day, alternate_days, status, is_test_row, created_at').gte('created_at', since).neq('status', 'canceled'),
    db.from('reschedule_items').select('booking_id, kind').eq('status', 'open'),
    db.from('applicants').select('contractor_id, first_name, last_name').not('contractor_id', 'is', null),
  ]);
  const names: Record<string, string> = {};
  for (const a of (ap.data ?? []) as Row[]) names[a.contractor_id] = `${a.first_name ?? ''} ${String(a.last_name ?? '').slice(0, 1)}`.trim();
  const claims = (cl.data ?? []) as Row[];
  const claimPro = new Map(claims.map((c) => [c.id, c.pro_user_id]));
  const requests: CovRequest[] = [];
  for (const w of (wl.data ?? []) as Row[]) if (w.weekday) requests.push({ who: `u:${w.user_id}`, service: String(w.service), zip: w.zip, weekday: w.weekday, at: w.created_at, source: 'day_request' });
  for (const r of (rs.data ?? []) as Row[]) {
    if (r.is_test_row || !AREA.includes(String(r.zip))) continue;
    const pref = DAY_NUM[String(r.preferred_day ?? '').toLowerCase()];
    for (const svc of (r.services ?? []) as string[]) {
      if (pref) requests.push({ who: `r:${r.id}`, service: svc, zip: r.zip, weekday: pref, at: r.created_at, source: 'booking_preference' });
      for (const d of (r.alternate_days ?? []) as string[]) { const n = DAY_NUM[d.toLowerCase()]; if (n) requests.push({ who: `r:${r.id}`, service: svc, zip: r.zip, weekday: n, at: r.created_at, source: 'booking_alternate' }); }
    }
  }
  const openItemsByBooking: Record<string, string> = {};
  for (const it of (ri.data ?? []) as Row[]) if (it.booking_id) openItemsByBooking[it.booking_id] = it.kind;
  const report = coverageReport({
    today, names, requests, openItemsByBooking,
    serviceDays: ((sd.data ?? []) as Row[]).map((d) => ({ service: String(d.service), zip: d.zip, weekday: d.weekday, active: !!d.active && !d.close_effective })),
    claims: claims.map((c) => ({ pro_user_id: c.pro_user_id, service: String(c.service), zip: c.zip, weekday: c.weekday, status: c.status })),
    availability: ((av.data ?? []) as Row[]).map((a) => ({ pro_user_id: a.pro_user_id, service: String(a.service), kind: a.kind, weekday: a.weekday, zips: a.zips ?? [], confirmed: !!a.confirmed_at })),
    bookings: ((bk.data ?? []) as Row[]).map((b) => ({ id: b.id, user_id: b.user_id, service: String(b.service), zip: b.zip, weekday: b.weekday, claim_id: b.claim_id, regular_pro_user_id: claimPro.get(b.claim_id) ?? null, backup_pro_user_id: b.backup_pro_user_id, absence_preference: b.absence_preference })),
  });
  // Qualified backup candidates per service (active roster with a login), for the owner's backup picker.
  const backups: Record<string, { id: string; name: string }[]> = {};
  for (const c of claims) { const list = backups[String(c.service)] ?? (backups[String(c.service)] = []); if (!list.some((x) => x.id === c.pro_user_id)) list.push({ id: c.pro_user_id, name: names[c.pro_user_id] ?? 'Pro' }); }
  for (const a of (av.data ?? []) as Row[]) { const list = backups[String(a.service)] ?? (backups[String(a.service)] = []); if (!list.some((x) => x.id === a.pro_user_id)) list.push({ id: a.pro_user_id, name: names[a.pro_user_id] ?? 'Pro' }); }
  return { ...report, backup_candidates: backups };
}

async function build() {
  const today = todayET();
  const cfg = await loadConfig();
  const q = await Promise.all([
    db.from('app_settings').select('key, value').in('key', ['road_to_80', 'ad_spend']),
    db.from('sched_budget_hours').select('service, size_tier, visit_kind, hours'),
    db.from('pro_pay_profiles').select('name, service_line, applicant_id, active, is_test, started_on').eq('active', true).eq('is_test', false),
    db.from('applicants').select('id, first_name, last_name, service, current_stage, contractor_id, contracts_signed, w9_status, bg_check_status, checkr_report_status, coi_review_status, coi_general_liability_status, coi_expires_at, insurance_status, insurance_expires_at, badge_status, training_passed, available_minutes_week, start_date, gate_confirmations, is_test_row, training_scheduled_at').or('is_test_row.is.null,is_test_row.eq.false'),
    db.from('orientation_attendees').select('applicant_id, attended'),
    db.from('subscriptions').select('id, user_id, services, cadence, frequency, size_tier, sizes_json, plan_lines, status, is_test, is_sample, first_charge_at, monthly_total_cents, car_wash_key').eq('status', 'active'),
    db.from('reservations').select('id, services, status, quote, cleaning_selected_size, cleaning_verified_size, lawn_verified_size, car_waiting, waitlist_services, first_visit_on, subscription_id, is_test_row, src, phone, created_at').eq('is_test_row', false),
    db.from('leads').select('id, phone, zip, source, details, created_at').gte('created_at', new Date(Date.now() - 45 * DAY).toISOString()),
    db.from('workforce_requisitions').select('*').order('created_at', { ascending: false }).limit(50),
    db.from('channel_spend').select('day, channel, cents, source, note'),
    db.from('invoices').select('subscription_id, amount_cents, status').eq('status', 'paid'),
    db.from('pro_pay_lines').select('pay_cents, is_test'),
    db.from('founding_grants').select('reservation_id, status'),
    db.from('referral_credits').select('amount_cents, status'),
    db.from('visits').select('service, visit_date, status, assigned_pro_id, is_sample').gte('visit_date', today).lte('visit_date', new Date(Date.parse(today) + 7 * DAY).toISOString().slice(0, 10)).in('status', ['scheduled', 'on_the_way']),
    db.from('visit_ratings').select('stars, rating, created_at').gte('created_at', new Date(Date.now() - 30 * DAY).toISOString()),
    db.from('redo_requests').select('id, is_test_row, requested_at').gte('requested_at', new Date(Date.now() - 30 * DAY).toISOString()),
  ]);
  const [settings, hoursQ, prosQ, appsQ, attQ, subsQ, resQ, leadsQ, reqQ, spendQ, invQ, payQ, fgQ, rcQ, visQ, ratQ, redoQ] = q;
  for (const r of q) if (r.error && !String(r.error.message).includes('does not exist')) throw r.error;

  const set = new Map((settings.data ?? []).map((r: Row) => [r.key, r.value]));
  const road80 = (set.get('road_to_80') ?? {}) as Row;
  const weeks = ((road80.weeks ?? []) as Row[]).map((w) => ({ end: String(w.end), cum: Number(w.cum) }));
  const hours = new Map<string, number>();
  for (const h of hoursQ.data ?? []) hours.set(`${h.service}:${h.size_tier}:${h.visit_kind}`, Number(h.hours));
  const minutesFor = (s: WfService, size: number) => {
    const kind = s === 'car' ? 'maintenance_wash' : 'standard';
    const h = hours.get(`${DB_SVC[s]}:${size}:${kind}`);
    return h ? h * 60 : null;
  };

  // ---------- supply + readiness ----------
  const attended = new Set((attQ.data ?? []).filter((a: Row) => a.attended).map((a: Row) => a.applicant_id));
  const apps = new Map((appsQ.data ?? []).map((a: Row) => [a.id, a]));
  const roster: (ProSupply & { gates: ReturnType<typeof readinessGates>; source: string; applicant_id: string | null })[] = [];
  const seenApps = new Set<string>();
  for (const p of prosQ.data ?? []) {
    const s = svcOf(p.service_line); if (!s) continue;
    const a = p.applicant_id ? apps.get(p.applicant_id) : null;
    if (a) seenApps.add(a.id);
    roster.push(proEntry(s, String(p.name), a, today, cfg, 'roster'));
  }
  // Candidates in the hiring pipeline (not yet on the roster) — never supply until READY.
  const ACTIVE_STAGES = ['screening', 'interview', 'interviewed', 'offer', 'offered', 'hired', 'orientation', 'oriented', 'onboarding', 'documents', 'signing', 'active', 'bench'];
  for (const a of appsQ.data ?? []) {
    if (seenApps.has(a.id)) continue;
    const st = String(a.current_stage ?? '').toLowerCase();
    if (!a.contractor_id && !ACTIVE_STAGES.some((x) => st.includes(x))) continue;
    const s = svcOf(a.service); if (!s) continue;
    roster.push(proEntry(s, `${a.first_name ?? ''} ${a.last_name ?? ''}`.trim(), a, today, cfg, 'pipeline'));
  }
  function proEntry(s: WfService, name: string, a: Row | null | undefined, td: string, c: WfConfig, source: string) {
    const gates = readinessGates(a ? { ...a, attended_orientation: attended.has(a.id), owner_ready_at: a.gate_confirmations?.owner_ready_at ?? null } : {}, td);
    if (!a) gates.unshift({ key: 'record', label: 'Applicant record linked', ok: false, detail: 'No hiring record linked to this Pro' });
    const ready = !!a && isReady(gates);
    const declared = a?.available_minutes_week ? Number(a.available_minutes_week) : null;
    const fb = c.fallback_minutes_per_pro_week[s];
    return { id: a?.id ?? `pro:${name}`, applicant_id: a?.id ?? null, name, service: s, ready, minutes_week: declared ?? fb, minutes_assumed: declared == null, start_date: a?.start_date ?? null, blockers: gates.filter((g) => g.ok !== true).map((g) => g.label), gates, source };
  }

  // ---------- committed demand (labor minutes / week) ----------
  const demand: Record<WfService, { minutes: number; members: number; unscheduled: number; estimated: number; lines: Row[] }> = { cleaning: { minutes: 0, members: 0, unscheduled: 0, estimated: 0, lines: [] }, lawn: { minutes: 0, members: 0, unscheduled: 0, estimated: 0, lines: [] }, car: { minutes: 0, members: 0, unscheduled: 0, estimated: 0, lines: [] } };
  const addLine = (s: WfService, cadRaw: unknown, sizeRaw: unknown, key: string, unscheduled: boolean, defaultSize: number) => {
    let est = false;
    let cad = normCadence(cadRaw, s); if (!cad) { cad = 'monthly'; est = true; }
    let size = Number(sizeRaw); if (!Number.isFinite(size) || size < 1) { size = defaultSize; est = true; }
    let mpv = minutesFor(s, size); if (mpv == null) { mpv = minutesFor(s, defaultSize) ?? cfg.default_member_minutes_week[s]; est = true; }
    const mins = memberWeeklyMinutes({ service: s, cadence: cad, minutes_per_visit: mpv, estimated: est, key }, cfg);
    const d = demand[s]; d.minutes += mins; d.members++; if (unscheduled) d.unscheduled++; if (est) d.estimated++;
    d.lines.push({ key, cadence: cad, size, minutes_per_visit: Math.round(mpv), weekly_minutes: Math.round(mins), estimated: est, unscheduled });
  };
  const subsLive = (subsQ.data ?? []).filter((s: Row) => !s.is_test && !s.is_sample);
  for (const sub of subsLive) {
    const lines = Array.isArray(sub.plan_lines) ? sub.plan_lines as Row[] : [];
    const svcs = new Set<WfService>();
    for (const x of asList(sub.services)) { const s = svcOf(x); if (s) svcs.add(s); }
    if (sub.car_wash_key) svcs.add('car');
    for (const s of svcs) {
      const pl = lines.find((l) => svcOf(l.service ?? l.svc) === s) ?? {};
      const size = pl.size ?? pl.size_tier ?? (sub.sizes_json ?? {})[s] ?? (sub.sizes_json ?? {})[DB_SVC[s]] ?? sub.size_tier;
      addLine(s, pl.cadence ?? pl.frequency ?? sub.cadence ?? sub.frequency, size, `sub:${sub.id}:${s}`, false, s === 'cleaning' ? 2 : 2);
    }
  }
  const openRes = (resQ.data ?? []).filter((r: Row) => !['canceled', 'cancelled', 'converted', 'declined'].includes(String(r.status)) && !r.subscription_id);
  const lawnChoice: Record<string, number> = { small: 1, standard: 2, large: 3, over: 3 };
  const vehicle: Record<string, number> = { sedan: 1, coupe: 1, suv: 2, crossover: 2, truck: 3, van: 3 };
  for (const r of openRes) {
    const qd = (r.quote ?? {}) as Row; const fq = (qd.frequencies ?? {}) as Row;
    const wl = new Set(asList(r.waitlist_services).map(svcOf));
    for (const x of asList(r.services)) {
      const s = svcOf(x); if (!s || wl.has(s)) continue;
      if (s === 'car' && r.car_waiting) continue;
      const size = s === 'cleaning' ? (r.cleaning_verified_size ?? r.cleaning_selected_size ?? qd.cleaningRange)
        : s === 'lawn' ? (r.lawn_verified_size ?? lawnChoice[String(qd.lawnChoice ?? '')])
        : vehicle[String(qd.vehicleClass ?? '').toLowerCase()];
      addLine(s, fq[x] ?? fq[s] ?? fq[DB_SVC[s]], size, `res:${r.id}:${s}`, !r.first_visit_on, 2);
    }
  }
  const bookingsNow = (resQ.data ?? []).filter((r: Row) => !['canceled', 'cancelled'].includes(String(r.status))).length;

  // ---------- pipeline (open in-area leads) ----------
  const bookedPhones = new Set((resQ.data ?? []).map((r: Row) => String(r.phone ?? '').replace(/\D/g, '').slice(-10)).filter(Boolean));
  // Real customer inquiries only: no tests, no Pro/contractor prospects, no QA rows, no internal numbers, one per person (owner rule Dec 31 2026).
  const seenLead = new Set<string>();
  const leadsLive = (leadsQ.data ?? [])
    .slice().sort((a: Row, b: Row) => String(a.created_at).localeCompare(String(b.created_at)))
    .filter((l: Row) => {
      const src = String(l.source ?? '').toLowerCase();
      if (l.details?.is_test || l.details?.pro_prospect === true || l.details?.pro_prospect === 'true') return false;
      if (src === 'pro_outreach' || src.startsWith('qa') || src.includes('test')) return false;
      const ph = String(l.phone ?? '').replace(/\D/g, '').slice(-10);
      if (ph === '8554760952') return false;
      const key = ph || String(l.details?.email ?? '').toLowerCase() || String(l.id);
      if (seenLead.has(key)) return false;
      seenLead.add(key);
      return true;
    });
  const pipeline: Record<WfService, number> = { cleaning: 0, lawn: 0, car: 0 };
  for (const l of leadsLive) {
    const st = String(l.details?.pipeline?.status ?? 'new');
    if (!['new', 'qualifying', 'quoted', 'awaiting_confirm', 'confirmed'].includes(st)) continue;
    if (!AREA.includes(String(l.zip ?? ''))) continue;
    if (bookedPhones.has(String(l.phone ?? '').replace(/\D/g, '').slice(-10))) continue;
    const svcs = new Set<WfService>(asList(l.details?.services ?? l.details?.pipeline?.quote?.services ?? l.details?.service).map(svcOf).filter(Boolean) as WfService[]);
    if (!svcs.size) svcs.add('cleaning');
    for (const s of svcs) pipeline[s]++;
  }

  const conflicts: Record<WfService, number> = { cleaning: 0, lawn: 0, car: 0 };
  for (const v of visQ.data ?? []) { if (v.is_sample || v.assigned_pro_id) continue; const s = svcOf(v.service); if (s) conflicts[s]++; }
  const services: (ServiceResult & { label: string; lines: Row[] })[] = WF_SERVICES.map((s) => ({
    ...evaluateService({ scheduling_conflicts: conflicts[s], service: s, committed_minutes: demand[s].minutes, committed_members: demand[s].members, unscheduled_members: demand[s].unscheduled, estimated_lines: demand[s].estimated, pipeline_leads: pipeline[s], bookings_now: bookingsNow, pros: roster, today, road80_weeks: weeks }, cfg),
    label: s === 'cleaning' ? 'Home' : s === 'lawn' ? 'Lawn' : 'Car', lines: demand[s].lines,
  }));

  // ---------- finance ----------
  const resById = new Map((resQ.data ?? []).map((r: Row) => [r.id, r]));
  const resBySub = new Map((resQ.data ?? []).filter((r: Row) => r.subscription_id).map((r: Row) => [r.subscription_id, r]));
  const leadByPhone = new Map(leadsLive.map((l: Row) => [String(l.phone ?? '').replace(/\D/g, '').slice(-10), l]));
  const fin = new Map(CHANNELS.map((c) => [c, { channel: c, spend_cents: 0, bookings: 0, matured_leads: 0, quoted: 0, in_area: 0, leads: 0, paying_members: 0 }]));
  for (const sp of spendQ.data ?? []) fin.get(CHANNELS.includes(sp.channel) ? sp.channel : 'organic')!.spend_cents += Number(sp.cents ?? 0);
  const metaRows = (spendQ.data ?? []).some((r: Row) => r.channel === 'meta');
  const legacyMeta = Number((set.get('ad_spend') as Row | undefined)?.total_cents ?? 0);
  if (!metaRows && legacyMeta) fin.get('meta')!.spend_cents += legacyMeta;
  for (const r of resQ.data ?? []) {
    if (['canceled', 'cancelled'].includes(String(r.status))) continue;
    const lead = leadByPhone.get(String(r.phone ?? '').replace(/\D/g, '').slice(-10));
    fin.get(channelOf(r.src, lead?.source))!.bookings++;
  }
  for (const l of leadsLive) {
    const f = fin.get(channelOf(l.details?.src, l.source))!;
    f.leads++;
    if (AREA.includes(String(l.zip ?? ''))) f.in_area++;
    const st = String(l.details?.pipeline?.status ?? '');
    if (['quoted', 'awaiting_confirm', 'confirmed', 'booked'].includes(st)) f.quoted++;
    if (Date.now() - Date.parse(l.created_at) > 7 * DAY) f.matured_leads++;
  }
  const paidSubs = subsLive.filter((s: Row) => s.first_charge_at);
  for (const s of paidSubs) { const r = resBySub.get(s.id); fin.get(channelOf(r?.src))!.paying_members++; }
  const liveSubIds = new Set(subsLive.map((s: Row) => s.id));
  const invs = (invQ.data ?? []).filter((i: Row) => liveSubIds.has(i.subscription_id));
  const revenue = invs.reduce((t: number, i: Row) => t + Number(i.amount_cents ?? 0), 0);
  const processing = invs.reduce((t: number, i: Row) => t + Math.round(Number(i.amount_cents ?? 0) * 0.029) + 30, 0);
  const proPay = (payQ.data ?? []).filter((p: Row) => !p.is_test).reduce((t: number, p: Row) => t + Number(p.pay_cents ?? 0), 0);
  const foundingOutstanding = (fgQ.data ?? []).filter((g: Row) => g.status === 'active' && (!g.reservation_id || !resById.get(g.reservation_id)?.subscription_id)).length * 5000;
  const refIssued = (rcQ.data ?? []).filter((r: Row) => ['issued', 'applied'].includes(String(r.status))).reduce((t: number, r: Row) => t + Number(r.amount_cents ?? 0), 0);
  const refOutstanding = (rcQ.data ?? []).filter((r: Row) => ['pending', 'scheduled', 'earned'].includes(String(r.status))).reduce((t: number, r: Row) => t + Number(r.amount_cents ?? 0), 0);
  const contribution = revenue - proPay - processing - refIssued;
  const order: AdBand[] = ['eligible', 'hold', 'prioritize_capacity', 'pause'];
  const capBand = (['cleaning', 'lawn'] as WfService[]).map((s) => services.find((x) => x.service === s)!.ad_band).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0];
  const channels = [...fin.values()].map((c) => ({ ...c, capacity_band: capBand, paid: PAID.has(c.channel), ...channelSignal({ ...c, capacity_band: capBand }, PAID.has(c.channel)) }));
  const totalSpend = channels.reduce((t, c) => t + c.spend_cents, 0);
  const payingTotal = paidSubs.length;
  const monthlyContributionPerMember = payingTotal ? contribution / payingTotal : null;
  const cppm = payingTotal ? totalSpend / payingTotal : null;

  // ---------- executive overview: what, why, today's action ----------
  const target = weeks.length ? road80TargetOn(today, weeks) : null;
  const inArea30 = leadsLive.filter((l: Row) => AREA.includes(String(l.zip ?? '')) && Date.now() - Date.parse(l.created_at) <= 30 * DAY);
  const quoted30 = inArea30.filter((l: Row) => ['quoted', 'awaiting_confirm', 'confirmed', 'booked'].includes(String(l.details?.pipeline?.status ?? ''))).length;
  const booked30 = inArea30.filter((l: Row) => bookedPhones.has(String(l.phone ?? '').replace(/\D/g, '').slice(-10))).length;
  const waiting = leadsLive.filter((l: Row) => { const p = l.details?.pipeline ?? {}; return ['qualifying', 'quoted', 'awaiting_confirm'].includes(String(p.status)) && p.next_action_at && Date.parse(p.next_action_at) <= Date.now(); }).length;
  const SEV = ['GREEN', 'WATCH', 'UNVERIFIED', 'NO_READY_CAPACITY', 'RECRUIT', 'EXPEDITE', 'CRITICAL'];
  const worst = [...services].sort((a, b) => SEV.indexOf(b.status) - SEV.indexOf(a.status))[0];
  const openReqs = (reqQ.data ?? []).filter((r: Row) => !r.closed_at);
  const nextRecruit = services.map((x) => x.recruit_by).filter(Boolean).sort()[0] ?? null;
  const notReady = roster.filter((r) => r.source === 'roster' && !r.ready);
  const ratings = (ratQ.data ?? []).map((r: Row) => Number(r.stars ?? r.rating)).filter((n: number) => Number.isFinite(n));
  const redos = (redoQ.data ?? []).filter((r: Row) => !r.is_test_row).length;
  const paidCh = channels.filter((c) => c.paid);
  const executive = [
    { system: 'Road to 80', question: 'Are we hitting booking targets?', status: target == null ? 'UNVERIFIED' : bookingsNow >= target ? 'GREEN' : bookingsNow >= target - 2 ? 'WATCH' : 'RECRUIT',
      what: `${bookingsNow} of 80 booked · target today ${target != null ? Math.round(target * 10) / 10 : '—'}`, why: target != null && bookingsNow < target ? `${Math.ceil(target - bookingsNow)} behind plan` : 'On or ahead of plan',
      action: target != null && bookingsNow < target ? 'Work the top quoted prospects and the channel furthest behind its quota' : 'Keep pace' },
    { system: 'Sales Operations', question: 'Are we converting qualified inquiries?', status: inArea30.length === 0 ? 'UNVERIFIED' : quoted30 / inArea30.length < 0.8 || waiting ? 'WATCH' : 'GREEN',
      what: `${inArea30.length} in-area leads (30 d) · quote rate ${inArea30.length ? Math.round(quoted30 / inArea30.length * 100) : 0}% · booked ${booked30}`, why: waiting ? `${waiting} prospect(s) past their next-action time` : quoted30 / Math.max(1, inArea30.length) < 0.8 ? 'Quote rate under 80%' : 'Quotes going out',
      action: waiting ? 'Sales desk follow-ups due — review the 3 hottest prospects' : 'No action' },
    { system: 'Workforce & Capacity', question: 'Can we fulfill current and projected demand?', status: worst.status, what: services.map((x) => `${x.label} ${x.status.replace(/_/g, ' ').toLowerCase()} (${x.util_committed == null ? '—' : Math.round(x.util_committed * 100) + '%'})`).join(' · '), why: `${worst.label}: ${worst.reason}`,
      action: worst.status === 'GREEN' ? 'No action' : worst.status === 'CRITICAL' ? `Resolve ${worst.label} today (no ready Pro or visit at risk)` : `Review ${worst.label} capacity` },
    { system: 'Recruitment & Orientation', question: 'Will more Pros be ready before we need them?', status: notReady.length ? 'UNVERIFIED' : openReqs.length ? 'RECRUIT' : 'GREEN',
      what: `${openReqs.length} open requisition(s) · ${notReady.length} roster Pro(s) not verified ready${nextRecruit ? ` · next recruit-by ${nextRecruit}` : ''}`, why: notReady.length ? `Missing: ${notReady.map((r) => `${r.name} (${r.blockers.slice(0, 2).join(', ')})`).join('; ')}` : 'All roster Pros verified',
      action: notReady.length ? 'Close readiness gaps before the Jan 11 start' : openReqs.length ? 'Review open requisitions' : 'No action' },
    { system: 'Growth & Finance', question: 'Are acquisition costs sustainable?', status: paidCh.some((c) => c.signal === 'CUT') ? 'CRITICAL' : paidCh.some((c) => c.signal === 'GO') ? 'GREEN' : 'WATCH',
      what: `Spend ${'$' + Math.round(totalSpend / 100)} · ${paidCh.map((c) => `${c.channel.toUpperCase()} ${c.signal}`).join(' · ')}`, why: paidCh.map((c) => `${c.channel.toUpperCase()}: ${c.why}`).join(' | '),
      action: paidCh.some((c) => c.signal === 'CUT') ? 'Pause the CUT channel and move its quota' : 'Hold budgets; no increase without GO' },
    { system: 'Service Quality', question: 'Are members getting an exceptional experience?', status: ratings.length === 0 && redos === 0 ? 'UNVERIFIED' : (ratings.length && ratings.reduce((a: number, b: number) => a + b, 0) / ratings.length < 4.6) || redos > 0 ? 'WATCH' : 'GREEN',
      what: `${ratings.length} rating(s) (30 d)${ratings.length ? ` · avg ${(ratings.reduce((a: number, b: number) => a + b, 0) / ratings.length).toFixed(1)}` : ''} · ${redos} redo request(s)`, why: ratings.length || redos ? (redos ? 'Redo requests open' : 'Ratings in') : 'No completed visits yet (first visits begin Jan 11)',
      action: redos ? 'Review redo requests' : 'No action' },
  ];
  const scheduling = await loadScheduling(today);
  executive.push({ system: 'Coverage & Continuity', question: 'Can members get the days they want, with a backup Pro?',
    status: scheduling.totals.gaps_for_review ? 'RECRUIT' : scheduling.totals.members === 0 ? 'UNVERIFIED' : scheduling.totals.without_backup || scheduling.totals.open_items ? 'WATCH' : 'GREEN',
    what: `${scheduling.totals.request_only_days} of ${scheduling.totals.served_days} served days have no Pro · ${scheduling.totals.members} member-service(s), ${scheduling.totals.without_backup} without a backup · ${scheduling.totals.open_items} open Customer Care item(s)`,
    why: scheduling.totals.gaps_for_review ? `${scheduling.totals.gaps_for_review} day(s) with 3+ prospects in 14 days and no Pro` : scheduling.totals.members === 0 ? 'No scheduled members yet' : scheduling.totals.without_backup ? 'Members without a backup Pro' : 'Covered',
    action: scheduling.totals.gaps_for_review ? 'Review targeted recruiting for the day(s) in Demand gaps' : scheduling.totals.without_backup ? 'Assign backup Pros in Continuity' : 'No action' });
  const roster_out = roster.map((r) => ({ id: r.id, applicant_id: r.applicant_id, name: r.name, service: r.service, ready: r.ready, source: r.source, minutes_week: r.minutes_week, minutes_assumed: r.minutes_assumed, start_date: r.start_date, gates: r.gates }));
  return {
    generated_at: new Date().toISOString(), today, config: cfg, shadow: !cfg.alerts_enabled,
    road80: { bookings_now: bookingsNow, target_today: weeks.length ? Math.round(road80TargetOn(today, weeks) * 10) / 10 : null, goal: 80 },
    executive, services, roster: roster_out, requisitions: reqQ.data ?? [], scheduling,
    finance: { channels, total_spend_cents: totalSpend, revenue_cents: revenue, pro_pay_cents: proPay, processing_cents_est: processing, referral_issued_cents: refIssued, referral_outstanding_cents: refOutstanding, founding_outstanding_cents: foundingOutstanding, contribution_cents: contribution, paying_members: payingTotal, cost_per_paying_member_cents: cppm, monthly_contribution_per_member_cents: monthlyContributionPerMember, payback_months: cppm && monthlyContributionPerMember && monthlyContributionPerMember > 0 ? Math.round((cppm / monthlyContributionPerMember) * 10) / 10 : null },
    data_flags: [
      ...WF_SERVICES.filter((s) => demand[s].estimated).map((s) => `${s}: ${demand[s].estimated} plan line(s) with estimated size or frequency`),
      ...roster.filter((r) => r.minutes_assumed && r.ready).map((r) => `${r.name}: weekly availability not declared (planning assumption used)`),
      ...(weeks.length ? [] : ['Road to 80 scoreboard missing']),
    ],
  };
}

const SEVERITY = ['GREEN', 'WATCH', 'UNVERIFIED', 'NO_READY_CAPACITY', 'RECRUIT', 'EXPEDITE', 'CRITICAL'];
async function snapshotAndReconcile() {
  const r = await build();
  const { data: expansion, error: expansionError } = await db.rpc('member_expansion_metrics');
  if (expansionError) console.error('workforce-center expansion metrics', expansionError.message);
  await db.from('app_settings').upsert({ key: 'workforce_snapshot', value: { member_expansion: expansion ?? null, generated_at: r.generated_at, shadow: r.shadow, road80: r.road80, executive: r.executive, services: r.services.map((s) => ({ service: s.service, status: s.status, reason: s.reason, util_committed: s.util_committed, ready_pros: s.ready_pros, committed_minutes: s.committed_minutes, supply_minutes: s.supply_minutes, need_by: s.need_by, need_by_lane: s.need_by_lane, recruit_by: s.recruit_by, orientation_by: s.orientation_by, gap_minutes_week: s.gap_minutes_week, pro_equivalents: s.pro_equivalents, ad_band: s.ad_band, committed_members: s.committed_members })), finance: { channels: r.finance.channels.map((c) => ({ channel: c.channel, spend_cents: c.spend_cents, bookings: c.bookings, paying_members: c.paying_members, signal: c.signal, why: c.why })), payback_months: r.finance.payback_months }, data_flags: r.data_flags } }, { onConflict: 'key' });
  const open = new Map((r.requisitions as Row[]).filter((q) => !q.closed_at).map((q) => [q.service, q]));
  const changes: string[] = [];
  for (const s of r.services) {
    if (!['RECRUIT', 'EXPEDITE', 'CRITICAL'].includes(s.status)) continue;
    const cur = open.get(s.service);
    const fields = { trigger_status: s.status, cause: s.reason, gap_minutes_week: s.gap_minutes_week, pro_equivalents: s.pro_equivalents, need_by: s.need_by, recruit_by: s.recruit_by, orientation_by: s.orientation_by, updated_at: new Date().toISOString() };
    if (cur) {
      const worse = SEVERITY.indexOf(s.status) > SEVERITY.indexOf(String(cur.trigger_status));
      await db.from('workforce_requisitions').update({ ...fields, audit: [...((cur.audit as Row[]) ?? []), { at: fields.updated_at, by: 'system', event: worse ? `severity ${cur.trigger_status}→${s.status}` : 'recalculated' }].slice(-40) }).eq('id', cur.id);
      if (worse) changes.push(`${s.service}:${cur.trigger_status}→${s.status}`);
    } else {
      await db.from('workforce_requisitions').insert({ service: s.service, status: 'review_needed', shadow: r.shadow, next_action: 'Owner: review capacity and approve sourcing', next_action_due: s.recruit_by && s.recruit_by > r.today ? s.recruit_by : r.today, audit: [{ at: fields.updated_at, by: 'system', event: `opened ${s.status}` }], ...fields });
      changes.push(`${s.service}:open ${s.status}`);
    }
    if (!r.shadow && changes.some((c) => c.startsWith(`${s.service}:`))) {
      await writeAlert(db, { level: s.status === 'CRITICAL' ? 'critical' : 'action', category: 'hiring', tier: s.status === 'CRITICAL' ? 'urgent' : 'digest', title: `${s.label} · ${s.status}`, body: `${s.reason}. Need ${Math.round(s.gap_minutes_week / 60)} more usable hours/week${s.need_by ? ` by ${s.need_by}` : ''}${s.recruit_by ? `; recruit by ${s.recruit_by}` : ''}.`, action_label: 'Open Workforce & Capacity', action_url: '/admin/capacity', dedupe_key: `workforce:${s.service}:${s.status}:${r.today}`, context: { service: s.service, status: s.status } });
    }
  }
  // Stage 2: 3+ distinct prospects in 14 days on a served day with no Pro → targeted recruitment review (not an automatic hire).
  const SVC_WF: Record<string, WfService> = { cleaning: 'cleaning', lawn: 'lawn', detailing: 'car' };
  const DAYN = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  for (const g of r.scheduling.demand_gaps.filter((x) => x.review)) {
    const svc = SVC_WF[g.service]; if (!svc) continue;
    const note = `demand gap: ${DAYN[g.weekday]} ${g.zip} (${g.prospects} prospects/14 d)`;
    const cur = open.get(svc);
    if (cur) {
      const audit = ((cur.audit as Row[]) ?? []);
      if (!audit.some((a) => String(a.event ?? '') === note)) {
        await db.from('workforce_requisitions').update({ audit: [...audit, { at: new Date().toISOString(), by: 'system', event: note }].slice(-40), updated_at: new Date().toISOString() }).eq('id', cur.id);
        changes.push(`${svc}:${note}`);
      }
    } else {
      const { data: ins } = await db.from('workforce_requisitions').insert({ service: svc, status: 'review_needed', shadow: r.shadow, trigger_status: 'DEMAND_GAP', cause: note, next_action: 'Owner: review a targeted recruit for this day (not an automatic hire)', next_action_due: r.today, audit: [{ at: new Date().toISOString(), by: 'system', event: note }] }).select('*').maybeSingle();
      if (ins) open.set(svc, ins as Row);
      changes.push(`${svc}:open ${note}`);
    }
  }
  return { ok: true, shadow: r.shadow, changes, statuses: r.services.map((s) => `${s.service}:${s.status}`) };
}

Deno.serve(withCronCompletion(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  try {
    const body = await req.json().catch(() => ({})) as Row;
    const action = String(body?.action ?? 'report');
    const cron = await isCronAuthorized(req);
    let by = 'cron';
    if (!cron) { const a = await requireServiceOrAdmin(req); if (!a.ok) return jsonResponse({ error: a.error }, a.status); by = a.userId ?? 'service'; }
    if (action === 'snapshot') return jsonResponse(await snapshotAndReconcile());
    if (cron) return jsonResponse({ error: 'cron may only snapshot' }, 403);
    const now = new Date().toISOString();
    if (action === 'owner_ready') {
      const { data: a } = await db.from('applicants').select('gate_confirmations').eq('id', body.applicant_id).maybeSingle();
      if (!a) return jsonResponse({ error: 'not_found' }, 404);
      const gc = { ...(a.gate_confirmations ?? {}), owner_ready_at: body.ready ? now : null, owner_ready_by: by };
      const { error } = await db.from('applicants').update({ gate_confirmations: gc }).eq('id', body.applicant_id);
      if (error) throw error;
      return jsonResponse({ ok: true });
    }
    if (action === 'req_update') {
      const allowed = ['review_needed', 'approved_to_source', 'sourcing', 'screening', 'candidate_identified', 'orientation_in_progress', 'capacity_ready', 'closed', 'deferred'];
      if (!allowed.includes(String(body.status))) return jsonResponse({ error: 'bad_status' }, 400);
      if (body.status === 'deferred' && !(body.reason && body.until)) return jsonResponse({ error: 'deferral needs a reason and a date' }, 400);
      const { data: cur } = await db.from('workforce_requisitions').select('audit').eq('id', body.id).maybeSingle();
      if (!cur) return jsonResponse({ error: 'not_found' }, 404);
      const patch: Row = { status: body.status, updated_at: now, audit: [...((cur.audit as Row[]) ?? []), { at: now, by, event: `status → ${body.status}`, note: body.reason ?? null }].slice(-40) };
      if (body.next_action) patch.next_action = String(body.next_action).slice(0, 300);
      if (body.next_action_due) patch.next_action_due = body.next_action_due;
      if (body.status === 'deferred') { patch.deferral_reason = String(body.reason).slice(0, 300); patch.deferred_until = body.until; }
      if (body.status === 'closed') patch.closed_at = now;
      const { error } = await db.from('workforce_requisitions').update(patch).eq('id', body.id);
      if (error) throw error;
      return jsonResponse({ ok: true });
    }
    if (action === 'spend_add') {
      if (!CHANNELS.includes(String(body.channel)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(body.day)) || !Number.isFinite(Number(body.cents))) return jsonResponse({ error: 'bad_input' }, 400);
      const { error } = await db.from('channel_spend').upsert({ day: body.day, channel: body.channel, cents: Math.round(Number(body.cents)), source: String(body.source ?? 'manual').slice(0, 40), note: body.note ? String(body.note).slice(0, 200) : null }, { onConflict: 'day,channel,source' });
      if (error) throw error;
      return jsonResponse({ ok: true });
    }
    if (action === 'config_update') {
      const cur = await loadConfig();
      const keys: (keyof WfConfig)[] = ['reserve', 'watch_at', 'recruit_at', 'forecast_at', 'critical_at', 'lead_days', 'contingency_days', 'horizon_days', 'alerts_enabled', 'fallback_minutes_per_pro_week', 'road80_mix'];
      const next: Row = { ...cur };
      for (const k of keys) if (k in (body.config ?? {})) next[k] = body.config[k];
      await db.from('app_settings').upsert({ key: 'workforce_config', value: next }, { onConflict: 'key' });
      return jsonResponse({ ok: true, config: next });
    }
    return jsonResponse(await build());
  } catch (e) {
    console.error('workforce-center', (e as Error).message);
    return jsonResponse({ error: (e as Error).message }, 500);
  }
}));
