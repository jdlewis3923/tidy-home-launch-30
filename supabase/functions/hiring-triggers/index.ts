// Tidy — hiring-triggers. Per-service capacity, saturation, hanger response and
// a 26-day forecast. 'report' (admin) returns the table; 'tick' (cron, twice a
// day before the 9 AM / 9 PM digests) records colour changes and writes one
// owner alert per change (digest tier; urgent only at RED). Never contacts Pros
// or customers.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { isCronAuthorized } from '../_shared/cron-auth.ts';
import { withCronCompletion } from '../_shared/cron-completion.ts';
import { writeAlert } from '../_shared/alerts.ts';
import {
  TRIGGER_SERVICES, type TriggerService, type TriggerColor, type TriggerConfig, DEFAULT_TRIGGER_CONFIG,
  WEEKDAYS, DAY_NAMES, parseWeekdays, proCapacity, committedLoad, saturation, forecastLoad,
  triggerColor, fullDaysNeedingCover, spreadByDay, per1000, DROP_WINDOW_DAYS, NEXT_ACTION, type DropResponse,
} from '../_shared/hiring-triggers.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const LABEL: Record<TriggerService, string> = { cleaning: 'house cleaning', lawn: 'lawn care', car: 'car care' };
const DB_KEY: Record<TriggerService, string> = { cleaning: 'cleaning', lawn: 'lawn', car: 'detailing' };
const HANGER_SRC = ['hanger-front', 'hanger-foot', 'hanger-ref', 'doorhanger_en', 'doorhanger_es', 'hanger_oct'];
const DAY = 86_400_000;

function svcOf(v: string): TriggerService | null {
  const s = v.toLowerCase();
  if (s === 'cleaning') return 'cleaning';
  if (s === 'lawn') return 'lawn';
  if (['car', 'detailing', 'car_care', 'shine', 'car_wash'].includes(s)) return 'car';
  return null;
}
function weekdayOf(v: unknown): number | null { const d = parseWeekdays([v]); return d[0] ?? null; }
const round = (n: number, p = 1) => (Number.isFinite(n) ? Math.round(n * 10 ** p) / 10 ** p : null);

async function build() {
  const now = Date.now();
  const { data: cfgRow } = await db.from('app_settings').select('value').eq('key', 'hiring_trigger_config').maybeSingle();
  const cfg: TriggerConfig = { ...DEFAULT_TRIGGER_CONFIG, ...((cfgRow?.value as Partial<TriggerConfig>) ?? {}) };

  const [pros, subs, bookings, res, wl, drops, events] = await Promise.all([
    db.from('pro_pay_profiles').select('name, service_line, applicant_id, pro_application_id').eq('active', true).eq('is_test', false),
    db.from('subscriptions').select('id, services, car_wash_key, status').eq('status', 'active'),
    db.from('customer_bookings').select('subscription_id, service, weekday, status').eq('status', 'active'),
    db.from('reservations').select('id, services, status, preferred_day, assigned_day, created_at, zip, src, is_test_row, subscription_id').eq('is_test_row', false),
    db.from('sched_waitlist').select('service, weekday, status').in('status', ['waiting', 'offered']),
    db.from('hanger_drop').select('id, dropped_on, zip, quantity, distributor, notes').order('dropped_on', { ascending: false }),
    db.from('founding_events').select('session_id, src, zip, created_at').eq('is_test', false).in('src', [...HANGER_SRC, 'neighbor']),
  ]);
  for (const r of [pros, subs, bookings, res, wl, drops, events]) if (r.error) throw r.error;

  // Declared days: pro_kit.days, then the website application's days answer.
  const appIds = (pros.data ?? []).map((p) => p.applicant_id).filter(Boolean);
  const paIds = (pros.data ?? []).map((p) => p.pro_application_id).filter(Boolean);
  const [kits, apps] = await Promise.all([
    appIds.length ? db.from('pro_kit').select('applicant_id, days').in('applicant_id', appIds) : Promise.resolve({ data: [] }),
    paIds.length ? db.from('pro_applications').select('id, answers').in('id', paIds) : Promise.resolve({ data: [] }),
  ]);
  const kitDays = new Map((kits.data ?? []).map((k: { applicant_id: string; days: unknown }) => [k.applicant_id, parseWeekdays(k.days)]));
  const appDays = new Map((apps.data ?? []).map((a: { id: string; answers: Record<string, unknown> }) => [a.id, parseWeekdays(a.answers?.days)]));

  const openRes = (res.data ?? []).filter((r) => !['canceled', 'cancelled', 'converted'].includes(String(r.status)) && !r.subscription_id);
  const services = TRIGGER_SERVICES.map((service) => {
    const proRows = (pros.data ?? []).filter((p) => svcOf(String(p.service_line ?? '')) === service).map((p) => {
      const kd = kitDays.get(p.applicant_id) ?? [];
      const ad = appDays.get(p.pro_application_id) ?? [];
      const declared = kd.length ? kd : ad;
      return { name: p.name as string, days: declared, declared: declared.length > 0 };
    });
    const capByDay: Record<number, number> = {};
    let capacity = 0;
    for (const p of proRows) {
      const c = proCapacity(service, p.days, cfg);
      capacity += c.total;
      for (const [d, v] of Object.entries(c.byDay)) capByDay[+d] = (capByDay[+d] ?? 0) + v;
    }

    const memberSubs = (subs.data ?? []).filter((s) => ((s.services as string[] | null) ?? []).some((x) => svcOf(x) === service) || (service === 'car' && !!s.car_wash_key));
    const paid = memberSubs.length;
    const memberDay: Record<number, number> = {};
    const subIdsWithDay = new Set<string>();
    for (const b of bookings.data ?? []) {
      if (svcOf(String(b.service)) !== service || !b.weekday) continue;
      if (subIdsWithDay.has(`${b.subscription_id}`)) continue;
      subIdsWithDay.add(`${b.subscription_id}`);
      memberDay[b.weekday] = (memberDay[b.weekday] ?? 0) + 1;
    }
    const svcRes = openRes.filter((r) => ((r.services as string[] | null) ?? []).some((x) => svcOf(x) === service));
    const resDay: Record<number, number> = {};
    let resNoDay = 0;
    for (const r of svcRes) {
      const d = weekdayOf(r.assigned_day ?? r.preferred_day);
      if (d) resDay[d] = (resDay[d] ?? 0) + 1; else resNoDay++;
    }
    const knownDay: Record<number, number> = {};
    for (const d of WEEKDAYS) knownDay[d] = (memberDay[d] ?? 0) + 0.5 * (resDay[d] ?? 0);
    const memberNoDay = Math.max(0, paid - Object.values(memberDay).reduce((a, b) => a + b, 0));
    const loadByDay = spreadByDay(knownDay, memberNoDay + 0.5 * resNoDay, capByDay);

    const load = committedLoad(paid, svcRes.length);
    const waitlist = (wl.data ?? []).filter((w) => svcOf(String(w.service)) === service).length;
    const last7 = (res.data ?? []).filter((r) => ((r.services as string[] | null) ?? []).some((x) => svcOf(x) === service) && Date.parse(r.created_at) >= now - 7 * DAY && !['canceled', 'cancelled'].includes(String(r.status))).length;

    const dropInputs: DropResponse[] = (drops.data ?? []).map((d) => {
      const start = Date.parse(`${d.dropped_on}T00:00:00Z`);
      const days = Math.floor((now - start) / DAY);
      const r = (res.data ?? []).filter((x) => x.zip === d.zip && HANGER_SRC.includes(String(x.src ?? '')) && Date.parse(x.created_at) >= start && Date.parse(x.created_at) < start + DROP_WINDOW_DAYS * DAY && ((x.services as string[] | null) ?? []).some((s) => svcOf(s) === service)).length;
      return { doors: d.quantity ?? 0, daysSinceDrop: days, reservations: r };
    });
    const forecast = forecastLoad(load, last7, dropInputs);
    const currentSat = saturation(load, capacity);
    const daySat: Record<number, number> = {};
    for (const d of WEEKDAYS) daySat[d] = saturation(loadByDay[d] ?? 0, capByDay[d] ?? 0);
    const anyDayFull = WEEKDAYS.some((d) => (loadByDay[d] ?? 0) > 0 && daySat[d] >= 1);
    const fcSat = saturation(forecast, capacity);
    const color = triggerColor(fcSat, anyDayFull ? Math.max(currentSat, 1) : currentSat);
    const coverDays = fullDaysNeedingCover(loadByDay, capByDay);
    const redDays = WEEKDAYS.filter((d) => (loadByDay[d] ?? 0) > 0 && daySat[d] >= 1);
    let next = NEXT_ACTION[color](LABEL[service]);
    if (coverDays.length) next += ` Next ${LABEL[service]} Pro must cover ${coverDays.map((d) => DAY_NAMES[d]).join(', ')}.`;
    return {
      service, label: LABEL[service], pros: proRows, pro_count: proRows.length, undeclared_pros: proRows.filter((p) => !p.declared).map((p) => p.name),
      capacity: round(capacity), paid_members: paid, open_reservations: svcRes.length, waitlist, reservations_last_7: last7,
      load: round(load), saturation_pct: round(currentSat * 100, 0), forecast_load: round(forecast), forecast_pct: round(fcSat * 100, 0),
      color, next_action: next, red_days: redDays, cover_days: coverDays,
      by_day: WEEKDAYS.map((d) => ({ weekday: d, day: DAY_NAMES[d], capacity: round(capByDay[d] ?? 0), load: round(loadByDay[d] ?? 0), saturation_pct: round(daySat[d] * 100, 0) })),
    };
  });

  // Hanger response per drop and per ZIP. hanger-foot = top card, hanger-front = bottom bar.
  const dropRows = (drops.data ?? []).map((d) => {
    const start = Date.parse(`${d.dropped_on}T00:00:00Z`);
    const end = start + DROP_WINDOW_DAYS * DAY;
    const inWin = (t: string) => Date.parse(t) >= start && Date.parse(t) < end;
    const ev = (events.data ?? []).filter((e) => e.zip === d.zip && inWin(e.created_at));
    const sessions = (src?: string) => new Set(ev.filter((e) => !src || e.src === src).map((e) => e.session_id ?? `${e.created_at}`)).size;
    const r = (res.data ?? []).filter((x) => x.zip === d.zip && HANGER_SRC.includes(String(x.src ?? '')) && inWin(x.created_at)).length;
    const doors = d.quantity ?? 0;
    return { id: d.id, dropped_on: d.dropped_on, zip: d.zip, doors, distributor: d.distributor, days_since: Math.floor((now - start) / DAY),
      scans: sessions(), scans_top_card: sessions('hanger-foot'), scans_bottom_bar: sessions('hanger-front'), reservations: r,
      scans_per_1000: round(per1000(sessions(), doors) ?? NaN), reservations_per_1000: round(per1000(r, doors) ?? NaN) };
  });
  const zips = new Map<string, { zip: string; doors: number; scans: number; reservations: number; drops: number }>();
  for (const d of dropRows) {
    const z = zips.get(d.zip) ?? { zip: d.zip, doors: 0, scans: 0, reservations: 0, drops: 0 };
    z.doors += d.doors; z.scans += d.scans; z.reservations += d.reservations; z.drops++;
    zips.set(d.zip, z);
  }
  const byZip = [...zips.values()].map((z) => ({ ...z, scans_per_1000: round(per1000(z.scans, z.doors) ?? NaN), reservations_per_1000: round(per1000(z.reservations, z.doors) ?? NaN) }));
  // Neighbor sticky notes (5-Around) are their own channel: src=neighbor, never counted as hanger response.
  const nEv = (events.data ?? []).filter((e) => e.src === 'neighbor');
  const nRes = (res.data ?? []).filter((x) => x.src === 'neighbor');
  const since30 = now - 30 * DAY;
  const nSessions = (rows: typeof nEv) => new Set(rows.map((e) => e.session_id ?? `${e.created_at}`)).size;
  const neighbor_notes = { scans: nSessions(nEv), reservations: nRes.length, scans_30d: nSessions(nEv.filter((e) => Date.parse(e.created_at) >= since30)), reservations_30d: nRes.filter((x) => Date.parse(x.created_at) >= since30).length };
  return { generated_at: new Date(now).toISOString(), config: cfg, services, drops: dropRows, by_zip: byZip, neighbor_notes };
}

async function tick() {
  const report = await build();
  const { data: states } = await db.from('hiring_trigger_state').select('key, color');
  const prev = new Map((states ?? []).map((s) => [s.key as string, s.color as TriggerColor]));
  const changes: string[] = [];
  const nowIso = new Date().toISOString();
  for (const s of report.services) {
    // No Pro / no capacity yet: percentages don't exist, so never alert with blank numbers.
    if (!Number.isFinite(s.saturation_pct as number) || !Number.isFinite(s.forecast_pct as number)) continue;
    const items: { key: string; color: TriggerColor; title: string; body: string }[] = [{
      key: s.service, color: s.color as TriggerColor,
      title: s.color === 'yellow' ? `Start recruiting ${s.label}` : s.color === 'orange' ? `Advance a bench candidate for ${s.label}` : s.color === 'red' ? `Waitlist on — ${s.label}` : `${s.label}: hiring trigger back to green`,
      body: `${s.next_action} Now ${s.saturation_pct}% (load ${s.load} / capacity ${s.capacity}); 26-day forecast ${s.forecast_pct}%.`,
    }];
    for (const d of s.cover_days) items.push({ key: `${s.service}:cover:${d}`, color: 'red', title: `${DAY_NAMES[d]} is full for ${s.label}`, body: `${DAY_NAMES[d]} is at 100% while other days are open. The next ${s.label} Pro must cover ${DAY_NAMES[d]}.` });
    const liveCover = new Set(s.cover_days.map((d) => `${s.service}:cover:${d}`));
    for (const k of prev.keys()) if (k.startsWith(`${s.service}:cover:`) && !liveCover.has(k)) items.push({ key: k, color: 'green', title: '', body: '' });
    for (const it of items) {
      if (prev.get(it.key) === it.color || (!prev.has(it.key) && it.color === 'green')) continue;
      changes.push(`${it.key}:${prev.get(it.key) ?? 'none'}→${it.color}`);
      await db.from('hiring_trigger_state').upsert({ key: it.key, service: s.service, color: it.color, changed_at: nowIso, detail: { forecast_pct: s.forecast_pct, saturation_pct: s.saturation_pct } }, { onConflict: 'key' });
      // Close older alerts for this key; a new colour is a new alert.
      await db.from('admin_alerts').update({ resolved_at: nowIso }).like('dedupe_key', `hiring_trigger:${it.key}:%`).is('resolved_at', null);
      if (it.color === 'green' && it.key.includes(':cover:')) continue;
      await writeAlert(db, {
        level: it.color === 'red' ? 'critical' : it.color === 'green' ? 'warning' : 'action',
        category: 'hiring', tier: it.color === 'red' ? 'urgent' : 'digest',
        title: it.title, body: it.body, action_label: 'Open hiring triggers', action_url: '/admin/hiring-triggers',
        dedupe_key: `hiring_trigger:${it.key}:${it.color}:${nowIso}`,
        context: { service: s.service, color: it.color, forecast_pct: s.forecast_pct, saturation_pct: s.saturation_pct },
      });
    }
  }
  return { changes, services: report.services.map((s) => ({ service: s.service, color: s.color, forecast_pct: s.forecast_pct })) };
}

Deno.serve(withCronCompletion(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  try {
    const body = await req.json().catch(() => ({}));
    const action = body?.action === 'tick' ? 'tick' : 'report';
    const cron = await isCronAuthorized(req);
    if (!cron) { const a = await requireServiceOrAdmin(req); if (!a.ok) return jsonResponse({ error: a.error }, a.status); }
    return jsonResponse(action === 'tick' ? await tick() : await build());
  } catch (e) {
    console.error('hiring-triggers', (e as Error).message);
    return jsonResponse({ error: (e as Error).message }, 500);
  }
}));
