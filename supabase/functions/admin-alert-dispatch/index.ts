import '../_shared/http.ts';
/**
 * admin-alert-dispatch — the only thing that contacts the owner.
 *
 *  mode 'urgent'  (fired by a database trigger the moment an urgent alert is
 *                  written): text + email within 8 AM–9 PM ET. Otherwise it
 *                  remains pending until owner hours open; never wakes the owner.
 *  mode 'hourly'  (cron, top of every hour): one reminder for urgent alerts
 *                  still open after 4 hours; any urgent alert the trigger
 *                  missed; and at 9 AM / 9 PM ET the "Today" / "Tonight" digest.
 *  mode 'test_urgent' | 'test_digest' (admin only): proves the channels work.
 *
 * Alert rows are written first by everyone else; this never creates or loses one.
 */
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { isCronAuthorized } from '../_shared/cron-auth.ts';
import { withCronCompletion } from '../_shared/cron-completion.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { sendBrevoEmail } from '../_shared/brevo-send.ts';
import { ownerEmail } from '../_shared/owner-email.ts';
import { vendorFetch } from '../_shared/http.ts';
import { loadLaunchConfig } from '../_shared/launch-config.ts';
import { renderTemplate } from '../_shared/socialPlanner.ts';
import { visibleDigestAlerts, realCompletedApplications, candidateTextActivity } from '../_shared/admin-digest-rules.ts';
import { comingUp as roadmapComingUp, kickoffText, milestoneLine, type Initiative as RInitiative } from '../_shared/roadmap-rules.ts';
import { paperworkDigest } from '../_shared/paperwork-rules.ts';
import { ownerAlertWindowOpen } from '../_shared/owner-alert-window.ts';
import { hangerDigestLines, sourceZipDigestLines, type HangerReport, type SourceZipCounts } from '../_shared/hanger-funnel.ts';
import { foundingDropoffLines, type FoundingDropoff } from '../_shared/founding-dropoff.ts';
import { salesDeskSections, finishedConversationLogs } from '../_shared/sales-digest.ts';
import { adDayFraction, channelLines, measurementLines, mergePaceConfig, trafficPaceLines, type FunnelRow, type MeasureCfg } from '../_shared/traffic-pace.ts';

const SITE = 'https://jointidy.co';
const OWNER_EMAIL = 'hello@jointidy.co';
const OWNER_PHONE = Deno.env.get('JUSTIN_ALERT_PHONE') ?? '+17868291141';
const URL_ = Deno.env.get('SUPABASE_URL') ?? '';
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

type Alert = {
  id: string; alert_type: string; level: string; category: string | null; title: string; body: string | null;
  action_label: string | null; action_url: string | null; due_date: string | null; created_at: string;
  tier: string | null; night_ok: boolean; what: string | null; why_today: string | null; if_ignored: string | null;
  dedupe_key: string | null;
  notified_at: string | null; reminded_at: string | null; resolved_at: string | null; snoozed_until: string | null;
  context?: Record<string, unknown> | null;
};

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

/** ET wall clock. */
function et(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(d).map((x) => [x.type, x.value]));
  const hour = Number(p.hour) % 24;
  return { hour, date: `${p.year}-${p.month}-${p.day}` };
}
export const isDaytime = ownerAlertWindowOpen;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** UTC instant of 00:00 ET on an ET date (good enough at hour precision). */
const etMidnightUtc = (iso: string) => { const probe = new Date(`${iso}T12:00:00Z`); const off = 12 - et(probe).hour; return new Date(Date.parse(`${iso}T00:00:00Z`) + off * 3_600_000).toISOString(); };

/** WHAT / WHY TODAY / IF IGNORED / DO — four lines, nothing else. */
function fourLines(a: Alert) {
  return {
    what: a.what ?? a.title,
    why: a.why_today ?? (a.due_date ? `Due ${a.due_date}` : a.body ?? 'Needs a decision today'),
    ifIgnored: a.if_ignored ?? 'It stays broken until someone acts',
    doLabel: a.action_label ?? 'Open alert',
    doUrl: `${SITE}${a.action_url ?? '/admin/alerts'}`,
  };
}

/** The person an alert is about, by name, so every owner text says who. */
async function alertPerson(admin: SupabaseClient, a: Alert): Promise<string | null> {
  const c = a.context ?? {};
  const named = String(c.candidate_name ?? c.customer_name ?? c.name ?? '').trim();
  const id = String(c.applicant_id ?? c.contractor_id ?? a.action_url?.match(/\/admin\/pipeline\/([a-f0-9-]{36})/i)?.[1] ?? '');
  const phone = String(c.phone ?? c.to_phone ?? c.from ?? '').replace(/\D/g, '').slice(-10);
  let name = named;
  if (!name && id) {
    const { data } = await admin.from('applicants').select('first_name, last_name').eq('id', id).maybeSingle();
    name = `${data?.first_name ?? ''} ${data?.last_name ?? ''}`.trim();
  }
  if (!name && phone.length === 10) {
    const { data } = await admin.from('applicants').select('first_name, last_name').ilike('phone', `%${phone}`).limit(1).maybeSingle();
    name = `${data?.first_name ?? ''} ${data?.last_name ?? ''}`.trim();
  }
  if (!name && !phone) return null;
  return [name || 'Unknown name', phone.length === 10 ? `(…${phone.slice(-4)})` : ''].join(' ').trim();
}

import { isQaOwnerItem, ownerDigestSms } from '../_shared/owner-digest.ts';
async function sendUrgent(admin: SupabaseClient, a: Alert, reminder: boolean) {
  // Test/agent/admin sessions must never notify the owner (email, SMS or push).
  if (a.context?.is_test === true || isQaOwnerItem(`${a.title ?? ''} ${a.what ?? ''}`)) {
    await admin.from('admin_alerts').update({ notify_result: 'test_suppressed', resolved_at: new Date().toISOString() }).eq('id', a.id);
    return { sms: 'test_suppressed', email: 'test_suppressed' };
  }
  const f = fourLines(a);
  const prefix = reminder ? 'STILL OPEN' : 'URGENT';
  const who = await alertPerson(admin, a).catch(() => null);
  const short = typeof a.context?.sms_short === 'string' ? String(a.context.sms_short).slice(0, 160) : null;
  const smsBody = short ?? `Tidy ${prefix}\n${who ? `WHO: ${who}\n` : ''}WHAT: ${f.what}\nWHY TODAY: ${f.why}\nIF IGNORED: ${f.ifIgnored}\nDO: ${f.doUrl}`;
  let sms = 'not_sent';
  try {
    const res = await vendorFetch(`${URL_}/functions/v1/send-twilio-sms`, {
      method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to_phone_e164: OWNER_PHONE, body: short ? smsBody : smsBody.slice(0, 600), idempotency_key: `admin-alert:${a.id}:${reminder ? 'r' : 'n'}`, template_name: 'admin_urgent_alert', triggered_by: 'admin-alert-dispatch', skip_window: true, admin_channel: 'urgent' }),
    });
    const out = await res.json().catch(() => ({}));
    sms = out?.sent ? 'sent' : `failed:${out?.error ?? res.status}`;
  } catch (e) { sms = `failed:${(e as Error).message}`; }
  const mail = await sendBrevoEmail({
    to: OWNER_EMAIL, marketing: false, adminChannel: 'urgent', label: 'admin-alert-dispatch',
    subject: `${reminder ? 'Still open' : 'Urgent'}: ${f.what}`.slice(0, 150),
    htmlContent: ownerEmail({
      date: et().date, edition: reminder ? 'Still open after 4 hours' : 'Urgent',
      attention: [{ text: f.what, url: f.doUrl, label: f.doLabel }],
      unresolved: [{ text: f.what, url: f.doUrl, label: f.doLabel }],
      sections: [{ title: 'Why today', items: [{ text: f.why }] }, { title: 'If ignored', red: true, items: [{ text: f.ifIgnored }] }],
    }),
    tags: ['admin-urgent'],
  }).catch((e) => ({ sent: false, reason: (e as Error).message }));
  const result = `sms:${sms};email:${mail.sent ? 'sent' : `failed:${(mail as { reason?: string }).reason}`}`;
  await admin.from('admin_alerts').update(reminder ? { reminded_at: new Date().toISOString(), notify_result: result } : { notified_at: new Date().toISOString(), notify_result: result }).eq('id', a.id);
  return result;
}

/** Voicemails email Justin once and never enter the owner SMS path. */
async function sendVoicemail(admin: SupabaseClient, a: Alert) {
  const c = a.context ?? {};
  const caller = String(c.caller_number ?? 'Unknown caller');
  const transcript = String(c.transcript ?? '').trim();
  const inboxUrl = `${SITE}${a.action_url ?? '/admin/inbox'}`;
  const mail = await sendBrevoEmail({
    to: OWNER_EMAIL,
    marketing: false,
    adminChannel: 'urgent',
    label: 'voicemail',
    idempotencyKey: `voicemail-owner:${a.dedupe_key ?? a.id}`,
    subject: `New voicemail from ${caller}`.slice(0, 150),
    htmlContent: ownerEmail({
      date: et().date,
      edition: 'New voicemail',
      attention: [{ text: `${caller} left a voicemail.`, url: inboxUrl, label: 'Listen in the customer inbox' }],
      sections: [{ title: 'Transcript', items: [{ text: transcript || 'Transcription is pending. The recording is ready in the customer inbox.' }] }],
    }),
    tags: ['voicemail'],
  }).catch((e) => ({ sent: false, reason: (e as Error).message }));
  const sent = mail.sent || mail.alreadySent === true;
  const result = mail.sent ? 'email:sent' : mail.alreadySent ? 'email:already_sent' : `email:failed:${mail.reason ?? 'unknown'}`;
  await admin.from('admin_alerts').update({
    notified_at: sent ? new Date().toISOString() : null,
    notify_result: result,
  }).eq('id', a.id);
  return { sent, result };
}

const canSendNow = (_a: Alert) => isDaytime();
const open = (a: Alert) => a.context?.is_test !== true && !isQaOwnerItem(`${a.title ?? ''} ${a.what ?? ''}`) && !a.resolved_at && !(a.snoozed_until && Date.parse(a.snoozed_until) > Date.now());

async function digest(admin: SupabaseClient, edition: 'today' | 'tonight', force = false, preview = false) {
  if (!preview && !ownerAlertWindowOpen()) return {skipped: 'outside_owner_hours'};
  const { date: today } = et();
  if (!force && !preview) {
    const { error } = await admin.from('admin_digest_runs').insert({ edition, run_date: today });
    if (error) return { skipped: 'already_sent' };
  }
  const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
  const [{ data: alerts, error: alertError }, { data: testP, error: testPError }, { data: testA, error: testAError }] = await Promise.all([
    admin.from('admin_alerts').select('*').is('resolved_at', null).neq('tier', 'dashboard').order('created_at', { ascending: false }).limit(1000),
    admin.from('contractor_pipeline').select('applicant_id').eq('is_test', true),
    admin.from('applicants').select('id').eq('is_test_row', true),
  ]);
  if (alertError || testPError || testAError) throw new Error(alertError?.message ?? testPError?.message ?? testAError?.message);
  const testIds = new Set<string>([...(testP ?? []).map((p) => p.applicant_id), ...(testA ?? []).map((a) => a.id)]);
  const all = visibleDigestAlerts((alerts ?? []) as Alert[], testIds).filter((a) => !isQaOwnerItem(`${a.title ?? ''} ${a.what ?? ''}`));
  const urgentOpen = all.filter((a) => a.tier === 'urgent');
  const recent = all.filter((a) => a.tier !== 'urgent' && a.created_at >= since);
  const mustDo = all.filter((a) => a.tier !== 'urgent' && ((a.due_date && a.due_date <= today) || a.level === 'action') && a.created_at >= since);
  const dayStart = edition === 'today' ? etMidnightUtc(addDays(today, -1)) : etMidnightUtc(today);
  const dayEnd = edition === 'today' ? etMidnightUtc(today) : new Date().toISOString();
  const count = async (t: string, col: string, extra?: (q: any) => any) => {
    let q = admin.from(t).select('*', { count: 'exact', head: true }).gte(col, dayStart).lt(col, dayEnd);
    if (extra) q = extra(q);
    const { count: c, error } = await q; if (error) throw error; return c ?? 0;
  };
  const reservations = await count('reservations', 'created_at', (q) => q.eq('is_test_row', false));
  const { data: reset, error: resetError } = await admin.from('app_settings').select('value').eq('key', 'reporting_reset_at').maybeSingle();
  if (resetError) throw resetError;
  const baseline = typeof reset?.value === 'string' ? reset.value : dayStart;
  const scans = await count('qr_scans', 'created_at', (q) => q.gte('created_at', baseline));
  const [launch, hanger, dropoff] = await Promise.all([
    loadLaunchConfig(admin as never),
    admin.rpc('admin_hanger_funnel'),
    admin.rpc('admin_founding_dropoff', { _since: new Date(Date.now() - 12 * 3600_000).toISOString() }),
  ]);
  const sourceZips = await admin.rpc('admin_source_zip_counts', { _since: dayStart });
  if (hanger.error) throw new Error(`hanger funnel: ${hanger.error.message}`);
  const hangerReport = hanger.data as HangerReport;
  const conversionOpen = !!launch.cleaning?.conversion_date && today >= launch.cleaning.conversion_date;
  const operationsOpen = !!launch.cleaning?.first_visit_date && today >= launch.cleaning.first_visit_date;
  const visitsDone = operationsOpen ? await count('visits', 'completed_at', (q) => q.eq('is_sample', false)) : 0;
  const [{ data: periodVisits, error: visitError }, { data: members, error: memberError }] = await Promise.all([
    admin.from('visits').select('service, status, assigned_pro_id').eq('is_sample', false).gte('scheduled_start', dayStart).lt('scheduled_start', dayEnd).not('status', 'in', '(canceled,skipped)'),
    admin.from('subscriptions').select('user_id').eq('status', 'active').not('stripe_subscription_id', 'is', null),
  ]);
  if (visitError || memberError) throw new Error(visitError?.message ?? memberError?.message);
  const actualVisits = (operationsOpen ? periodVisits ?? [] : []).filter((v) => !testIds.has(v.assigned_pro_id ?? ''));
  const operations = [['Cleaning', 'cleaning'], ['Lawn', 'lawn'], ['Car Care', 'detailing']].map(([service, key]) => {
    const jobs = actualVisits.filter((v) => v.service === key);
    return { service, total: jobs.length, completed: jobs.filter((v) => v.status === 'complete').length };
  });
  const { data: inv } = await admin.from('invoices').select('amount_cents').eq('status', 'paid').gte('paid_at', dayStart).lt('paid_at', dayEnd);
  const revenue = (conversionOpen ? inv ?? [] : []).reduce((s, r) => s + (r.amount_cents ?? 0), 0);
  // Book now (Dec 21 2026): the owner reads "Booked" and "Card confirmed"; the stored statuses are unchanged.
  const { count: cardCount } = await admin.from('subscriptions').select('*', { count: 'exact', head: true }).eq('is_test', false).gte('card_confirmed_at', dayStart).lt('card_confirmed_at', dayEnd);
  const cardsConfirmed = cardCount ?? 0;
  const numbers = [`${reservations} booked`, `${cardsConfirmed} card confirmed`, `${scans} QR scans`, `$${(revenue / 100).toFixed(0)} revenue`, `${visitsDone} visits done`];
  const anyNumbers = reservations + cardsConfirmed + scans + revenue + visitsDone > 0;

  const sections: { title: string; red?: boolean; items: { text: string; url?: string; label?: string; copyReady?: boolean }[] }[] = [
    { title: 'Door hangers', items: hangerDigestLines(hangerReport).map((text) => ({ text, url: `${SITE}/admin/command`, label: 'Open live hanger report' })) },
    ...(!sourceZips.error && sourceZips.data ? [{ title: 'Sources by ZIP (scans / starts / booked)', items: sourceZipDigestLines(sourceZips.data as SourceZipCounts).map((text) => ({ text, url: `${SITE}/admin/command`, label: 'Open live report' })) }] : []),
  ];
  if (!dropoff.error && dropoff.data) {
    const lines = foundingDropoffLines(dropoff.data as FoundingDropoff);
    sections.push({ title: 'Founding funnel · last 12h', red: (dropoff.data as FoundingDropoff).tech_failures > 0, items: lines.map((text) => ({ text, url: `${SITE}/admin/funnel`, label: 'Open funnel' })) });
  } else if (dropoff.error) {
    sections.push({ title: 'Founding funnel · last 12h', red: true, items: [{ text: `Funnel report failed: ${dropoff.error.message}`, url: `${SITE}/admin/funnel`, label: 'Open funnel' }] });
  }
  // Traffic pace (owner ask, 22 Dec 2026): real customers vs what the ad money and the bookings goal say we should have by now.
  try {
    const periodDay = edition === 'today' ? addDays(today, -1) : today;
    const wd = new Date(`${periodDay}T12:00:00Z`).getUTCDay();
    const monday = addDays(periodDay, -((wd + 6) % 7));
    const [{ data: paceCfg }, { data: sessions, error: sessErr }, { count: leadCount, error: leadErr }, { count: weekCount, error: weekErr }] = await Promise.all([
      admin.from('app_settings').select('value').eq('key', 'traffic_pace').maybeSingle(),
      admin.from('founding_events').select('session_id').gte('created_at', dayStart).lt('created_at', dayEnd).eq('is_test', false).eq('is_bot', false).limit(20000),
      admin.from('leads').select('*', { count: 'exact', head: true }).gte('created_at', dayStart).lt('created_at', dayEnd),
      admin.from('reservations').select('*', { count: 'exact', head: true }).eq('is_test_row', false).gte('created_at', etMidnightUtc(monday)).lt('created_at', dayEnd),
    ]);
    if (sessErr || leadErr || weekErr) throw new Error(sessErr?.message ?? leadErr?.message ?? weekErr?.message);
    const cfg = mergePaceConfig(paceCfg?.value);
    const fraction = edition === 'today' ? 1 : adDayFraction(et().hour, cfg);
    const weekDays = (Date.parse(`${periodDay}T12:00:00Z`) - Date.parse(`${monday}T12:00:00Z`)) / 864e5 + fraction;
    const visitors = new Set((sessions ?? []).map((r) => r.session_id).filter(Boolean)).size;
    const pace = trafficPaceLines(edition === 'today' ? 'Yesterday (full day)' : 'Today through 9 PM', fraction,
      { visitors, leads: leadCount ?? 0, bookings: reservations, weekBookings: weekCount ?? 0, weekDays }, cfg);
    sections.unshift({ title: 'Traffic pace · actual vs expected', red: pace.red, items: pace.lines.map((text) => ({ text, url: `${SITE}/admin/funnel`, label: 'Open funnel' })) });
  } catch (e) {
    sections.unshift({ title: 'Traffic pace · actual vs expected', red: true, items: [{ text: `Pace report failed: ${(e as Error).message}` }] });
  }
  // Channel split + load speed (P0/P4, Dec 22): website funnel per source, strict vs inclusive, MAP and instant-form leads.
  try {
    const [{ data: frows, error: fErr }, { count: mapCount, error: mErr }, { count: formCount, error: lErr }] = await Promise.all([
      admin.from('founding_events').select('session_id,src,zip,event,step,user_agent,detail').gte('created_at', dayStart).lt('created_at', dayEnd).eq('is_test', false).eq('is_bot', false).limit(20000),
      admin.from('map_messages').select('*', { count: 'exact', head: true }).eq('is_test', false).gte('received_at', dayStart).lt('received_at', dayEnd),
      admin.from('leads').select('*', { count: 'exact', head: true }).gte('created_at', dayStart).lt('created_at', dayEnd),
    ]);
    if (fErr || mErr || lErr) throw new Error(fErr?.message ?? mErr?.message ?? lErr?.message);
    const lines = channelLines((frows ?? []) as FunnelRow[], { mapMessages: mapCount ?? 0, formLeads: formCount ?? 0 });
    sections.push({ title: 'Where visitors came from · real people only', items: lines.map((text) => ({ text, url: `${SITE}/admin/funnel`, label: 'Open funnel' })) });
  } catch (e) {
    sections.push({ title: 'Where visitors came from · real people only', red: true, items: [{ text: `Channel report failed: ${(e as Error).message}` }] });
  }
  // Measurement period (owner, Dec 22): starts only once the fixed site is verified live (app_settings.funnel_baseline.start).
  // English and Spanish reported separately; bots, previews/QA, test rows and duplicate events (one row per visit) excluded.
  try {
    const { data: base } = await admin.from('app_settings').select('value').eq('key', 'funnel_baseline').maybeSingle();
    const cfg = base?.value as MeasureCfg | null;
    if (cfg?.start) {
      const [{ data: brows, error: bErr }, { data: rsv, error: rErr }, { data: lds, error: lErr2 }] = await Promise.all([
        admin.from('founding_events').select('session_id,src,zip,event,step,user_agent,detail,lang').gte('created_at', cfg.start).eq('is_test', false).eq('is_bot', false).limit(50000),
        admin.from('reservations').select('lang,src,created_at').eq('is_test_row', false).neq('status', 'canceled').gte('created_at', cfg.start),
        admin.from('leads').select('lang,created_at').gte('created_at', cfg.start),
      ]);
      if (bErr || rErr || lErr2) throw new Error(bErr?.message ?? rErr?.message ?? lErr2?.message);
      sections.push({ title: 'Measurement period · fixed site', items: measurementLines((brows ?? []) as FunnelRow[], rsv ?? [], lds ?? [], cfg).map((text) => ({ text, url: `${SITE}/admin/funnel`, label: 'Open funnel' })) });
    }
  } catch (e) {
    sections.push({ title: 'Measurement period · fixed site', red: true, items: [{ text: `Measurement report failed: ${(e as Error).message}` }] });
  }
  const {data:estateReservations,error:estateError}=await admin.from('reservations').select('id,first_name,last_name,zip,cleaning_team_id,cleaning_selected_size,cleaning_verified_size').eq('is_test_row',false).in('status',['reserved','invited']).contains('services',['cleaning']);
  if(estateError)throw new Error(estateError.message);
  const needsTeam=[];
  for(const r of estateReservations??[]){
    if((r.cleaning_verified_size??r.cleaning_selected_size)!=='5')continue;
    const {data:valid,error}=await admin.rpc('cleaning_team_valid',{_team:r.cleaning_team_id});
    if(error)throw new Error(error.message);
    if(!valid)needsTeam.push(r);
  }
  if(needsTeam.length)sections.push({title:'Estate Plus · Needs team before conversion',red:true,items:needsTeam.map(r=>({text:`${[r.first_name,r.last_name].filter(Boolean).join(' ')} · ${r.zip} · Needs verified team`,url:`${SITE}/admin/reservations`,label:'Assign team'}))});
  const {data:unsignedOwner,error:counterError}=await admin.from('contract_signatures').select('applicant_id,typed_name,document_version').is('countersigned_at',null).lt('signed_at',new Date(Date.now()-24*3600000).toISOString());
  if(counterError)throw new Error(counterError.message);
  const pendingCountersigns=(unsignedOwner??[]).filter(s=>!testIds.has(s.applicant_id));
  if(pendingCountersigns.length)sections.push({title:'Agreements awaiting your countersignature · over 24 hours',items:pendingCountersigns.map(s=>({text:`${s.typed_name} · ${s.document_version}`,url:`${SITE}/admin/signing-day`,label:'Countersign'}))});
  // Include morning text sends through this update, not just yesterday's business totals.
  const textUntil = new Date().toISOString();
  const senders = ['candidate-text', 'hiring-invite', 'pipeline-notify', 'hire-ready-dispatch'];
  async function readPages<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
    const rows: T[] = [];
    for (let from = 0; ; from += 500) {
      const result = await query(from, from + 499);
      if (result.error) throw new Error(result.error.message);
      rows.push(...(result.data ?? []));
      if ((result.data?.length ?? 0) < 500) return rows;
    }
  }
  const [smsLogs, smsQueue, smsCandidates, smsPipelines] = await Promise.all([
    readPages((from,to) => admin.from('email_send_log').select('id,recipient,triggered_at,status,twilio_sid,template_name').eq('channel','sms').in('triggered_by',senders).gte('triggered_at',dayStart).lt('triggered_at',textUntil).order('id').range(from,to)),
    readPages((from,to) => admin.from('sms_outbox').select('id,to_phone_e164,sent_at,created_at,updated_at,status,twilio_sid,template_name,release_after').in('triggered_by',senders).or(`status.eq.queued,sent_at.gte.${dayStart},updated_at.gte.${dayStart}`).order('id').range(from,to)),
    readPages((from,to) => admin.from('applicants').select('id,phone,first_name,last_name,is_test_row').order('id').range(from,to)),
    readPages((from,to) => admin.from('contractor_pipeline').select('applicant_id,archived,is_test').order('applicant_id').range(from,to)),
  ]);
  const textPipelines = new Map(smsPipelines.map(p => [p.applicant_id,p]));
  const textActivity = candidateTextActivity([
    ...smsLogs.filter(l => l.status !== 'queued').map(l => ({id:`log:${l.id}`,phone:l.recipient,at:l.triggered_at,status:l.status,sid:l.twilio_sid,template:l.template_name})),
    ...smsQueue.map(q => ({id:`queue:${q.id}`,phone:q.to_phone_e164,at:q.sent_at ?? q.updated_at ?? q.created_at,status:q.status,sid:q.twilio_sid,template:q.template_name,releaseAt:q.release_after})),
  ], smsCandidates.map(a => ({...a,is_test:a.is_test_row || textPipelines.get(a.id)?.is_test,archived:textPipelines.get(a.id)?.archived})),testIds,dayStart,textUntil);
  const textTime = (iso: string) => new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  const textSent = textActivity.filter(t => t.outcome === 'sent');
  sections.push({title:'Candidate texts sent · through this update',items:textSent.length ? textSent.map(t => ({text:`${t.name} · ${textTime(t.at)} ET · ${t.template ?? 'Candidate text'} · Carrier accepted; delivery unconfirmed`,url:`${SITE}/admin/pipeline/${t.applicantId}`,label:'Review candidate'})) : [{text:'No candidate texts sent in this reporting period.'}]});
  for (const outcome of ['queued','failed'] as const) sections.push({title:`Candidate texts ${outcome}`,red:outcome==='failed',items:textActivity.filter(t => t.outcome===outcome).map(t => ({text:`${t.name} · ${outcome==='queued' && t.releaseAt ? `Scheduled ${textTime(t.releaseAt)} ET` : `${textTime(t.at)} ET`} · ${t.template ?? 'Candidate text'} · ${outcome==='queued'?'Not sent yet':'Not confirmed sent'}`,url:`${SITE}/admin/hiring/texts`,label:'Review texts'}))});
  const { data: completed, error: completionError } = await admin.from('contractor_pipeline')
    .select('applicant_id, service, apply_submitted_at, is_test, archived').gte('apply_submitted_at', dayStart).lt('apply_submitted_at', dayEnd);
  if (completionError) throw new Error(completionError.message);
  const applications = realCompletedApplications(completed ?? [], testIds, (r) => r.applicant_id);
  const { data: names, error: nameError } = applications.length
    ? await admin.from('applicants').select('id, first_name, last_name').in('id', applications.map((p) => p.applicant_id))
    : { data: [], error: null };
  if (nameError) throw new Error(nameError.message);
  const nameById = new Map((names ?? []).map((a) => [a.id, `${a.first_name ?? ''} ${a.last_name ?? ''}`.trim()]));
  sections.push({ title: 'Applications completed', items: applications.map((a) => ({
    text: `${nameById.get(a.applicant_id) || 'Candidate'} · Submitted on Tidy · ${new Date(a.apply_submitted_at).toLocaleString('en-US', { timeZone: 'America/New_York' })} ET · ${a.service === 'car_care' ? 'Car Care' : a.service}`,
    url: `${SITE}/admin/pipeline/${a.applicant_id}`, label: 'Review application + photos',
  })) });
  const item = (a: Alert) => ({ text: a.what ?? a.title, url: a.action_url ? `${SITE}${a.action_url}` : undefined, label: a.action_label ?? 'Open' });
  if (edition === 'today') {
    // Growth roadmap goes first: kickoffs from the last day, milestones, then 14-day "Coming up".
    const { data: rm } = await admin.from('roadmap_initiatives').select('*, items:roadmap_items(id, task, owner, lead_days, done)').order('sort');
    const inits = (rm ?? []) as (RInitiative & { kickoff_sent_at: string | null })[];
    const kick = inits.filter((i) => i.kickoff_sent_at && (force || i.kickoff_sent_at >= since) && i.items.length);
    sections.unshift({ title: 'New initiative starting', items: kick.map((i) => ({ text: kickoffText(i), url: `${SITE}/admin/roadmap`, label: 'Open roadmap' })) });
    sections.push({ title: 'Coming up', items: [
      ...inits.map((i) => milestoneLine(i, today)).filter((x): x is string => !!x).map((text) => ({ text })),
      ...roadmapComingUp(inits, today).map((r) => ({ text: `${r.due} · ${r.i.name}: ${r.x.task} (${r.x.owner})`, url: `${SITE}/admin/roadmap`, label: 'Open' })),
    ] });
    sections.push({ title: 'Must do today', items: mustDo.map(item) });
    // Canon changed in the last day → the living documents already show it; say so.
    const [{ count: sc }, { count: ac }, { count: cc }] = await Promise.all([
      admin.from('service_scope').select('id', { count: 'exact', head: true }).gte('updated_at', since),
      admin.from('addon_catalog').select('id', { count: 'exact', head: true }).gte('updated_at', since),
      admin.from('contract_templates').select('id', { count: 'exact', head: true }).gte('created_at', since),
    ]);
    if ((sc ?? 0) + (ac ?? 0) + (cc ?? 0) > 0) sections.push({ title: 'Documents updated', items: [{
      text: `Prices, scope or the contract changed yesterday${[sc ? ' (scope)' : '', ac ? ' (add-ons)' : '', cc ? ' (contract)' : ''].join('')}. Every living document now shows the new version.`,
      url: `${SITE}/admin/documents`, label: 'Open documents',
    }] });
    sections.push({ title: 'Unresolved urgent', red: true, items: urgentOpen.map(item) });
    // Nextdoor and Google Business Profile can't be auto-posted: today's posts, with copy, image and a Mark posted button.
    const { data: nd, error: ndError } = await admin.from('social_launch_posts').select('id, channel, caption, template_copy, image_url, scheduled_for, status')
      .in('channel', ['nextdoor', 'google_business']).eq('is_test', false).order('scheduled_for').eq('status', 'scheduled').is('archived_at', null).is('posted_at', null)
      .gte('scheduled_for', etMidnightUtc(today)).lt('scheduled_for', etMidnightUtc(addDays(today, 1)));
    if (ndError) throw new Error(ndError.message);
    const lc = await loadLaunchConfig(admin as never);
    const anchors = { launch: lc.cleaning?.first_visit_date ?? null, conversion: lc.cleaning?.conversion_date ?? null, carLaunch: lc.car?.first_visit_date ?? null, hangerDrop1: (lc.global?.hanger_drops ?? []).map((d) => d.start).sort()[0] ?? null, datesPublic: lc.global?.start_date_public === true };
    sections.push({ title: 'Post by hand today · Nextdoor 10:30 AM, Google 11:30 AM', items: (nd ?? []).map((p) => {
      const copy = renderTemplate((p.template_copy ?? p.caption ?? '').trim(), anchors, today);
      return {
      text: copy ? `${p.channel === 'google_business' ? 'Google Business Profile' : 'Nextdoor'}:\n${copy}${p.channel === 'google_business' ? '\n\nButton: Sign up → https://jointidy.co/founding?src=gbp-daily' : ''}${p.image_url ? `\n\nImage: ${p.image_url}` : ''}` : 'Needs a post — no copy written for this slot yet',
      url: `${SITE}/admin/social?post=${p.id}`, label: 'Copy + Mark posted', copyReady: true,
    }; }) });
    // Car care opens on demand: running count until the threshold, then the advance line.
    const { data: car } = await admin.rpc('car_launch_status');
    const cs = car as { count: number; threshold: number; reached_at: string | null; first_visit_date: string | null } | null;
    if (cs && !cs.first_visit_date) {
      sections.push({ title: 'Car care', red: !!cs.reached_at, items: [cs.reached_at
        ? { text: `Car care reached ${cs.threshold} bookings. Advance your car Pro today.`, url: `${SITE}/admin/pipeline?service=detailing`, label: 'Open the pipeline' }
        : { text: `Car care: ${cs.count} of ${cs.threshold} booked.` }] });
    }
    sections.push({ title: 'Yesterday in numbers', items: anyNumbers ? [{ text: numbers.join(' · ') }] : [] });
    // Coming up: calendar tasks + launch dates in the next 7 days.
    const next7 = addDays(today, 7);
    const { data: tasks } = await admin.from('calendar_tasks').select('title, next_due_date').is('done_at', null).gte('next_due_date', today).lte('next_due_date', next7).order('next_due_date');
    const cfg = await loadLaunchConfig(admin).catch(() => null);
    const coming: { text: string }[] = (tasks ?? []).map((t) => ({ text: `${t.next_due_date} · ${t.title}` }));
    if (cfg) {
      for (const [scope, row] of Object.entries(cfg).filter(([k]) => k !== 'global') as unknown as [string, Record<string, unknown>][]) {
        for (const [k, label] of [['conversion_date', 'conversion day'], ['first_visit_date', 'first visits'], ['pro_callback_date', 'Pro hire date'], ['pro_ready_by', 'Pro must be active']] as const) {
          const v = row?.[k] as string | null; if (v && v >= today && v <= next7) coming.push({ text: `${v} · ${scope} ${label}` });
        }
      }
      for (const d of ((cfg.global as { hanger_drops?: unknown } | undefined)?.hanger_drops ?? []) as { start: string; end: string }[]) if (d.start >= today && d.start <= next7) coming.push({ text: `${d.start} · door hanger drop starts` });
    }
    coming.sort((a, b) => a.text.localeCompare(b.text));
    sections.push({ title: 'Next 7 days', items: coming });
    // Day 5 with equipment proof incomplete: one-tap Hold / Decline (reason preset "No equipment", editable). Never auto-declined.
    const { data: overdue } = await admin.rpc('pipeline_proof_overdue');
    const fmtD = (iso: string) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
    sections.push({ title: 'Proof overdue', items: ((overdue ?? []) as { applicant_id: string; name: string; service: string; sent_at: string }[]).flatMap((o) => [
      { text: `Proof overdue: ${o.name} (${o.service}), sent ${fmtD(o.sent_at)}`, url: `${SITE}/admin/pipeline/${o.applicant_id}?action=hold`, label: 'Hold' },
      { text: `Decline ${o.name} — No equipment`, url: `${SITE}/admin/pipeline/${o.applicant_id}?action=decline&reason=No%20equipment`, label: 'Decline' },
    ]) });
    // Demand report three days before cleaning/lawn conversion and on conversion day.
    const conv = (cfg as Record<string, { conversion_date?: string | null }> | null)?.cleaning?.conversion_date ?? null;
    if (conv && (today === conv || today === addDays(conv, -3))) {
      const { data: dem } = await admin.rpc('sched_demand_rows');
      const rows = (dem ?? []) as { service: string; zip: string; day: string; share: number; flagged: boolean; fit_pct: number }[];
      const fit = new Map<string, number>(); for (const r of rows) fit.set(`${r.service} ${r.zip}`, r.fit_pct);
      sections.push({ title: 'Demand vs. claimed days (calendar locks soon)', red: rows.some((r) => r.flagged), items: [
        ...[...fit].map(([k, p]) => ({ text: `${k}: ${p}% of bookings fit a claimed day` })),
        ...rows.filter((r) => r.flagged).map((r) => ({ text: `UNCOVERED: ${r.service} ${r.zip} ${r.day} — ${r.share}% of preferences, no Pro claim`, url: `${SITE}/admin/demand`, label: 'Open demand' })),
        ...(rows.length ? [] : [{ text: 'No booking preferences yet.', url: `${SITE}/admin/demand`, label: 'Open demand' }]),
      ] });
    }
  } else {
    const openToday = [...urgentOpen, ...recent];
    sections.push({ title: 'Still open from today', red: urgentOpen.length > 0, items: openToday.map(item) });
    sections.push({ title: 'Today in numbers', items: anyNumbers ? [{ text: numbers.join(' · ') }] : [] });
    const tmr = addDays(today, 1);
    const { data: tv } = await admin.from('visits').select('assigned_pro_id').gte('scheduled_start', etMidnightUtc(tmr)).lt('scheduled_start', etMidnightUtc(addDays(tmr, 1))).not('status', 'in', '(canceled,skipped)');
    const pros = new Set((tv ?? []).map((v) => v.assigned_pro_id).filter(Boolean)).size;
    const noPro = (tv ?? []).filter((v) => !v.assigned_pro_id).length;
    const tmrItems = (tv ?? []).length ? [{ text: `${(tv ?? []).length} visits · ${pros} Pros on route${noPro ? ` · ${noPro} without a Pro` : ''}` }] : [];
    const { data: dueT } = await admin.from('calendar_tasks').select('title').is('done_at', null).eq('next_due_date', tmr);
    for (const t of dueT ?? []) tmrItems.push({ text: `Due: ${t.title}` });
    sections.push({ title: 'Tomorrow', items: tmrItems });
    // First-visit probation (in place of a skills test): each completed probation visit, photos one tap away.
    const { data: prob } = await admin.rpc('pipeline_probation_checks', { _since: etMidnightUtc(today) });
    sections.push({ title: 'Probation checks', items: ((prob ?? []) as { name: string; visit_id: string; n: number }[]).map((v) => ({
      text: `Probation check: ${v.name}, visit ${v.n} of 3`, url: `${SITE}/admin/photos?visit=${v.visit_id}`, label: 'Photos',
    })) });
    // More than 3 urgent today → say so, so the noisy ones can be re-tiered.
    const urgentToday = urgentOpen.filter((a) => a.created_at >= etMidnightUtc(today));
    if (urgentToday.length > 3) sections.push({ title: `${urgentToday.length} urgent alerts today — re-tier the noisy ones?`, red: true, items: urgentToday.map((u) => ({ text: `${u.title} (${u.alert_type})`, url: `${SITE}/admin/alerts#tiers`, label: 'Change tier' })) });
  }

  // Sales desk (owner ask, Dec 24 2026): objections, quality, missed opportunities, call priority, out-of-area demand, approvals.
  try {
    sections.push(...(await salesDeskSections(admin, edition)));
    if (edition === 'tonight') sections.push(...(await finishedConversationLogs(admin, new Date(Date.now() - 24 * 3600000).toISOString())));
  } catch (e) {
    sections.push({ title: 'Sales desk', red: true, items: [{ text: `Sales desk report failed: ${(e as Error).message}` }] });
  }
  const {data:paperwork,error:paperworkError}=await admin.from('pro_pay_profiles').select('name,paperwork_complete,is_test');
  if(paperworkError)throw paperworkError;
  sections.push({title:'Paperwork',items:[{text:paperworkDigest(paperwork??[])}]});
  { const i = sections.findIndex((x) => x.title.startsWith('Traffic pace')); if (i > 0) sections.unshift(...sections.splice(i, 1)); }
  { const j = sections.findIndex((x) => x.title.startsWith('Where visitors came from')); if (j > 1) sections.splice(1, 0, ...sections.splice(j, 1)); }
  { const k = sections.findIndex((x) => x.title.startsWith('Measurement period')); if (k > 2) sections.splice(2, 0, ...sections.splice(k, 1)); }
  const shown = sections.filter((s) => s.items.length);
  const nothing = edition === 'today' && !mustDo.length && !needsTeam.length;
  const heading = edition === 'today' ? 'Today' : 'Tonight';
  const pulse = { revenue, bookings: reservations, households: conversionOpen ? new Set((members ?? []).map((s) => s.user_id)).size : 0, pros: new Set(actualVisits.map((v) => v.assigned_pro_id).filter(Boolean)).size };
  const html = ownerEmail({ date: today, edition: heading, pulse, operations, attention: [...urgentOpen, ...mustDo].map(item), unresolved: all.map(item), sections: shown.filter((s) => !['Must do today', 'Unresolved urgent', 'Still open from today', 'Yesterday in numbers', 'Today in numbers'].includes(s.title)) });
  if (preview) return { edition, preview: true, sections: shown, completed_applications: applications.length, open_alerts: all.length, html };
  const mail = shown.length || nothing
    ? await sendBrevoEmail({
        to: OWNER_EMAIL, marketing: false, adminChannel: 'digest', label: 'admin-digest',
        subject: `TIDY / The Daily Signal · ${heading}${urgentOpen.length ? ` · ${urgentOpen.length} unresolved` : ''}`,
        htmlContent: html,
        tags: ['admin-digest'],
      }).catch((e) => ({ sent: false, reason: (e as Error).message }))
    : { sent: false, reason: 'empty' };
  let sms = 'skipped';
  if (edition === 'today') {
    const res = await vendorFetch(`${URL_}/functions/v1/send-twilio-sms`, {
      method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to_phone_e164: OWNER_PHONE, body: ownerDigestSms('9AM', [...urgentOpen.map((a) => ({ severity: 'urgent', title: a.what ?? a.title })), ...mustDo.map((a) => ({ severity: 'high', title: a.what ?? a.title }))]), idempotency_key: `admin-digest:${today}${force ? `:${Date.now()}` : ''}`, template_name: 'admin_digest_today', triggered_by: 'admin-alert-dispatch', skip_window: true, admin_channel: 'digest' }),
    }).catch(() => null);
    const out = res ? await res.json().catch(() => ({})) : {};
    sms = out?.sent ? 'sent' : `failed:${out?.error ?? res?.status ?? 'network'}`;
  }
  const emailResult = mail.sent ? 'sent' : `failed:${(mail as { reason?: string }).reason}`;
  await admin.from('email_send_log').insert({
    template_name: 'admin-digest', channel: 'email', recipient: OWNER_EMAIL,
    triggered_by: 'admin-alert-dispatch', status: mail.sent ? 'sent' : 'failed',
    brevo_message_id: (mail as { messageId?: string }).messageId ?? null,
    error_message: mail.sent ? null : (mail as { reason?: string }).reason ?? 'unknown',
    payload: { edition, open_alerts: all.length, completed_applications: applications.length },
  });
  if (!force) await admin.from('admin_digest_runs').update({ email_result: emailResult, sms_result: sms, body: { sections: shown } }).eq('edition', edition).eq('run_date', today);
  return { edition, email: emailResult, sms, sections: shown.map((s) => `${s.title} (${s.items.length})`), nothing };
}

Deno.serve(withCronCompletion(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const cron = await isCronAuthorized(req);
  const auth = cron ? { ok: true as const } : await requireServiceOrAdmin(req);
  if (!auth.ok) return json({ ok: false, error: auth.error }, auth.status);
  const admin = createClient(URL_, KEY, { auth: { persistSession: false } });
  const body = await req.json().catch(() => ({})) as { mode?: string; alert_id?: string; edition?: 'today' | 'tonight' };
  const mode = body.mode ?? 'hourly';

  if (mode === 'voicemail' && body.alert_id) {
    const { data } = await admin.from('admin_alerts').select('*').eq('id', body.alert_id).maybeSingle();
    const a = data as Alert | null;
    if (!a || a.alert_type !== 'voicemail') return json({ ok: false, error: 'voicemail_not_found' }, 404);
    if (a.context?.is_test === true) {
      await admin.from('admin_alerts').update({ notify_result: 'email:test_suppressed' }).eq('id', a.id);
      return json({ ok: true, test: true, email: 'suppressed' });
    }
    if (a.notified_at) return json({ ok: true, skipped: 'already_sent' });
    const result = await sendVoicemail(admin, a);
    return json({ ok: result.sent, result: result.result }, result.sent ? 200 : 502);
  }

  if (mode === 'urgent' && body.alert_id) {
    const { data } = await admin.from('admin_alerts').select('*').eq('id', body.alert_id).maybeSingle();
    const a = data as Alert | null;
    if (!a || a.tier !== 'urgent' || a.notified_at || !open(a)) return json({ ok: true, skipped: 'not_pending' });
    if (!canSendNow(a)) return json({ ok: true, held: 'overnight_to_9am' });
    return json({ ok: true, result: await sendUrgent(admin, a, false) });
  }

  if (mode === 'test_urgent') {
    const { data, error } = await admin.from('admin_alerts').insert({
      alert_type: 'test_urgent', level: 'critical', category: 'site', tier: 'urgent', night_ok: true,
      title: 'Test urgent alert', what: 'Test urgent alert from /admin/alerts', why_today: 'You pressed "Send test"',
      if_ignored: 'Nothing — this is a test', action_label: 'Open alerts', action_url: '/admin/alerts',
      dedupe_key: `test_urgent:${Date.now()}`,
    }).select('id').single();
    return json({ ok: !error, alert_id: data?.id, error: error?.message, note: 'Sent by the database trigger within seconds.' });
  }
  if (mode === 'test_digest') return json({ ok: true, ...(await digest(admin, body.edition ?? 'today', true)) });
  if (mode === 'preview_digest') return json({ ok: true, ...(await digest(admin, body.edition ?? 'tonight', false, true)) });

  // hourly
  const out: Record<string, unknown> = {};
  const { data: rows } = await admin.from('admin_alerts').select('*').eq('tier', 'urgent').is('resolved_at', null).limit(200);
  let sent = 0, reminded = 0;
  for (const a of ((rows ?? []) as Alert[]).filter(open)) {
    if (!a.notified_at && canSendNow(a)) { await sendUrgent(admin, a, false); sent++; continue; }
    if (a.notified_at && !a.reminded_at && Date.now() - Date.parse(a.notified_at) >= 4 * 3_600_000 && canSendNow(a)) { await sendUrgent(admin, a, true); reminded++; }
  }
  out.sent = sent; out.reminded = reminded;
  const h = et().hour;
  // Overnight urgent items are folded into the 9 AM digest — mark them notified so they don't also text at 9:01.
  if (h === 9) {
    out.digest = await digest(admin, 'today');
    await admin.from('admin_alerts').update({ notified_at: new Date().toISOString(), notify_result: 'in_9am_digest' }).eq('tier', 'urgent').is('notified_at', null).is('resolved_at', null);
  }
  if (h === 21) out.digest = await digest(admin, 'tonight');
  return json({ ok: true, ...out });
}));
